'use strict';
// node tools/chase.js — compare identical drivers with staggered starts.
// A pass requires a full kart length of clear air. "Impacts" counts per-kart
// threshold crossings (including barriers), not distinct collisions.
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');

function run(id, level, delay, seat) {
  const sim = Sim.forTrack(id), race = sim.create('online');
  const rear = race.cars[seat], front = race.cars[1-seat];
  let drafted = false, passed = false, impacts = 0;
  const high = [false, false];
  while (race.time < 180 && race.cars.some(c => c.finish === null)) {
    const inputs = race.cars.map((_,i) =>
      i === seat && race.time < delay ? {} : sim.bot(race,i,level));
    sim.step(race,inputs,1/60);
    if (rear.slip > 0) drafted = true;
    if (race.time > 3 && front.finish === null && rear.finish === null &&
        rear.progress - front.progress > 2.6) passed = true;
    race.cars.forEach((car,i) => {
      if (!high[i] && car.impact > .4 && car.finish === null) impacts++;
      high[i] = car.impact > .4;
    });
  }
  assert.ok(rear.finish && front.finish, 'Both drivers must finish');
  return {track:id+1, drafted, passed, won:rear.finish < front.finish, impacts};
}

const rows = [];
for (const id of [0,1,2,3]) for (const level of [4,3])
  for (const delay of [.4,.8,1.2]) for (const seat of [0,1])
    rows.push(run(id,level,delay,seat));

console.table([1,2,3,4,'all'].map(track => {
  const cases = rows.filter(r => track === 'all' || r.track === track);
  const sum = key => cases.reduce((total,r) => total + Number(r[key]),0);
  return {track, races:cases.length, drafted:sum('drafted'), passed:sum('passed'),
    won:sum('won'), impacts:sum('impacts')};
}));
