'use strict';
const {test}=require('node:test');
const {EventEmitter}=require('node:events');
const {compileFunction}=require('node:vm');
const {createRequire}=require('node:module');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const Sim=require('../assets/sim');
const Tape=require('../assets/tape');
globalThis.window=globalThis;
globalThis.kartT=s=>s;
require('../assets/peer');

// Real room logic with a manual host clock; no network or live timers.
function clock(){
 let now=0,timer;
 const mod={exports:{}};
 compileFunction(fs.readFileSync(require.resolve('../assets/match'),'utf8'),
  ['performance','setInterval','clearInterval','module'])(
   {now:()=>now},fn=>{assert.ok(!timer);return timer=fn},()=>{timer=null},mod
  );
 return {Match:mod.exports,performance:{now:()=>now},tick(){now+=1000/30;timer()},running:()=>!!timer}
}

// Feed the actual server the same masked WebSocket frames a LAN client sends.
function lan({Match,performance}){
 const entry=require.resolve('../assets/server.js'),load=createRequire(entry),server=new EventEmitter();
 server.listen=()=>{};
 compileFunction(fs.readFileSync(entry,'utf8'),['require','__dirname','process','setInterval','console'])(
  name=>name==='node:http'?{createServer:()=>server}:name==='node:perf_hooks'?{performance}:name==='./match.js'?Match:load(name),
  path.dirname(entry),{env:{},argv:[]},()=>({unref(){}}),{log(){}}
 );
 return [0,1].map(()=>{
  const socket=new EventEmitter(),received=[];
  socket.setTimeout=socket.setNoDelay=socket.end=()=>{};
  socket.writable=true;
  socket.write=frame=>{
   if(frame[0]===129)received.push(JSON.parse(frame.subarray(frame[1]===126?4:2)))
  };
  server.emit('upgrade',{url:'/ws',method:'GET',headers:{
   host:'localhost',upgrade:'websocket','sec-websocket-version':'13','sec-websocket-key':'dGhlIHNhbXBsZSBub25jZQ=='
  }},socket,Buffer.alloc(0));
  return {received,close:()=>socket.emit('close'),send(message){
   const body=Buffer.from(JSON.stringify(message));
   const header=body.length<126?Buffer.from([129,128|body.length]):Buffer.from([129,254,body.length>>8,body.length&255]);
   const mask=Buffer.from([1,2,3,4]);
   for(let i=0;i<body.length;i++)body[i]^=mask[i%4];
   socket.emit('data',Buffer.concat([header,mask,body]))
  }}
 })
}

// Ordered PeerJS channel without signalling, using the shipped KartPeer.
async function web(){
 const peers=[new KartPeer(),new KartPeer()],links=[new EventEmitter(),new EventEmitter()];
 await Promise.resolve();
 const clients=peers.map((peer,i)=>{
  const received=[];
  peer.onmessage=e=>received.push(JSON.parse(e.data));
  peer.room='123456';peer.host=i===0;peer.track=1;
  links[i].open=true;
  links[i].send=data=>links[1-i].emit('data',data);
  peer.listen(links[i]);
  return {received,send:msg=>peer.send(JSON.stringify(msg)),close:()=>peer.close()}
 });
 links[1].emit('open');links[0].emit('open');
 return clients
}

function drive(clients,clock,track){
 const sim=Sim.forTrack(track),replay=new Tape.Replay();
 for(const c of clients){
  const start=c.received.at(-1);
  assert.equal(start.type,'start');
  assert.equal(start.track,track);
  assert.deepEqual(start.state,JSON.parse(JSON.stringify(sim.create('online'))));
  c.send({type:'trackOptions'});
  c.send({type:'nextTrack',track:0,revision:0});
 }
 let state=clients[0].received.at(-1).state;
 for(let i=1;i<6000;i++){
  replay.record(state);
  clients.forEach((c,j)=>c.send({type:'input',seq:i,input:sim.bot(state,j,3)}));
  clock.tick();
  const packet=clients[0].received.at(-1);
  state=packet.state;
  if(packet.type==='end')break
 }
 const end=clients[0].received.at(-1);
 assert.equal(end.type,'end');
 assert.ok(end.state.cars.every(c=>c.lapTimes.length===3));
 assert.ok(!clock.running());
 const guest=clients[1].received.at(-1);
 assert.equal(guest.type,'end');
 assert.deepEqual(guest.state,end.state);
 assert.equal(guest.revision,end.revision);
 replay.finish(end.state);
 return {revision:end.revision,film:()=>Tape.raceFilm(sim,replay,0,end.state)}
}

for(const [name,setup] of [['LAN',lan],['WebRTC',web]])test(name+' same room, new course, two fresh votes and intact previous replay',async()=>{
 const time=clock(),clients=await setup(time),[host,guest]=clients;
 if(name==='LAN'){
  host.send({type:'create',track:1,rules:Sim.rules});
  guest.send({type:'join',track:3,code:host.received[0].code,rules:Sim.rules})
 }
 const {revision,film}=drive(clients,time,1);
 assert.ok(revision>0);
 const vote={type:'rematch',revision};
 guest.send(vote);
 host.send({type:'nextTrack',revision,track:-1});
 host.send({type:'nextTrack',revision,track:'2'});
 guest.send({type:'nextTrack',revision,track:3});
 assert.deepEqual(host.received.at(-1).ready,[false,true]);
 host.send({type:'nextTrack',revision,track:2});
 for(const c of clients)assert.deepEqual(c.received.at(-1),{type:'ready',track:2,revision:revision+1,ready:[false,false]});
 const race=film();
 assert.equal(Tape.readRaceFilm(Sim.forTrack(1),race).player,0);
 assert.throws(()=>Tape.readRaceFilm(Sim.forTrack(2),race),/track/);
 host.send({...vote,revision:revision+1});
 guest.send(vote);
 guest.send({type:'rematch'});
 assert.ok(!time.running());
 host.send({...vote,revision:revision+1,ready:false});
 guest.send({...vote,revision:revision+1});
 guest.send({...vote,revision:revision+1});
 assert.deepEqual(host.received.at(-1).ready,[false,true]);
 host.send({...vote,revision:revision+1});
 const second=drive(clients,time,2);
 assert.ok(second.revision>revision+1);
 assert.equal(Tape.readRaceFilm(Sim.forTrack(2),second.film()).player,0);
 const next={type:'rematch',revision:second.revision};
 host.send(next);guest.send({...vote,revision:revision+1});
 assert.ok(!time.running());
 guest.send(next);
 for(const c of clients){
  assert.equal(c.received.at(-1).type,'start');
  assert.equal(c.received.at(-1).track,2)
 }
 host.close();
 if(name==='LAN')assert.equal(guest.received.at(-1).type,'left');
 guest.close();
 assert.ok(!time.running())
});

test('old and new clients can still rematch together on the original track',()=>{
 const time=clock(),packets=[];
 const match=new time.Match(0,msg=>packets.push(msg));
 match.start();
 match.receive(0,{type:'trackOptions'});
 for(let i=0;i<6000&&time.running();++i){
  const state=packets.at(-1).state;
  match.receive(0,{type:'input',input:Sim.bot(state,0,3)});
  time.tick()
 }
 assert.equal(packets.at(-1).type,'end');
 assert.equal(packets.at(-1).revision,0);
 match.receive(0,{type:'nextTrack',track:1,revision:0});
 match.receive(1,{type:'rematch'});match.receive(0,{type:'rematch'});
 assert.equal(packets.at(-1).type,'start');
 assert.equal(packets.at(-1).track,0);
 match.stop()
});

// Exercise the real lobby, socket callbacks and result controls with only
// painting, timing and the browser's DOM replaced.
function ui(){
 const app=fs.readFileSync(require.resolve('../assets/app'),'utf8');
 function section(from,to){
  const i=app.indexOf(from),j=app.indexOf(to,i);
  assert.ok(i>=0&&j>i);
  return app.slice(i,j)
 }
 const elements={},$=id=>elements[id]??={add(){},hidden:false},sent=[];
 const code=[
  section('function send(msg)','function sendInput('),
  section('function panel(','function lobbyCopy('),
  section('function networkError(','const invited='),
  section("const nextTrack=$('#nextTrack')",'function resetResults(')
 ].join('\n');
 const factory=compileFunction(`
  let Sim={id:1,rules:'demo'},socket,sync,liveRoom,timeoutId,phase,player,state,raceOver;
  const lobby={open:true},served=true,direct=false,location={},courses=[['A'],['B'],['C'],['D']];
  const sound={start(){},stop(){}},T=s=>s,prepare=()=>true;
  class WebSocket{readyState=1;send(data){sent.push(JSON.parse(data))}close(){}}
  function setMode(){} function finish(){raceOver=true} function showInvitation(){}
  function start(mode){phase=mode;raceOver=false;clearRematch()}
  function chooseMap(id){Sim.id=id}
  ${code}
  return {open(code){connect(code);return socket},disconnect,releaseReady,get track(){return Sim.id}}
 `,['$','sent','Option','setTimeout','clearTimeout']);
 return Object.assign(factory($,sent,class{},()=>{},()=>{}),{$,sent})
}

test('connection cancellation, host and guest controls, late ready, release and disconnect',()=>{
 for(const index of [0,1]){
  const client=ui(),{$,sent}=client;
  const old=client.open(''),{onopen,onmessage,onerror}=old;
  assert.equal($('#connecting').hidden,false);
  assert.equal($('#choices').hidden,true);
  client.disconnect();
  const ws=client.open(index?'123456':''),receive=msg=>ws.onmessage({data:JSON.stringify(msg)});
  onopen();onmessage({data:'{"type":"start","track":3}'});onerror();
  assert.equal(sent.length,0);
  ws.onopen();
  assert.equal(sent[0].type,index?'join':'create');
  receive({type:'room',code:'123456',rules:'demo',index,track:1});
  receive({type:'start',track:1});
  assert.equal(sent.at(-1).type,'trackOptions');
  receive({type:'end',revision:1});
  assert.equal($('#nextTrackRow').hidden,false);
  const select=$('#nextTrack');
  assert.equal(select.hidden,index===1);
  assert.equal($('#nextTrackName').hidden,index===0);
  receive({type:'ready',track:1,revision:1,ready:[false,true]});
  select.value='2';select.onchange();
  if(!index){
   assert.deepEqual(sent.at(-1),{type:'nextTrack',track:2,revision:1});
   assert.equal($('#again').disabled,true)
  }else assert.equal(sent.at(-1).type,'trackOptions');
  receive({type:'ready',track:2,revision:2,ready:[false,false]});
  receive({type:'ready',track:1,revision:1,ready:[false,true]});
  assert.equal(client.track,1);
  assert.equal($('#nextTrackName').textContent,'C');
  assert.equal($('#again').disabled,false);
  if(index)assert.equal($('#again').textContent,'重新准备');
  client.releaseReady();
  assert.deepEqual(sent.at(-1),{type:'rematch',revision:2,ready:false});
  receive({type:'start',track:2});
  assert.equal(client.track,2);
  assert.equal($('#nextTrackRow').hidden,true);
  receive({type:'end',revision:3});
  receive({type:'left'});
  assert.equal($('#nextTrackRow').hidden,true);
  assert.equal($('#again').hidden,true);
  assert.equal($('#raceNotice').hidden,false)
 }
});
