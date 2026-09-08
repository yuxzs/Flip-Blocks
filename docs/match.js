/* Shared authority for the Node LAN server and browser room host. */
(function(root) {
  'use strict';
  const { Game } = typeof module !== 'undefined' && module.exports ? require('./game-core.js') : root.FlipBlocks;
  class Match {
    constructor(color = 1) {
      this.game = new Game(); this.game.reset(color); this.game.state = 'ready';
      this.connected = [false, false]; this.ready = [false, false];
      this.fast = [false, false]; this.fastUntil = [0, 0]; this.revision = 0;
    }
    join(owner, color = 1) {
      if (![0, 1].includes(owner) || this.connected[owner] || (owner === 1 && !this.connected[0])) return false;
      if (owner === 0) { this.game.reset(color === 2 ? 2 : 1); this.game.state = 'ready'; }
      this.connected[owner] = true; this.ready.fill(false); this.stopInput(); return true;
    }
    leave(owner) {
      if (![0, 1].includes(owner)) return;
      this.connected[owner] = false;
      if (owner === 0) this.connected.fill(false);
      this.ready.fill(false); this.stopInput(); this.game.state = 'ready'; this.game.winner = null;
    }
    stopInput() { this.fast.fill(false); this.fastUntil.fill(0); }
    receive(owner, msg, now = Date.now()) {
      if (![0, 1].includes(owner) || !this.connected[owner] || !msg || typeof msg !== 'object' || Array.isArray(msg)) return false;
      const { game, ready, connected, fast, fastUntil } = this;
      if (msg.type === 'ready' && game.state === 'ready') ready[owner] = !ready[owner];
      else if (msg.type === 'color' && owner === 0 && game.state === 'ready' && [1, 2].includes(msg.color)) {
        game.reset(msg.color); game.state = 'ready'; ready.fill(false);
      } else if (msg.type === 'start' && owner === 0 && game.state === 'ready' && connected.every(Boolean) && ready.every(Boolean)) {
        game.reset(game.sides[0].color); this.stopInput();
      } else if (msg.type === 'restart' && owner === 0 && game.state !== 'ready') {
        game.reset(game.sides[0].color); game.state = 'ready'; ready.fill(false); this.stopInput();
      } else if (msg.type === 'pause' && game.state === 'playing') { game.pause(); this.stopInput(); }
      else if (msg.type === 'resume' && game.state === 'paused' && connected.every(Boolean)) { game.pause(); this.stopInput(); }
      else if (msg.type === 'input' && game.state === 'playing') {
        if (msg.action === 'left') game.move(owner, -1);
        else if (msg.action === 'right') game.move(owner, 1);
        else if (msg.action === 'rotate') game.rotate(owner);
        else if (msg.action === 'drop') game.step(owner, true);
        else if (msg.action === 'step') game.step(owner);
        else if (msg.action === 'soft' && typeof msg.down === 'boolean') {
          fast[owner] = msg.down; fastUntil[owner] = now + 1500;
        } else return false;
      } else return false;
      return true;
    }
    tick(dt, now = Date.now()) {
      for (let i = 0; i < 2; i++) if (now > this.fastUntil[i]) this.fast[i] = false;
      if (this.game.state !== 'playing') return false;
      this.game.tick(dt, this.fast); return true;
    }
    snapshot() {
      // Never hand the UI a reference to the authority's mutable game arrays.
      return JSON.parse(JSON.stringify({type:'state', revision:++this.revision, game:this.game, connected:this.connected, ready:this.ready}));
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { Match };
  else root.FlipMatch = { Match };
})(globalThis);
