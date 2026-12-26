'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {Script} = require('node:vm');
const Sim = require('../assets/sim.js');
const timing = new Script(fs.readFileSync(require.resolve('../assets/timing.js'), 'utf8'));

function openTab(records) {
  const env = {localStorage:{
    getItem:key => records.get(key) ?? null,
    setItem:(key,value) => records.set(key,String(value))
  }};
  timing.runInNewContext(env);
  return env.RaceTiming;
}

const winner = {finish:65, lapTimes:[23,21,21]}, rival = {finish:66};
const tracks = [0,1,2,3];

test('the old global flag and last selected track are not proof of an Extreme win', () => {
  const records = new Map([['apex.awakening','1'],['apex.level','4'],['apex.map','2']]);
  const tab = openTab(records);
  assert.deepEqual(tracks.filter(tab.awakened), []);
  assert.equal(tab.recordExtremeWin(Sim.forTrack(0),'solo',3,winner,rival).saved,true);
  assert.deepEqual(tracks.filter(openTab(records).awakened),[0]);
  assert.equal(records.get('apex.awakening'),'1');
});

test('different tracks won in separate tabs accumulate and each award appears only once', () => {
  const records = new Map(), a = openTab(records), b = openTab(records);
  for (const id of [2,0,3,1]) {
    const sim = Sim.forTrack(id);
    assert.ok(!a.awakened(id));
    assert.equal((id%2?a:b).recordExtremeWin(sim,'solo',3,winner,rival).saved,true);
    assert.ok(a.awakened(id) && b.awakened(id));
    assert.equal(a.recordExtremeWin(sim,'solo',3,winner,rival),null);
  }
  assert.deepEqual(tracks.filter(openTab(records).awakened),tracks);
});

test('only a full, outright solo win against Extreme qualifies', () => {
  const tab = openTab(new Map()), sim = Sim.forTrack(1);
  for (const mode of ['trial','online','demo','tour'])
    assert.equal(tab.recordExtremeWin(sim,mode,3,winner,rival),null);
  for (const level of [0,1,2,4])
    assert.equal(tab.recordExtremeWin(sim,'solo',level,winner,rival),null);
  for (const car of [{...winner,lapTimes:[23,21]}, {...winner,finish:null},
                     {...winner,finish:66}, {...winner,finish:67}])
    assert.equal(tab.recordExtremeWin(sim,'solo',3,car,rival),null);
  assert.deepEqual(tracks.filter(tab.awakened),[]);
  assert.ok(tab.recordExtremeWin(sim,'solo',3,winner,{finish:null}));
  assert.deepEqual(tracks.filter(tab.awakened),[1]);
});

test('blocked storage keeps the win for this tab and this circuit only', () => {
  const blocked = () => {throw new Error('storage blocked')};
  const records = {get:blocked,set:blocked}, tab = openTab(records);
  assert.equal(tab.recordExtremeWin(Sim.forTrack(3),'solo',3,winner,rival).saved,false);
  assert.deepEqual(tracks.filter(tab.awakened),[3]);
  assert.deepEqual(tracks.filter(openTab(records).awakened),[]);
});
