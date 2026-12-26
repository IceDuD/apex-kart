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

test('unconfirmed taps predict one normal or gold burst without charging twice on ack',()=>{
  for(const charge of [1.75,2]) {
    const {s,net}=setup();
    s.cars[1].charge=charge;
    const cmd=net.input({boost:true},1);
    net.input({boost:false},3);
    let last=Infinity;
    function check(now){
      const c=net.sample(now).cars[1];
      assert.equal(c.charge,charge===2?0:.75);
      assert.ok(c.boost>0 && c.boost<last);
      assert.equal(c.gold,charge===2?c.boost:0);
      last=c.boost;
    }
    for(const now of [17,33,50,75,100]) check(now);
    const next=structuredClone(s);
    sim.step(next,[{},cmd.input]);
    net.accept({state:next,ack:[0,1]},110);
    check(126);
    assert.equal(s.cars[1].charge,charge);
  }
});

test('a quick reset snaps back once, and protection rejects predicted boost and reset',()=>{
  const {s,net}=setup(), old=s.cars[1].progress;
  net.sample(1);
  const cmd=net.input({reset:true},2);
  net.input({reset:false},3);
  const shown=net.sample(18).cars[1];
  assert.ok(Math.abs(shown.progress-(old-10))<.01);
  assert.ok(shown.phased>2.95 && shown.phased<=3);
  const next=structuredClone(s);
  sim.step(next,[{},cmd.input]);
  sim.step(next,[{},{}]);
  net.accept({state:next,ack:[0,2]},40);
  net.input({boost:true},43);
  net.input({reset:true},66);
  const later=net.sample(90).cars[1];
  assert.ok(later.phased>2.7 && later.phased<shown.phased);
  assert.equal(later.charge,2);
  assert.equal(later.boost,0);
  assert.ok(Math.abs(later.progress-shown.progress)<.01);
  assert.equal(s.cars[1].progress,old);
});

test('predict the slipstream trigger between packets without spending nitro or altering the room',()=>{
  const {s,net}=setup();
  const [front,rear]=s.cars;
  for(const [index,c] of s.cars.entries()){
    const progress=index?5:15, p=sim.at(progress);
    Object.assign(c,p,{progress,offset:0,gas:true,vx:30*Math.sin(p.angle),vz:30*Math.cos(p.angle)});
  }
  rear.draft=sim.draftDuration-.05;
  const initial=structuredClone(s);
  const charging=net.sample(25).cars[1];
  assert.ok(charging.draft>rear.draft && charging.slip===0);
  const predicted=net.sample(75).cars[1];
  assert.equal(predicted.draft,0);
  assert.ok(predicted.slip>.58 && predicted.slip<=sim.slipDuration);
  assert.equal(predicted.charge,2);
  assert.equal(predicted.boost,0);
  assert.equal(front.slip,0);
  assert.deepEqual(s,initial);
  const next=structuredClone(s);
  sim.step(next,[{gas:true},{gas:true}],.08);
  net.accept({state:next,ack:[0,0]},80);
  assert.ok(net.sample(100).cars[1].slip<predicted.slip);
});

test('a v2 room predicts Super Nitro but never fabricates slipstream progress',()=>{
  const s=sim.create('online');
  s.time=1;
  for(const [i,c] of s.cars.entries()) {
    const progress=i?5:15;
    Object.assign(c,sim.at(progress),{progress,offset:0,gas:true,vz:30,charge:2});
    delete c.draft;
    delete c.slip;
  }
  const net=new KartSync(sim,1,s,0);
  net.input({gas:true,boost:true},1);
  const rear=net.sample(100).cars[1];
  assert.ok(rear.gold>0);
  assert.equal(rear.draft,0);
  assert.equal(rear.slip,0);
});

test('older rooms wait for authoritative reset and nitro rules while predicting driving',()=>{
  const s=sim.create('online');
  s.time=2;
  s.cars[1].charge=2;
  for(const c of s.cars){ delete c.gold; delete c.phased; delete c.draft; delete c.slip }
  const net=new KartSync(sim,1,s,0);
  net.input({gas:true,boost:true},1);
  net.input({gas:true,reset:true},20);
  const c=net.sample(42).cars[1];
  assert.ok(c.progress>s.cars[1].progress);
  assert.equal(c.charge,2);
  assert.equal(c.gold,0);
  assert.equal(c.phased,0);
  assert.equal(c.draft,0);
  assert.equal(c.slip,0);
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
