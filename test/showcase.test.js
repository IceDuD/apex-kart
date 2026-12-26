'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const sim = require('../assets/sim.js').forTrack(3);
const tape = require('../assets/tape.js');
const duel = require('../assets/duel.js');

test('the exhibition starts blue 1.2 s late and shows the pursuit in the closing clip', async () => {
  let yields = 0;
  const film = await duel.build(sim,tape,()=>{yields++});
  assert.ok(yields>0);
  const {duration,sample,state} = film;
  assert.equal(film.player,1);
  assert.ok(sample(1.2).cars[0].progress > -5);
  assert.equal(sample(1.2).cars[1].progress,-5);
  assert.ok(sample(1.4).cars[1].progress > -5);
  const start = sample(duration-12).cars;
  assert.ok(start[0].progress>start[1].progress);
  assert.ok(Array.from({length:120},(_,i)=>sample(duration-12+i/10).cars[1]).some(c=>c.slip>0));
  assert.ok(state.cars[1].finish<state.cars[0].finish);
  assert.ok(state.cars.every(c=>c.lapTimes.length===3 && c.finish<=duration));
  // The landing card is available before WebGL or the replay has been requested.
  const script=require('node:fs').readFileSync(require.resolve('../assets/duel.js'),'utf8');
  const measured=state.cars.map(c=>[...c.lapTimes,c.finish].map(t=>Math.round(t*1000)));
  const node=()=>({setAttribute(){},classList:{toggle(){}},querySelectorAll(){return []}});
  const rows=measured.map(()=>{const b={};return {...node(),querySelector:()=>b,b}});
  const choices=Array.from({length:4},node);
  const doc={querySelectorAll:s=>s==='.duelRow'?rows:choices,querySelector:node};
  const gap=node(),{runInNewContext}=require('node:vm');
  doc.querySelector=s=>s==='#duelGap'?gap:node();
  for(const language of ['zh','en']){
    const globals={window:{kartT:(z,e)=>language==='zh'?z:e},document:doc,RaceTiming:{time:t=>Math.round(t*1000)}};
    runInNewContext(script,globals);
    globals.window.KartDuel.mount();
    for(let i=0;i<4;i++){
      choices[i].onclick();
      assert.deepEqual(rows.map(r=>r.b.textContent),measured.map(t=>t[i]));
    }
    assert.equal(gap.textContent,language==='zh'?'蓝车快 0.315 秒':'Blue by 0.315 s');
  }
});

test('unavailable pages can interrupt generation before the viewer opens', async () => {
  const stop = new Error('Interrupted');
  await assert.rejects(duel.build(sim,tape,()=>{throw stop}),stop);
});
