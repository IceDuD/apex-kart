'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
const Tape = require('../assets/tape.js');
const Portable = require('../assets/portable.js');
const ms = seconds => Math.round(seconds * 1000);

function timeTrial() {
  const state = Sim.create('trial'), tape = new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length && state.time < 100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  const ghost = tape.lastGhost();
  return {name:'雪峰_车手',track:0,mode:'trial',source:'trial',
    timeMs:ms(state.cars[0].lapTimes[0]),ghost};
}
function duel() {
  const state = Sim.create('online'), tape = new Tape.Replay();
  tape.record(state);
  while (state.cars.some(c=>c.finish === null) && state.time < 150) {
    Sim.step(state,[Sim.bot(state,0,2),Sim.bot(state,1,4)]);
    tape.record(state);
  }
  tape.finish(state);
  const blue = state.cars[1];
  assert.ok(blue.finish < state.cars[0].finish);
  const ghost = Tape.raceFilm(Sim,tape,1,state);
  return {name:'IceDuD',track:0,mode:'race',source:'online',
    timeMs:ms(blue.finish),lapsMs:blue.lapTimes.map(ms),ghost};
}
const trial = timeTrial(), race = duel();
const withoutReplay = ({ghost,...score}) => score;

test('a named trial file still opens in the original ghost reader', () => {
  const text = Portable.ghostFile(trial);
  assert.ok(/^[\x00-\x7f]+$/.test(text));
  assert.equal(JSON.parse(text).nickname,trial.name);
  assert.equal(ms(Tape.readGhost(Sim,text).duration),trial.timeMs);
  assert.match(Portable.fileName(trial),/雪峰_车手.*\.ghost\.json$/);
  assert.deepEqual(Portable.read(text,'Ignored'),[trial]);
  assert.deepEqual(Portable.read(JSON.stringify(JSON.parse(text))),[trial]);
  assert.throws(()=>Portable.read(trial.ghost),/name/);
  assert.deepEqual(Portable.read('\ufeff'+trial.ghost,trial.name),[trial]);
  assert.throws(()=>Portable.read(JSON.stringify({...JSON.parse(text),nickname:'../'}),'Valid'),/name/);
  assert.throws(()=>Portable.ghostFile(withoutReplay(trial)),/ghost/);
});

test('a two-kart file credits the right seat at its own finish, not the later film end', () => {
  for (const source of ['online','solo']) {
    const entry = {...race,source,name:'疾风𠀀'};
    const text = Portable.ghostFile(entry);
    const film = Tape.readRaceFilm(Sim,text);
    assert.equal(film.player,1);
    assert.equal(film.state.cars.length,2);
    assert.ok(ms(film.duration)>entry.timeMs);
    assert.deepEqual(Portable.read(text),[entry]);
    assert.match(Portable.fileName(entry),/疾风𠀀.*\.race\.json$/);
  }
  assert.throws(()=>Portable.read(race.ghost),/name/);
  assert.deepEqual(Portable.read(race.ghost,race.name),[{...race,source:'solo'}]);
  assert.throws(()=>Portable.read(JSON.stringify({...JSON.parse(race.ghost),source:'trial'}),race.name));
});

test('a whole board round trips all circuits and categories with public fields only', () => {
  const rows = [];
  for (let track=0; track<4; track++) {
    for (const entry of [trial,race]) rows.push(track===0?entry:{...withoutReplay(entry),track,timeMs:entry.mode==='trial'?50000:entry.timeMs});
  }
  const raw = rows.map(r=>({...r,account:{token:'private'},key:'private',id:'private',rank:20,
    ghost:r.ghost && JSON.stringify({...JSON.parse(r.ghost),token:'private',room:'private'})}));
  const file = Portable.encode(raw);
  assert.ok(!file.includes('private') && !file.includes('"rank"'));
  assert.deepEqual(Portable.read(file),rows);
  assert.equal(Portable.encode(Portable.read(file)),file);
  const empty = Portable.encode([]);
  assert.deepEqual(Portable.read(empty),[]);
  assert.throws(()=>Portable.read(JSON.stringify({...JSON.parse(empty),rules:'wrong'})),/rules/);
  assert.throws(()=>Portable.read(JSON.stringify({...JSON.parse(empty),records:[trial,{}]})));
});

test('normalization and merging retain one fastest time and add only matching replays', () => {
  const noFilm = withoutReplay(race);
  const input = [
    {...race,name:' ＩＣＥＤＵＤ ',source:'solo'},
    {...race,name:'icedud',lapsMs:[...race.lapsMs].reverse(),ghost:null},
    {...race,name:'icedud'},
    {...race,name:'icedud'},
    {...trial,name:'ICEDUD'}
  ];
  const before = [noFilm];
  const result = Portable.merge(before,Portable.read(Portable.encode(input)));
  assert.deepEqual(result,{rows:[race,{...trial,name:'IceDuD'}],added:1,attached:1,improved:0,skipped:3});
  assert.equal(before[0].ghost,undefined);
  const faster = {...noFilm,lapsMs:[...noFilm.lapsMs],timeMs:noFilm.timeMs-50};
  faster.lapsMs[0]-=50;
  assert.deepEqual(Portable.merge([race],[faster,race]),
    {rows:[faster],added:0,improved:1,skipped:1,attached:0});
  const other = {...faster,track:1};
  assert.deepEqual(Portable.merge([faster],[other]).rows,[faster,other]);
  assert.equal(Portable.fold(' ＡＢＣＤ '),'abcd');
  for (const n of ['X','x'.repeat(17),'../abc','<b>','a b','a\u200db',null]) {
    assert.throws(()=>Portable.name(n),/name/);
    assert.throws(()=>Portable.fileName({...trial,name:n}),/name/);
  }
});

test('reject invalid envelopes, impossible or mismatched times, and oversized data', () => {
  const wrongLaps = race.lapsMs.slice();
  wrongLaps[0]++;wrongLaps[1]--;
  for (const entry of [
    {...trial,ghost:'{}'}, {...trial,timeMs:trial.timeMs+1}, {...trial,source:'solo'},
    {...race,track:1}, {...race,lapsMs:wrongLaps}, {...race,ghost:trial.ghost},
    {...trial,ghost:race.ghost}, {...race,mode:'trial'}, {...race,source:'other'},
    {...race,lapsMs:[race.timeMs]}, {...race,timeMs:race.timeMs+10},
    {...withoutReplay(trial),timeMs:1000}, {...withoutReplay(trial),timeMs:90000000},
    {...trial,track:4}, {...trial,track:'0'}
  ]) assert.throws(()=>Portable.row(entry));
  for (const text of ['','null','[]','{}','not JSON',JSON.stringify({...JSON.parse(trial.ghost),version:2}),
    JSON.stringify({...JSON.parse(trial.ghost),format:'apex-kart-race-lap'})]) {
    assert.throws(()=>Portable.read(text,'Driver'));
  }
  assert.throws(()=>Portable.row({...trial,ghost:'x'.repeat(Tape.ghostFileLimit+1)}),/limit/);
  assert.throws(()=>Portable.encode(Array(Portable.rowLimit+1)),/limit/);
  const max = Array.from({length:Portable.rowLimit},(_,i)=>({...withoutReplay(trial),name:'Driver'+i}));
  assert.equal(Portable.read(Portable.encode(max)).length,Portable.rowLimit);
  assert.throws(()=>Portable.merge(max,[trial]),/limit/);
});
