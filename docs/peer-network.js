/* Browser rooms: PeerServer finds the other browser; WebRTC carries the match. */
(function(root) {
  'use strict';
  const core=typeof module !== 'undefined' && module.exports?require('./game-core.js'):root.FlipBlocks;
  const PROTOCOL = 'flip-blocks-v2', ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function normalizeRoom(value) {
    const code = value.trim().toUpperCase().replace(/[\s-]/g, '');
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('請輸入房主提供的 8 碼房號。');
    return code;
  }
  function roomCode() {
    return Array.from(crypto.getRandomValues(new Uint8Array(8)), n => ALPHABET[n % ALPHABET.length]).join('');
  }
  function validSnapshot(data) {
    const g = data?.game, pair = value => Array.isArray(value) && value.length === 2;
    const color = c => c === 1 || c === 2;
    return data?.type === 'state' && Number.isSafeInteger(data.revision) &&
      pair(data.connected) && data.connected.every(x => typeof x === 'boolean') &&
      pair(data.ready) && data.ready.every(x => typeof x === 'boolean') &&
      g && ['ready', 'playing', 'paused', 'over'].includes(g.state) &&
      Array.isArray(g.board) && g.board.length === 20 && g.board.every(row => Array.isArray(row) && row.length === 10 && row.every(color)) &&
      pair(g.sides) && g.sides.every(s => s && color(s.color) && s.dir === (s.color === 1 ? -1 : 1)) && g.sides[0].color !== g.sides[1].color &&
      pair(g.pieces) && g.pieces.every((p,i) => p && typeof p.shape === 'string' && Object.hasOwn(core.SHAPES,p.shape) &&
        Number.isInteger(p.rot) && p.rot >= 0 && p.rot < 4 && Number.isInteger(p.x) && p.x >= -4 && p.x <= 10 &&
        Number.isInteger(p.y) && p.y >= -4 && p.y <= 20 && p.dir === g.sides[i].dir && p.color === g.sides[i].color) &&
      pair(g.queues) && g.queues.every(q => Array.isArray(q) && q.length === 3 && q.every(s => typeof s === 'string' && Object.hasOwn(core.SHAPES,s))) &&
      pair(g.locked) && g.locked.every(x => Number.isSafeInteger(x) && x >= 0) &&
      Number.isFinite(g.elapsed) && g.elapsed >= 0 && Number.isInteger(g.lastFlips) && g.lastFlips >= 0 && g.lastFlips <= 200 &&
      (g.state === 'over' ? [0,1].includes(g.winner) : g.winner === null);
  }
  class PeerConnection {
    constructor(onChange, onState) {
      this.onChange = onChange; this.onState = onState; this.kind = 'peer';
      this.active = false; this.owner = null; this.connected = [false,false]; this.ready = [false,false];
      this.message = ''; this.room = ''; this.timers = new Set(); this.lastRevision = 0;
    }
    later(callback, ms) {
      const id = setTimeout(() => { this.timers.delete(id); callback(); }, ms);
      this.timers.add(id); return id;
    }
    connect(role, color, code) {
      this.leave();
      if (!root.Peer || !root.RTCPeerConnection || !root.isSecureContext) {
        this.fail('此瀏覽器無法建立網頁連線，請使用最新版 Chrome、Edge、Firefox 或 Safari 開啟 HTTPS 遊戲頁面。'); return;
      }
      try { this.room = role === 'host' ? roomCode() : normalizeRoom(code || ''); }
      catch(error) { this.fail(error.message); return; }
      this.role = role; this.active = true; this.message = role === 'host' ? '正在建立網頁房間…' : '正在尋找房間…';
      this.onChange();
      let peer;
      try {
        // IDs are transient room codes, never accounts or player identifiers.
        peer = new root.Peer(role === 'host' ? `${PROTOCOL}-${this.room}` : undefined, { debug:0 });
      } catch { this.fail('無法建立網頁連線，請稍後重試。'); return; }
      this.peer = peer;
      const initialTimeout = this.later(() => {
        if (this.owner === null) this.fail('連線逾時。請確認房號、房主仍在頁面中，並嘗試同一 Wi-Fi；網路可能阻擋了配對或直接連線。');
      }, 25000);
      peer.on('open', () => {
        if (this.peer !== peer) return;
        if (this.owner !== null) { this.message=''; this.onChange(); return; }
        if (role === 'host') {
          clearTimeout(initialTimeout);
          this.owner = 0; this.match = new root.FlipMatch.Match(color); this.match.join(0,color);
          this.message = ''; this.publish();
          let lastTick = performance.now();
          this.tickTimer = setInterval(() => {
            const now = performance.now(), dt = (now-lastTick)/1000; lastTick = now;
            if (this.match?.tick(dt)) this.publish();
          }, 50);
        } else {
          this.bind(peer.connect(`${PROTOCOL}-${this.room}`, { reliable:true, serialization:'json', metadata:{protocol:PROTOCOL} }));
        }
      });
      peer.on('connection', conn => {
        if (this.peer !== peer || role !== 'host' || !this.match || this.channel || conn.metadata?.protocol !== PROTOCOL) {
          conn.on('error', () => {});
          conn.on('open', () => {
            conn.send({type:'error',message:'房間已滿，或遊戲版本不同。請確認房號並重新整理遊戲。'});
            this.later(() => conn.close(), 300);
          });
          this.later(() => conn.close(), 10000); return;
        }
        this.bind(conn);
      });
      peer.on('error', error => {
        if (this.peer !== peer) return;
        if (this.channel?.open && ['network','server-error','socket-error','socket-closed'].includes(error.type)) {
          this.message = '配對服務暫時中斷，已建立的對戰仍可繼續。'; this.onChange(); return;
        }
        const messages = {
          'peer-unavailable':'找不到此房間。請確認 8 碼房號正確，且房主仍開著遊戲。',
          'unavailable-id':'房號剛好重複，請再按一次建立房間。',
          'browser-incompatible':'此瀏覽器不支援網頁連線，請換用最新版瀏覽器。',
          'network':'無法連上配對服務，請檢查網路或稍後重試。',
          'webrtc':'裝置之間無法直接連線。請嘗試同一 Wi-Fi，或切換可允許連線的網路。'
        };
        this.fail(messages[error.type] || '網頁連線失敗，請重新建立或加入房間。');
      });
      peer.on('disconnected', () => {
        if (this.peer !== peer) return;
        this.message = '配對服務連線中斷，正在重新連線…'; this.onChange();
        this.later(() => { if (this.peer === peer && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 1500);
      });
      this.heartbeat = setInterval(() => {
        if (!this.channel?.open) return;
        if (Date.now()-this.lastMessage > 15000) { this.lost('對手沒有回應，該局已停止。'); return; }
        this.raw({type:'ping'});
      }, 1000);
    }
    bind(conn) {
      this.channel = conn; this.lastMessage = Date.now(); let count = 0, windowStart = Date.now();
      const timeout = this.later(() => { if (this.channel === conn && !conn.open) this.lost('無法與對手建立連線，請重新加入。'); }, 20000);
      conn.on('open', () => {
        if (this.channel !== conn) return;
        clearTimeout(timeout); this.lastMessage = Date.now(); this.message = '';
        if (this.role === 'host') { this.match.join(1); this.raw({type:'joined',owner:1}); this.publish(); }
      });
      conn.on('data', data => {
        if (this.channel !== conn) return;
        if (Date.now()-windowStart >= 1000) { count=0; windowStart=Date.now(); }
        if (++count > 120 || !data || typeof data !== 'object' || Array.isArray(data)) { this.lost('收到無效連線資料，該局已停止。'); return; }
        this.lastMessage = Date.now();
        if (data.type === 'ping') { this.raw({type:'pong'}); return; }
        if (data.type === 'pong') return;
        if (this.role === 'host') {
          // A guest's payload cannot choose a player or replace the board.
          if (this.match.receive(1,data)) this.publish();
        } else if (data.type === 'error') this.fail(typeof data.message === 'string' ? data.message.slice(0,200) : '房間無法加入。');
        else if (data.type === 'joined' && data.owner === 1) { this.owner=1; this.message=''; this.onChange(); }
        else if (data.type === 'state' && this.owner === 1) {
          if (!validSnapshot(data)) { this.fail('房主的遊戲版本或資料不相容，請雙方重新整理頁面。'); return; }
          if (data.revision <= this.lastRevision) return;
          this.lastRevision=data.revision; this.apply(data);
        }
      });
      conn.on('close', () => { if (this.channel === conn) this.lost('對手已離開，該局已停止。'); });
      conn.on('error', () => { if (this.channel === conn) this.lost('對手連線中斷，該局已停止。'); });
    }
    apply(data) {
      this.connected=data.connected; this.ready=data.ready;
      this.onState(data.game); this.onChange();
    }
    publish() {
      const data=this.match.snapshot();
      if (this.raw(data) !== false) this.apply(data);
    }
    raw(data) {
      if (!this.channel?.open) return;
      if (this.channel.dataChannel?.bufferedAmount > 256*1024) { this.lost('對手網路無法跟上，該局已停止。'); return false; }
      try { this.channel.send(data); } catch { this.lost('資料傳送失敗，請重新加入。'); return false; }
    }
    send(data) {
      if (!this.active || this.owner === null) return;
      if (this.owner === 0) { if (this.match.receive(0,data)) this.publish(); }
      else this.raw(data);
    }
    lost(message) {
      const conn=this.channel; this.channel=null; conn?.close();
      if (this.owner === 0 && this.match) { this.match.leave(1); this.message=message+' 房號保留，可讓朋友重新加入。'; this.publish(); }
      else this.fail(message+' 請重新加入房間。');
    }
    fail(message) { this.leave(); this.message=message; this.onChange(); }
    leave() {
      clearInterval(this.tickTimer); clearInterval(this.heartbeat);
      for (const timer of this.timers) clearTimeout(timer); this.timers.clear();
      const peer=this.peer; this.peer=null; this.channel=null; this.match=null;
      this.active=false; this.owner=null; this.connected=[false,false]; this.ready=[false,false]; this.room=''; this.lastRevision=0;
      peer?.destroy();
    }
  }
  const api={PeerConnection,normalizeRoom,validSnapshot};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.FlipPeer=api;
})(globalThis);
