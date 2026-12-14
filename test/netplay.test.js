'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const sim=require('../assets/sim.js');
const KartSync=require('../assets/netplay.js');

function setup(){
  const s=sim.create('online');
  s.time=1;
  s.cars[1].charge=2;
  return {s,net:new KartSync(sim,1,s,0)};
}

test('a driver can react before a 160 ms round trip without altering the room',()=>{
  const {s,net}=setup(), pristine=structuredClone(s);
  const command=net.input({gas:true,steer:1},0);
  const display=net.sample(16);
  assert.equal(command.seq,1);
  assert.ok(display.cars[1].vz>0 && display.cars[1].steer>0);
  assert.equal(display.cars[0].vz,0);
  assert.deepEqual(s,pristine);
  const next=structuredClone(s);
  sim.step(next,[{},command.input]);
  assert.ok(net.accept({state:next,ack:[0,1]},160));
  assert.equal(net.queue.length,0);
  assert.ok(net.lead>0 && net.lead<=.18);
  assert.equal(net.accept({state:s,ack:[0,0]},190),false);
  assert.equal(net.snapshot,next);
});

test('replaying one unconfirmed boost cannot spend a second tank',()=>{
  const {s,net}=setup();
  const cmd=net.input({boost:true},1);
  net.input({boost:false},3);
  for(const now of [17,33,50,75,100]) assert.equal(net.sample(now).cars[1].charge,1);
  const next=structuredClone(s);
  sim.step(next,[{},cmd.input]);
  net.accept({state:next,ack:[0,1]},110);
  assert.equal(net.sample(126).cars[1].charge,1);
  assert.equal(s.cars[1].charge,2);
});

test('the visual prediction cannot award a lap, sector, or finish',()=>{
  const {s,net}=setup(),c=s.cars[1];
  const progress=3*sim.length-.3;
  Object.assign(c,sim.at(progress,1.95),{progress,lap:3,lapTimes:[30,30],splits:Array(8).fill(10),vz:34});
  s.time=89.98;
  const copy=structuredClone(s);
  const shown=net.sample(65).cars[1];
  assert.ok(shown.progress>3*sim.length);
  assert.equal(shown.finish,null);
  assert.equal(shown.splits.length,8);
  assert.equal(shown.lapTimes.length,2);
  assert.deepEqual(s,copy);
  const next=structuredClone(s);
  sim.step(next,[{},{}]);
  net.accept({state:next,ack:[0,0]},70);
  assert.equal(net.sample(80).cars[1].finish,next.cars[1].finish);
  assert.ok(next.cars[1].finish>89);
});

test('stalls cannot drive indefinitely and stale snapshots cannot rewind a race',()=>{
  const {s,net}=setup();
  net.input({gas:true},0);
  const first=net.sample(100);
  assert.equal(net.sample(2200),first);
  assert.ok(first.time<=s.time+.12);
  const resumed=structuredClone(s);
  resumed.time=3.2;
  net.accept({state:resumed},2210);
  assert.equal(net.sample(2220).time,3.21);
  assert.equal(net.queue.length,0);
});
