'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const Sim=require('../assets/sim.js');
const Drivers=require('../assets/drivers.js');
const League=require('../assets/driver-league.js');
require('../assets/driver-grid.js');
const table=globalThis.DriverGrid;

test('distributed sample, documentation and preset are the identical named driver',()=>{
  const json=fs.readFileSync(require.resolve('../docs/tyro-AI.kartai.json'),'utf8');
  const doc=fs.readFileSync(require.resolve('../docs/APEX-KART-Driver-v0.2.md'),'utf8');
  const sample=Drivers.parse(json,'tyro-AI.kartai.json');
  assert.deepEqual(sample,table.sample);
  assert.deepEqual(sample,JSON.parse(doc.split('```json')[1].split('```')[0]));
  assert.equal(table.rules,Sim.rules);
  for(let i=0;i<4;i++){
    const sim=Sim.forTrack(i),rows=table.results[sim.recordId];
    assert.ok(Drivers.supports(sample,sim));
    assert.equal(rows.length,6);
    assert.ok(rows.every(s=>s.bestMs>0&&s.bestMs<s.totalMs&&s.wins<=s.points&&s.points<=League.heats));
    assert.ok(rows.every((s,index)=>s.games===(index<5?8:10)&&s.wins<=s.games));
  }
});

test('qualifying has one solo run and two heats per preset, partial standings stay private',()=>{
  const run=League.qualify(Sim,table.sample);
  const first=run.next().value.advance(14400);
  assert.deepEqual(first.results[0],{totalMs:84873,bestMs:27219});
  let step=run.next(first);
  for (const [i,winner] of [0,1,0,1,-1,-1,-2,-2,1,0].entries()){
    assert.ok(!step.done);
    const start=step.value.advance(14400);
    assert.equal(start.results.length,2);
    assert.ok(start.results[i%2].totalMs>81000&&start.results[i%2].totalMs<90000);
    assert.equal(start.replay,null);
    step=run.next({winner});
  }
  assert.ok(step.done);
  assert.deepEqual(step.value,{totalMs:84873,bestMs:27219,wins:4,games:10,points:5});
});

test('both mirror heats still award points but never enter the win rate',()=>{
  for(let level=0;level<5;level++){
    for(const mirrorWinner of [0,1,-1,-2]){
      const run=League.qualify(Sim,level);
      run.next();
      let step=run.next({results:[{totalMs:80000,bestMs:24000}]});
      for(let i=0;i<League.heats;i++){
        assert.ok(!step.done);
        // Win every other heat. On a mirror the same seat wins twice,
        // both tie, or neither finishes.
        const winner=Math.floor(i/2)===level?mirrorWinner:i%2;
        step=run.next({winner});
      }
      assert.ok(step.done);
      assert.equal(step.value.games,8);
      assert.equal(step.value.wins,8);
      assert.equal(step.value.points,mirrorWinner===-2?8:9);
    }
  }
});

test('an official mirror exhibition has separate cars and leaves the qualifying table untouched',()=>{
  const before=structuredClone(table.results);
  const race=require('../assets/driver-race.js').create(Sim,[4,4]);
  const {results,state,replay}=race.advance(14400);
  assert.notEqual(state.cars[0],state.cars[1]);
  assert.ok(results.every(s=>s.totalMs>0));
  assert.equal(replay.sample(1).cars.length,2);
  assert.deepEqual(table.results,before);
});

test('ties share a rank and pending drivers have no rank',()=>{
  const entries=[null,0,4,8,4,3.5].map(n=>({score:n===null?null:{points:n}}));
  assert.deepEqual(League.standings(entries).map(e=>e.rank),[1,2,2,4,5,null]);
  assert.equal(entries[0].score,null);
});
