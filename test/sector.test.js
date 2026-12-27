'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
require('../assets/timing.js');
const {compare,practicePlan} = globalThis.KartAnalysis;

test('recommend the largest cumulative loss from the player seat and omit standing S1 targets',()=>{
  const red = {lapTimes:[21,21],splits:[6,7,8, 7,8,6]};
  const blue = {lapTimes:[23,18],splits:[8,8,7, 6,7,5]};
  assert.deepEqual(practicePlan(compare([red,blue],0)), {suggested:2,targets:[6000,7000,5000]});
  assert.equal(practicePlan(compare([red,blue],1)).suggested,0);
  assert.equal(practicePlan(compare([red,red],1)).suggested,-1);
  const standing={lapTimes:[20],splits:[6,7,7]};
  const partial={lapTimes:[],splits:[5]};
  assert.deepEqual(practicePlan(compare([standing,partial],0)),{suggested:-1,targets:[null,7000,7000]});
});

for(let id=0;id<4;id++){
  const sim=Sim.forTrack(id);
  for(let j=0;j<3;j++)test('track '+id+' S'+(j+1)+' crosses both real gates without creating a full lap',()=>{
    const state=sim.createSector(j), c=state.cars[0];
    const {from,to}=state.section;
    assert.equal(from,j===0?0:sim.cuts[j-1]);
    assert.equal(to,sim.cuts[j]);
    assert.equal(state.cars.length,1);
    assert.equal(c.startTime,null);
    assert.equal(c.progress,from-55);
    assert.equal(c.charge,1);
    let start=null;
    while(c.finish===null && state.time<70){
      const last=state.time;
      sim.step(state,[sim.basicBot(state,0)]);
      if(start===null&&c.startTime!==null){
        start=c.startTime;
        assert.ok(start>last&&start<=state.time&&c.progress>=from);
      }
      if(c.finish!==null)assert.ok(c.finish>last&&c.finish<=state.time&&c.progress>=to);
    }
    assert.ok(start>0&&c.finish>start);
    assert.equal(c.invalid,false);
    assert.equal(c.startTime,start);
    assert.deepEqual(c.lapTimes,[]);
    assert.deepEqual(c.splits,[]);
    assert.equal(sim.createSector(j).cars[0].finish,null);
  });
}

test('reset across the entry gate invalidates this attempt without restarting its clock',()=>{
  assert.throws(()=>Sim.createSector(-1),RangeError);
  assert.throws(()=>Sim.createSector(3),RangeError);
  const state=Sim.createSector(1),c=state.cars[0];
  while(c.startTime===null&&state.time<10) Sim.step(state,[Sim.basicBot(state,0)]);
  const start=c.startTime;
  assert.ok(start>0);
  Sim.step(state,[{reset:true}]);
  assert.ok(c.progress<state.section.from);
  assert.equal(c.invalid,true);
  while(c.finish===null&&state.time<70) Sim.step(state,[Sim.basicBot(state,0)]);
  assert.ok(c.finish>start);
  assert.equal(c.startTime,start);
  assert.equal(c.invalid,true);
  const fresh=Sim.createSector(1).cars[0];
  assert.equal(fresh.invalid,false);
  assert.equal(fresh.startTime,null);
});
