'use strict';
const {test}=require('node:test');
const {EventEmitter} = require('node:events');
const assert = require('node:assert/strict');
const sim = require('../assets/sim');
globalThis.window = globalThis;
globalThis.kartT = s=>s;
let now = 0;
globalThis.performance = {now(){return now}};
require('../assets/peer');
test('local WebRTC failures and a full room use the same locale-neutral error format as LAN',async()=>{
 for(const code of ['WEBRTC_REQUIRED','ROOM_FULL','DIRECT_FAILED']){
  const peer=new KartPeer(),link=new EventEmitter(),received=[];
  peer.onmessage=e=>received.push(JSON.parse(e.data));
  await Promise.resolve();
  if(code==='WEBRTC_REQUIRED')await peer.init({type:'join',code:'123456'});
  else if(code==='DIRECT_FAILED')peer.listen(null);
  else{peer.listen(link);link.emit('data',JSON.stringify({type:'full'}))}
  assert.deepEqual(received,[{type:'error',code,message:code}]);
  assert.equal(peer.readyState,3)
 }
});
let match;
globalThis.KartMatch = class {
  constructor(track,emit){this.emit=emit;this.track=track;this.packets=[];match=this}
  start(){this.emit({type:'start',track:this.track,state:sim.create('online')})}
  receive(seat,msg){this.packets.push([seat,msg])}
  stop(){}
};
async function setup(fallback) {
  const host = new KartPeer(),guest = new KartPeer();
  host.room=guest.room='233456';
  host.host=true;guest.host=false;host.track=1;
  const reliable=[],binary=[],read=[];
  guest.onmessage=e=>read.push(JSON.parse(e.data));
  await Promise.resolve();
  const links=[new EventEmitter(),new EventEmitter()], dcs=[];
  for(const [i,c] of links.entries()){
    c.open=true;c.dataChannel={bufferedAmount:0};
    c.send=s=>{let msg=JSON.parse(s);reliable.push(msg);
      if(fallback==='legacy' && !i) {delete msg.frames;delete msg.round;delete msg.ack;}
      if(fallback==='v1' && !i && msg.type==='room') msg.frames=1;
      if(fallback==='v2' && !i && msg.type==='room') msg.frames=2;
      if(fallback==='v3' && !i && msg.type==='room') msg.frames=3;
      if(['legacy','v1','v2'].includes(fallback) && !i && msg.state) {
        for(const car of msg.state.cars) {delete car.draft;delete car.slip;delete car.draftLock}
      }
      if((fallback==='legacy'||fallback==='v1') && !i && msg.state) {
        for(const car of msg.state.cars) {delete car.gold;delete car.phased}
      }
      links[1-i].emit('data',JSON.stringify(msg))};
    if(fallback!=='none'&&!(fallback==='one'&&i))c.peerConnection={createDataChannel(name,opts){
      assert.equal(name,'kart-frames-v4');
      assert.deepEqual(opts,{id:23,ordered:false,negotiated:true,maxRetransmits:0});
      if(fallback==='error')throw new Error();
      const dc=dcs[i]={readyState:'open',bufferedAmount:0,send(data){binary.push(data)},close(){this.readyState='closed';this.onclose()}};
      return dc;
    }};
  }
  guest.listen(links[1]);host.listen(links[0]);links[1].emit('open');links[0].emit('open');
  assert.equal(read.at(-1).type,'start');
  return {read,host,guest,reliable,links,binary,dcs,match};
}
const send=(match,state,n)=>match.emit({type:'state',state,ack:[2*n,n]});
async function basic() {
  const {read,host,guest,reliable,links,binary,dcs,match}=await setup();
  const s=sim.create('online'), input={gas:true,reset:true};
  const deliver=(data=binary.at(-1))=>dcs[1].onmessage({data});
  guest.send(JSON.stringify({type:'input',input,seq:13}));
  assert.deepEqual(match.packets,[[1,{type:'input',input,seq:13}]]);
  let totals=0,bytes=0,plain=0;
  for(let n=1;n<9400;n++){
    const karts=s.cars.map((_,i)=>sim.bot(s,i,2));
    sim.step(s,karts);
    if(n%2)continue;
    now+=33;
    send(match,s,n);assert.equal(binary.length,n/2);
    if(n%8===0)continue;
    deliver();
    const last=read.at(-1);
    assert.deepEqual(last.state,JSON.parse(JSON.stringify(s)));
    assert.deepEqual(last.ack,[2*n,n]);totals++;bytes+=binary.at(-1).byteLength;plain+=JSON.stringify({type:'state',state:s,ack:[2*n,n]}).length;
    let count=read.length;
    if(n>=6){deliver(binary.at(-2));deliver();assert.equal(read.length,count)}
    if(s.cars.every(c=>c.finish!==null))break;
  }
  console.log({completedLaps:s.cars.map(c=>c.lapTimes.length),totals,bytes,plain,saved:1-bytes/plain});
  assert.ok(s.cars.every(c=>c.finish!==null));
  let count=read.length;
  for(const v of [NaN,-1,1.5,Infinity,Number.MAX_VALUE]){
    const bad=binary.at(-1).slice(0);const d=new DataView(bad);
    d.setFloat64(8,s.time+10);
    d.setFloat64(16,v);deliver(bad);assert.equal(read.length,count)
  }
  for(let i=0;i<=728;i++) {deliver(new ArrayBuffer(i));assert.equal(read.length,count)}
  guest.send(JSON.stringify({type:'state',state:s}));
  assert.equal(match.packets.length,1);
  match.emit({type:'end',state:s});
  assert.equal(read.at(-1).type,'end');
  match.start();
  assert.equal(read.at(-1).type,'start');
  deliver();
  assert.equal(read.at(-1).type,'start','no previous round messages');
  const s2=sim.create('online');
  s2.time=1;send(match,s2,1);deliver();assert.equal(read.at(-1).state.time,1);
  let nf=binary.length;dcs[0].bufferedAmount=99999;
  s2.time=2;send(match,s2,2);assert.equal(binary.length,nf);
  dcs[0].bufferedAmount=0;
  now+=700;s2.time=3;send(match,s2,3);
  assert.equal(binary.length,nf);
  assert.equal(read.at(-1).state.time,3);
  assert.equal(reliable.at(-1).type,'state');
  dcs[0].onerror();s2.time=4;send(match,s2,4);
  assert.equal(read.at(-1).state.time,4);
  links[0].dataChannel.bufferedAmount=99999;
  s2.time=5;send(match,s2,5);assert.equal(read.at(-1).state.time,4);
  match.emit({type:'end',state:s2});assert.equal(read.at(-1).type,'end');
  host.close();guest.close();
}
async function others(){
  for(const fallback of ['none','one','error','legacy','v1','v2','v3']) {
    const {read,host,guest,binary,match,links}=await setup(fallback);
    if(fallback==='v1') links[1].send(JSON.stringify({type:'frames',round:1}));
    if(fallback==='v2') links[1].send(JSON.stringify({type:'frames',round:1,version:2}));
    if(fallback==='v3') links[1].send(JSON.stringify({type:'frames',round:1,version:3}));
    const s=sim.create('online');s.time=1;
    send(match,s,3);
    assert.equal(binary.length,0);assert.equal(read.at(-1).state.time,1);
    assert.deepEqual(read.at(-1).state.cars.map(c=>c.draftLock),[0,0]);
    assert.deepEqual(read.at(-1).ack,fallback==='legacy'?undefined:[6,3]);
    if(fallback!=='legacy'){
      s.time=2;match.emit({type:'state',state:s,ack:[1,-1]});
      assert.equal(read.at(-1).state.time,1);
    }
    match.emit({type:'end',state:s});assert.equal(read.at(-1).type,'end');
    match.start();assert.equal(read.at(-1).type,'start');
    host.close();guest.close();
  }
}
test('packet loss, round separation, timing fidelity and fallback under congestion', basic);
test('legacy peers and browsers without a second channel', others);
test('a full timing history and two active wake timers fit into one snapshot',async()=>{
  const {read,host,guest,binary,dcs,match}=await setup();
  const state=sim.create('online');
  state.time=100;
  for(const c of state.cars) Object.assign(c,{
    lapTimes:[30,31,32],invalidLaps:[1,2,3],splits:Array(9).fill(10)
  });
  state.cars[0].slip=.4;
  state.cars[1].draftLock=sim.draftCooldown;
  send(match,state,1);
  const data=binary[0];
  assert.equal(data.byteLength,720);
  dcs[1].onmessage({data});
  assert.deepEqual(read.at(-1).state,JSON.parse(JSON.stringify(state)));
  host.close();guest.close();
});
test('draft, slip and cooldown survive a dropped frame, out-of-order delivery and reliable fallback',async()=>{
  const {read,host,guest,binary,dcs,match}=await setup();
  const s=sim.create('online'), c=s.cars[1];
  s.time=9.9;
  send(match,s,0);
  assert.equal(binary.pop().byteLength,464);
  s.time=10;
  c.draft=.98;
  send(match,s,1);
  assert.equal(binary[0].byteLength,472);
  dcs[1].onmessage({data:binary[0]});
  assert.equal(read.at(-1).state.cars[1].draft,c.draft);
  s.time+=.02;
  c.draft=0;
  c.slip=sim.slipDuration;
  send(match,s,2);
  s.time+=.04;
  c.slip-=.04;
  send(match,s,3);
  dcs[1].onmessage({data:binary[2]});
  dcs[1].onmessage({data:binary[1]});
  assert.deepEqual(read.at(-1).state,JSON.parse(JSON.stringify(s)));
  s.time+=c.slip;
  c.slip=0;
  c.draftLock=sim.draftCooldown;
  send(match,s,4);
  assert.equal(binary[3].byteLength,472);
  dcs[1].onmessage({data:binary[3]});
  dcs[1].onmessage({data:binary[2]});
  assert.deepEqual(read.at(-1).state,JSON.parse(JSON.stringify(s)));
  const badMask=binary[3].slice(0), view=new DataView(badMask);
  view.setFloat64(8,s.time+1);
  view.setFloat64((4+22+1)*8,256); // Unknown flag in the first car's mask.
  dcs[1].onmessage({data:badMask});
  assert.equal(read.at(-1).state.time,s.time);
  for(const fallback of [false,true]){
    if(fallback) now+=700;
    const n=read.length;
    for(const bad of [{draft:NaN},{draft:-.1},{draft:1.1},{slip:Infinity},{slip:-.1},{slip:sim.slipDuration+.01},
        {draftLock:-.1},{draftLock:sim.draftCooldown+.01},{draftLock:undefined},
        {draft:.1,draftLock:1},{slip:.1,draftLock:1},{draft:1,slip:.2},
        {slip:undefined},{draft:undefined,slip:undefined}]) {
      const invalid=structuredClone(s);
      invalid.time+=1;
      Object.assign(invalid.cars[0],bad);
      send(match,invalid,5);
      if(!fallback) dcs[1].onmessage({data:binary.at(-1)});
      assert.equal(read.length,n);
    }
  }
  s.time+=.1;
  c.draftLock-=.1;
  send(match,s,6);
  assert.deepEqual(read.at(-1).state,JSON.parse(JSON.stringify(s)));
  host.close();guest.close();
});
test('a lost activation frame cannot hide gold or protection, and malformed timers are ignored',async()=>{
  const {read,host,guest,binary,dcs,match}=await setup();
  const s=sim.create('online');
  s.time=1;
  s.cars[0].charge=2;
  sim.step(s,[{boost:true},{reset:true}]);
  send(match,s,1);
  sim.step(s,[{},{}]);
  send(match,s,2);
  dcs[1].onmessage({data:binary[1]});
  dcs[1].onmessage({data:binary[0]});
  assert.deepEqual(read.at(-1).state,JSON.parse(JSON.stringify(s)));
  assert.ok(read.at(-1).state.cars[0].gold>0 && read.at(-1).state.cars[1].phased>2.9);
  assert.equal(read.at(-1).state.cars[1].resetHeld,false);
  const count=read.length;
  for(const bad of [{gold:NaN},{gold:-1},{gold:10},{phased:Infinity},{phased:3.1},{phased:-1}]) {
    const invalid=structuredClone(s);
    invalid.time+=1;
    Object.assign(invalid.cars[0],bad);
    send(match,invalid,3);
    dcs[1].onmessage({data:binary.at(-1)});
    assert.equal(read.length,count);
  }
  now+=700;
  sim.step(s,[{},{}]);
  send(match,s,4);
  assert.deepEqual(read.at(-1).state,JSON.parse(JSON.stringify(s)));
  host.close();guest.close();
});
