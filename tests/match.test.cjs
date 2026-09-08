const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Match}=require('../docs/match.js');
const {normalizeRoom,validSnapshot,PeerConnection}=require('../docs/peer-network.js');

function playing() {
  const match=new Match();match.join(0);match.join(1);
  match.receive(0,{type:'ready'});match.receive(1,{type:'ready'});match.receive(0,{type:'start'});
  return match;
}
test('room codes accept formatted invitations and reject IPs or malformed codes',()=>{
  assert.equal(normalizeRoom(' abcd-2345 '),'ABCD2345');
  for(const code of ['','1234','192.168.1.1','<script>','O0I1ABCD']) assert.throws(()=>normalizeRoom(code));
});
test('browser authority requires both ready and host privileges',()=>{
  const m=new Match(2);assert.equal(m.join(1),false);m.join(0,2);m.join(1);
  assert.equal(m.join(1),false);assert.equal(m.receive(0,{type:'start'}),false);
  m.receive(0,{type:'ready'});m.receive(1,{type:'ready'});
  assert.equal(m.receive(1,{type:'start'}),false);assert.equal(m.receive(1,{type:'color',color:1}),false);
  m.receive(0,{type:'color',color:1});assert.deepEqual(m.ready,[false,false]);
  m.receive(0,{type:'ready'});m.receive(1,{type:'ready'});assert.equal(m.receive(0,{type:'start'}),true);
  assert.equal(m.game.state,'playing');
});
test('snapshot is independent from the authority and guest cannot replace state',()=>{
  const m=playing(),snapshot=m.snapshot();snapshot.game.board[0][0]=2;snapshot.ready[0]=false;
  assert.equal(m.game.board[0][0],1);assert.equal(m.ready[0],true);
  assert.equal(m.receive(1,{type:'state',game:{state:'over'}}),false);
  m.receive(1,{type:'input',owner:0,action:'drop'});assert.deepEqual(m.game.locked,[0,1]);
});
test('soft drop release and lease expiry stop acceleration, pause clears both inputs',()=>{
  const m=playing();m.receive(1,{type:'input',action:'soft',down:true},1000);
  m.tick(.08,1100);assert.equal(m.fast[1],true);
  m.tick(.08,2501);assert.equal(m.fast[1],false);
  m.receive(0,{type:'input',action:'soft',down:true});m.receive(0,{type:'pause'});
  assert.deepEqual(m.fast,[false,false]);const elapsed=m.game.elapsed;m.tick(.1);assert.equal(m.game.elapsed,elapsed);
});
test('real complete matches produce valid snapshots through rematch and disconnect',()=>{
  let seed=123456;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<20;i++) {
    const m=playing();m.game.random=random;
    for(let n=0;n<300&&m.game.state==='playing';n++) {
      for(let j=0,k=Math.floor(random()*9)-4;j<Math.abs(k);j++) m.receive(n%2,{type:'input',action:k<0?'left':'right'});
      m.receive(n%2,{type:'input',action:'drop'});assert.ok(validSnapshot(m.snapshot()));
    }
    assert.equal(m.game.state,'over');assert.ok(validSnapshot(m.snapshot()));
    m.leave(1);assert.ok(validSnapshot(m.snapshot()));m.join(1);
    assert.equal(m.game.state,'ready');assert.deepEqual(m.ready,[false,false]);
  }
});
test('invalid snapshots fail validation before rendering',()=>{
  for(const mutate of [s=>s.game.board[0].pop(),s=>s.game.pieces[0].shape='__proto__',s=>s.game.pieces[0].rot=4,
    s=>s.game.queues[0]=['<svg>'],s=>s.game.state='unknown',s=>s.game.elapsed=NaN,s=>s.game.sides[1].dir=0,
    s=>{s.game.state='over';s.game.winner=null;},s=>s.connected=[true]]) {
    const state=playing().snapshot();mutate(state);assert.ok(!validSnapshot(state));
  }
});
test('backpressure stops host match without restoring stale playing snapshot',()=>{
  const states=[],connection=new PeerConnection(()=>{},game=>states.push(game.state));
  connection.active=true;connection.owner=0;connection.role='host';connection.match=playing();
  connection.channel={open:true,dataChannel:{bufferedAmount:300*1024},close(){}};
  connection.publish();assert.deepEqual(states,['ready']);assert.deepEqual(connection.connected,[true,false]);
  connection.leave();assert.equal(connection.active,false);
});
