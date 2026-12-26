'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');

function lineUp(mode='pve', seat=0) {
  const state = Sim.create(mode);
  state.time = 1;
  const rear = state.cars[seat], lead = state.cars[1-seat];
  Object.assign(rear, {x:0, z:1, progress:1, offset:0, vz:22});
  Object.assign(lead, {x:0, z:11, progress:11, offset:0, vz:22});
  return {state,rear,lead};
}

for (const mode of ['pve', 'online']) {
  test(mode+' gives only the following kart a burst at two consecutive seconds', () => {
    for (const seat of [0,1]) for (const hz of [30,60,120]) {
      const {state,rear,lead} = lineUp(mode, seat);
      rear.charge = 1.5;
      const drive = [{gas:true},{gas:true}];
      for (let i=0; i<2*hz-1; i++) Sim.step(state, drive, 1/hz);
      assert.ok(Math.abs(rear.draft - (2-1/hz)) < 1e-8);
      assert.equal(rear.slip,0);
      Sim.step(state,drive,1/hz);
      assert.equal(rear.slip, .65);
      assert.equal(rear.draft,0);
      assert.ok(rear.vz > lead.vz+4);
      assert.equal(lead.slip+lead.draft,0);
      assert.equal(rear.boost,0);
      assert.equal(rear.charge,1.5);
      Sim.step(state,drive,.64);
      assert.ok(rear.slip>0);
      assert.equal(rear.draft,0);
      Sim.step(state,drive,.01);
      assert.equal(rear.slip,0);
    }
  });
}

test('a broken draft does not survive a lane change, brake, reset or finish', () => {
  for (const breakLine of [
    (a,b)=>{b.x=-3; b.offset=3;},
    (a,b)=>{b.z=27; b.progress=27;},
    (a,b)=>{b.z=4.5; b.progress=4.5;},
    (a,b)=>{b.phased=1;},
    (a,b)=>{b.finish=2;},
    (a,b)=>{b.vz=-20;},
    (a,b)=>{b.progress+=Sim.length;},
    (a,b,q)=>{q.brake=true;},
    (a,b,q)=>{q.reset=true;}
  ]) {
    const {state,rear,lead}=lineUp(), q={gas:true};
    rear.draft=1.999;
    breakLine(rear,lead,q);
    Sim.step(state,[q,{gas:true}],1/120);
    assert.equal(rear.draft+rear.slip,0);
  }
  const trial=Sim.create('trial');
  trial.time=0;
  for(let tick=0; tick<240; tick++) Sim.step(trial,[{gas:true,drift:true}]);
  assert.equal(trial.cars[0].charge,0);
  assert.equal(trial.cars[0].draft+trial.cars[0].slip,0);
});

test('a rear-end collision preserves both regular and super nitro but transfers momentum', () => {
  for(const mode of ['pve','online']) for(const seat of [0,1]){
    const {state,rear,lead}=lineUp(mode,seat);
    Object.assign(rear,{vz:48,boost:1.5});
    Object.assign(lead,{vz:22,z:3.65,progress:3.65,boost:2.5,gold:2.5});
    Sim.step(state,[{gas:true},{gas:true}],1/120);
    assert.ok(rear.impact>.55 && lead.impact>.55);
    assert.ok(rear.vz<45 && lead.vz>25);
    assert.ok(Math.abs(rear.boost - (1.5-1/120))<1e-9);
    assert.ok(Math.abs(lead.gold - (2.5-1/120))<1e-9);
    assert.equal(lead.boost,lead.gold);
  }
});

test('slipstream adds to nitro without extending its timer or refilling either tank', () => {
  const {state,rear,lead}=lineUp();
  Object.assign(rear,{boost:1,gold:1,draft:1.999,charge:.5,vz:48});
  lead.vz=48;
  Sim.step(state,[{gas:true},{gas:true}]);
  assert.ok(rear.slip>0 && rear.vz>52);
  assert.equal(rear.charge,.5);
  assert.ok(Math.abs(rear.gold - (1-1/60))<1e-9);
  Sim.step(state,[{brake:true},{}]);
  assert.equal(rear.slip+rear.boost+rear.gold,0);
});

test('Awakening uses both nitro strategies and legal inputs from either Coast grid slot', () => {
  for(const seat of [0,1]){
    const state=Sim.create(), c=state.cars[seat];
    let regular=false,superNitro=false;
    while(c.finish===null && state.time<61){
      const before=structuredClone(c);
      const q=Sim.bot(state,seat,4);
      assert.deepEqual(c,before);
      assert.ok(q.steer>=-1 && q.steer<=1);
      if(q.boost){
        assert.ok(c.charge>=1 && !c.boostHeld && !c.phased && !q.brake);
        if(c.charge===Sim.boostCapacity)superNitro=true;
        else regular=true;
      }
      const controls=[{},{}]; controls[seat]=q;
      Sim.step(state,controls);
      assert.equal(c.impact,0);
      assert.equal(c.slip,0);
    }
    assert.ok(regular && superNitro);
    assert.ok(c.finish>0 && c.finish<60);
    assert.equal(c.lapTimes.length,3);
    assert.ok(c.lapTimes.slice(1).every(lap=>lap<19.7));
  }
});

test('Coast mixes more singles than Super Nitro and stays below 18.5 s per flying lap without a tow', () => {
  for(const hz of [30,60,120]) for(const seat of [0,1]){
    const state=Sim.create(), kart=state.cars[seat];
    state.cars=[kart];
    let single=0, superNitro=0;
    while(kart.finish===null && state.time<62){
      const input=Sim.bot(state,0,4);
      if(input.boost){
        if(kart.charge>=Sim.boostCapacity)superNitro++;
        else single++;
      }
      Sim.step(state,[input],1/hz);
      assert.equal(kart.impact,0,`contact at ${kart.progress} m, grid ${seat}, ${hz} Hz`);
    }
    assert.ok(single>superNitro && superNitro>0, `${single} single, ${superNitro} super at ${hz} Hz`);
    assert.ok(kart.finish>0 && kart.finish<58.5);
    assert.equal(kart.splits.length,9);
    assert.ok(kart.lapTimes.slice(1).every(lap=>lap<18.5));
  }
});

test('Awakening chains nitro against Extreme and both karts can finish the same race', () => {
  for(const seat of [0,1]){
    const state=Sim.create(),kart=state.cars[seat],opponent=state.cars[1-seat];
    let chained=false;
    while(state.time<100 && state.cars.some(c=>c.finish===null)){
      const inputs=state.cars.map((c,i)=>c.finish===null?Sim.bot(state,i,i===seat?4:3):{});
      if(inputs[seat].boost && kart.boost>0)chained=true;
      Sim.step(state,inputs);
      if(kart.finish===null)assert.equal(kart.impact,0,'unexpected contact against Extreme on Coast');
    }
    assert.ok(chained);
    assert.ok(kart.finish>0 && kart.finish<opponent.finish);
    for(const c of state.cars){
      assert.equal(c.splits.length,9);
      assert.equal(c.lapTimes.length,3);
      assert.ok(Math.abs(c.splits.reduce((sum,t)=>sum+t,0)-c.finish)<1e-7);
    }
  }
});
