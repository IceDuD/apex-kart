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
  test(mode+' rewards close drafting after one second at any frame rate', () => {
    for (const seat of [0,1]) for (const hz of [30,60,120]) {
      const {state,rear,lead} = lineUp(mode, seat);
      rear.charge = 1.5;
      lead.z=lead.progress=16;
      const drive = [{gas:true},{gas:true}];
      for (let i=0; i<hz-1; i++) Sim.step(state, drive, 1/hz);
      assert.ok(Math.abs(rear.draft - (1-1/hz)) < 1e-8);
      assert.equal(rear.slip,0);
      Sim.step(state,drive,1/hz);
      assert.equal(rear.slip, Sim.slipDuration);
      assert.equal(rear.draft,0);
      assert.ok(rear.vz > lead.vz+4);
      assert.equal(lead.slip+lead.draft,0);
      assert.equal(rear.boost,0);
      assert.equal(rear.charge,1.5);
      Sim.step(state,drive,Sim.slipDuration-.01);
      assert.ok(rear.slip>0);
      assert.equal(rear.draft,0);
      Sim.step(state,drive,.01);
      assert.equal(rear.slip,0);
      assert.equal(rear.draftLock,Sim.draftCooldown);
      Sim.step(state,drive,.25);
      assert.equal(rear.draft,0);
      assert.ok(rear.draftLock>5);
    }
  });
}

test('a distant wake builds more slowly, fades gradually and stops at the range limit', () => {
  const progress=(gap,side,charge=0)=>{
    const {state,rear,lead}=lineUp();
    Object.assign(lead,Sim.at(1+gap,side),{progress:1+gap,offset:side});
    rear.draft=charge;
    Sim.step(state,[{gas:true},{gas:true}],.1);
    return rear.draft;
  };
  const close=progress(15,0), far=progress(55,0);
  assert.ok(far>0 && far<close);
  assert.ok(progress(15,4)>0 && progress(15,4)<close);
  assert.equal(progress(69,0),0);
  const remaining=progress(69,0,.6);
  assert.ok(remaining>.5 && remaining<.6);
  assert.equal(progress(85,0,.6),0);
});

test('a full charge waits for passing room and an open corner exit', () => {
  const {state,rear,lead}=lineUp();
  const drive=[{gas:true},{gas:true}];
  lead.z=lead.progress=7;
  Sim.step(state,drive,1.1);
  assert.equal(rear.draft,1);
  assert.equal(rear.slip,0);
  rear.offset=2.6;rear.x=-2.6;
  Sim.step(state,drive,1/120);
  assert.equal(rear.slip,Sim.slipDuration);
  const put=(car,p)=>{
    const pose=Sim.at(p);
    Object.assign(car,pose,{progress:p,offset:0,vx:22*Math.sin(pose.angle),vz:22*Math.cos(pose.angle),slip:0})
  };
  let bend=0;
  while(bend<Sim.length && Math.cos(Sim.at(bend+24).angle-Sim.at(bend).angle)>.85)bend++;
  assert.ok(bend<Sim.length);
  put(rear,bend);put(lead,bend+15);rear.draft=1;
  Sim.step(state,drive,1/120);
  assert.equal(rear.slip,0);
  assert.equal(rear.draft,1);
  put(rear,10);put(lead,25);
  Sim.step(state,drive,1/120);
  assert.equal(rear.slip,Sim.slipDuration);
});

test('a draft does not survive braking, reset, a finished rival, reverse driving or a lap gap', () => {
  for (const breakLine of [
    (a,b)=>{b.phased=1;},
    (a,b)=>{b.finish=2;},
    (a,b)=>{b.vz=-20;},
    (a,b)=>{b.progress+=Sim.length;},
    (a,b,q)=>{q.brake=true;},
    (a,b,q)=>{q.reset=true;}
  ]) {
    const {state,rear,lead}=lineUp(), q={gas:true};
    rear.draft=Sim.draftDuration-.005;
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

function contactPair(mode,seat,a,b) {
  const {state,rear,lead}=lineUp(mode,seat);
  Object.assign(rear,{boost:1.5},a);
  Object.assign(lead,{boost:2.5,gold:2.5},b);
  for(const c of state.cars) { c.progress=c.z; c.offset=-c.x; }
  return {state,rear,lead};
}

for(const [kind,a,b] of [
  ['rear-end',{vz:48},{z:3.65}],
  ['head-on',{vz:32},{z:3.8,vz:-32,angle:Math.PI}],
  ['side',{x:-1,vx:24},{x:1,z:1,vx:-24}],
  ['diagonal',{x:-2.4,vx:30,vz:30,angle:Math.PI/4},{z:2}]
]) {
  test(kind+' contact transfers momentum without cutting either nitro timer', () => {
    for(const mode of ['pve','online']) for(const seat of [0,1]){
      const {state,rear,lead}=contactPair(mode,seat,a,b);
      Sim.step(state,[{gas:true},{gas:true}],1/120);
      assert.ok(rear.impact>.55 && lead.impact>.55);
      if(kind==='rear-end')assert.ok(rear.vz<45 && lead.vz>25);
      assert.ok(Math.abs(rear.boost - (1.5-1/120))<1e-9);
      assert.ok(Math.abs(lead.gold - (2.5-1/120))<1e-9);
      assert.equal(lead.boost,lead.gold);
    }
  });
}

test('a spinning bumper clipping the wall during side contact is not a hard body strike', () => {
  for(const side of [-1,1]) for(const seat of [0,1]) {
    // A 7.66 m/s normal body velocity, but 10.19 m/s at the rotating corner.
    const {state,rear,lead}=contactPair('online',seat,
      {x:side*4.35,z:2.5,vx:side*16,vz:24},
      {x:side*6.03,z:1,angle:side*.1,vz:24});
    if(side<0)lead.gold=0;
    Sim.step(state,[{gas:true},{gas:true}],1/120);
    assert.ok(rear.impact>.55 && lead.impact>.55);
    assert.ok(lead.yaw*side<0 && lead.vx*side>0);
    assert.ok(Math.abs(lead.boost-(2.5-1/120))<1e-9);
    assert.equal(lead.gold,side<0?0:lead.boost);
    Sim.step(state,[{brake:true},{brake:true}],1/120);
    assert.equal(lead.boost+lead.gold+rear.boost,0);
  }
});

test('a hard rail strike cuts nitro even in the same or next step as kart contact', () => {
  for(const [steps,inner,outer] of [[1,4.35,6.11],[2,4.25,6.03]]) for(const side of [-1,1]){
    const {state,rear,lead}=contactPair('online',0,
      {x:side*inner,vx:side*26,vz:24},
      {x:side*outer,z:1,vz:24});
    if(side<0)lead.gold=0;
    Sim.step(state,[{gas:true},{gas:true}],steps/120);
    assert.ok(rear.impact>.55 && lead.impact>.55);
    assert.ok(lead.vx*side<0,'the outside kart must actually rebound from the rail');
    assert.equal(lead.boost+lead.gold,0);
    assert.ok(Math.abs(rear.boost-(1.5-steps/120))<1e-9);
  }
});

test('a later independent rail strike still interrupts an active burst', () => {
  const {state,rear,lead}=contactPair('online',1,{vz:48},{z:3.65});
  const gas=[{gas:true},{gas:true}];
  Sim.step(state,gas,1/120);
  assert.ok(rear.impact>.55 && lead.impact>.55);
  Sim.step(state,gas,1);
  assert.ok(lead.boost>0 && lead.gold>0 && lead.progress-rear.progress>4);
  Object.assign(lead,{x:6.1,offset:-6.1,vx:25});
  Sim.step(state,gas,1/120);
  assert.ok(lead.impact>.55 && lead.vx<0);
  assert.equal(lead.boost+lead.gold,0);
});

test('slipstream adds to nitro without extending its timer or refilling either tank', () => {
  const {state,rear,lead}=lineUp();
  Object.assign(rear,{boost:1,gold:1,draft:Sim.draftDuration-.005,charge:.5,vz:48});
  lead.vz=48; lead.z=lead.progress=16;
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
