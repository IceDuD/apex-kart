'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {createContext, runInContext} = require('node:vm');
const sim = require('../assets/sim.js').forTrack(3);
const tape = require('../assets/tape.js');

function landing(language = 'zh', community = false) {
  const node = () => ({
    attributes:{}, classList:{toggle(){}},
    setAttribute(k,v){this.attributes[k]=v},
    getAttribute(k){return this.attributes[k]},
    removeAttribute(k){delete this.attributes[k]},
    focus(){this.focused=true}
  });
  const rows = [0,1].map(() => {const b={}; return {...node(),querySelector:()=>b,b}});
  const choices = Array.from({length:4},node);
  const controls = ['duelFinal','duelFull'].map(id => ({...node(),id}));
  const film = {...node(),querySelectorAll:()=>controls}, gap = node(), status = node();
  const selectors = {'.duelFilm':film,'#duelStatus':status,'#duelGap':gap,'#race':{hidden:true}};
  if(community){selectors['#firstWinPlay']={...node(),id:'firstWinPlay'};selectors['#firstWinStatus']=node()}
  const document = {
    querySelectorAll:s=>s==='.duelRow'?rows:choices,
    querySelector:s=>selectors[s]??null
  };
  const noRace = () => assert.fail('A landing page must not run bots or advance the simulation');
  const course = {...sim,bot:noRace,step:noRace};
  const plays = [];
  let decodes = 0;
  const globals = createContext({
    document, setTimeout, kartT:(z,e)=>language==='zh'?z:e,
    RaceTiming:{time:t=>Math.round(t*1000)},
    Sim:{forTrack(id){if(community&&id===0)return {...sim.forTrack(0),bot:noRace,step:noRace};assert.equal(id,3);return course}},
    KartTape:{readRaceFilm(...args){decodes++;return tape.readRaceFilm(...args)}}
  });
  globals.window = globals;
  for (const name of ['exhibition',...(community?['first-win']:[]),'duel']) {
    runInContext(readFileSync(require.resolve('../assets/'+name+'.js'),'utf8'),globals);
  }
  globals.KartDuel.mount((...args)=>plays.push(args));
  return {document, choices, rows, gap, status, controls, film, plays, decodes:()=>decodes};
}

test('the recorded duel starts blue 1.2 s late, earns a slipstream and passes red in the final clip', async () => {
  const {controls,plays,decodes} = landing();
  await controls[0].onclick();
  assert.equal(plays.length,1);
  const [,film,row,restore,startAt] = plays[0];
  const {duration,sample,state} = film;
  assert.equal(film.player,1);
  assert.equal(row,null);
  assert.equal(startAt,duration-12);
  const start = sample(startAt).cars;
  assert.ok(start[0].progress>start[1].progress);
  assert.ok(Array.from({length:120},(_,i)=>sample(startAt+i/10).cars)
    .some(([red,blue])=>blue.slip>0 && blue.progress<red.progress));
  const [red,blue] = state.cars;
  assert.ok(blue.finish<red.finish);
  assert.ok(state.cars.every(c=>c.lapTimes.length===3 && c.finish<=duration));
  const crossing = sample((blue.finish+red.finish)/2).cars;
  assert.equal(crossing[0].finish,null);
  assert.equal(crossing[1].finish,blue.finish);
  const end = sample(duration).cars;
  assert.ok(end[1].progress>end[0].progress);
  restore();
  assert.ok(controls[0].focused);
  await controls[1].onclick();
  assert.equal(plays.length,2);
  assert.equal(plays[1][1],film);
  assert.equal(plays[1][4],0);
  assert.equal(decodes(),1);
  assert.ok(sample(1.2).cars[0].progress > -5);
  assert.equal(sample(1.2).cars[1].progress,-5);
  assert.ok(sample(1.4).cars[1].progress > -5);
  assert.deepEqual(sample(startAt).cars,start);
  assert.deepEqual(sample(duration).cars,end);
});

test('before playback the bilingual comparison matches the same film without decoding frames', async () => {
  for (const language of ['zh','en']) {
    const {choices,rows,gap,controls,plays,decodes} = landing(language);
    const card = choices.map(button=>{
      button.onclick();
      return rows.map(r=>r.b.textContent);
    });
    assert.equal(decodes(),0);
    assert.equal(gap.textContent,language==='zh'?'蓝车快 0.315 秒':'Blue by 0.315 s');
    await controls[1].onclick();
    const measured = plays[0][1].state.cars.map(c=>[...c.lapTimes,c.finish].map(t=>Math.round(t*1000)));
    for(let i=0;i<4;i++) assert.deepEqual(card[i],measured.map(t=>t[i]));
  }
});

test('switching away cancels preparation and releases both playback buttons', async () => {
  const {document,controls,plays,film,status,decodes} = landing();
  const pending = controls[0].onclick();
  assert.ok(controls.every(b=>b.disabled));
  document.hidden = true;
  await pending;
  assert.equal(plays.length,0);
  assert.equal(decodes(),0);
  assert.equal(status.textContent,'');
  assert.ok(controls.every(b=>!b.disabled));
  assert.ok(!film.getAttribute('aria-busy'));
  document.hidden = false;
  await controls[1].onclick();
  assert.equal(plays.length,1);
});

test('0811 community win shows real splits and plays separately from the Neon City exhibition',async()=>{
  const {document,choices,rows,gap,plays,decodes,controls}=landing('en',true);
  const first=document.querySelector('#firstWinPlay');
  assert.equal(decodes(),0);
  assert.deepEqual(rows.map(r=>r.b.textContent),[65945,66326]);
  assert.equal(gap.textContent,'Red by 0.382 s');
  await first.onclick();
  const [circuit,film,row,restore,startAt]=plays[0];
  assert.equal(circuit.id,0);
  assert.equal(startAt,0);
  assert.equal(film.player,0);
  assert.equal(row.fromPage,true);
  assert.deepEqual([...row.driverNames],['0811','Awakening']);
  const times=film.state.cars.map(c=>[...c.lapTimes,c.finish].map(t=>Math.round(t*1000)));
  assert.equal(times[0][2],19746);
  for(const [i,btn] of choices.entries()){
    btn.onclick();
    assert.deepEqual(rows.map(r=>r.b.textContent),times.map(car=>car[i]));
  }
  restore();assert.ok(first.focused);
  await controls[0].onclick();
  assert.equal(plays[1][0].id,3);
  assert.notEqual(plays[1][1],film);
  await first.onclick();
  assert.equal(plays[2][1],film);
  assert.equal(decodes(),2);
});
