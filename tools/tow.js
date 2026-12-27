'use strict';
// node tools/tow.js — same-skill drivers on both grids, all four circuits.
// For the control group only the decision maker is blind to an active tow.
// The simulation awards and applies the full boost in both groups.
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
const hz = 60;

function race(sim, level, delay, rear, blind) {
  const state = sim.create('pve'), cars = state.cars;
  const stats = {races:1, tows:0, braked:0, passed:0, won:0, impacts:0};
  const monitor = cars.map(() => ({active:false, hit:false, start:-Infinity}));
  for (let frame = 0; cars.some(c => c.finish === null); frame++) {
    assert.ok(state.time < 300, 'Both karts must finish');
    const inputs = cars.map((c, i) => {
      if (c.finish !== null || (i === rear && state.time < delay)) return {};
      const view = blind && c.slip > 0
        ? {...state, cars:cars.map(k => k === c ? {...k, slip:0} : k)}
        : state;
      const input = sim.bot(view,i,level), m = monitor[i], other = cars[1-i];
      if (!m.active && c.slip > 0) {
        m.start = frame;
        m.braked = false;
        stats.tows++;
      }
      if (input.brake && !m.braked && frame-m.start <= .2*hz) {
        m.braked = true;
        stats.braked++;
      }
      // Either car can take the lead. Count each race only once.
      if (frame-m.start <= 2*hz && other.finish === null && c.progress > other.progress+1)
        stats.passed = 1;
      // Count per-kart threshold crossings, not distinct collisions.
      if (!m.hit && c.impact > .4) stats.impacts++;
      m.active = c.slip > 0;
      m.hit = c.impact > .4;
      return input;
    });
    sim.step(state, inputs, 1/hz);
  }
  stats.won = Number(cars[rear].finish < cars[1-rear].finish);
  return stats;
}

const rows = [];
for (const blind of [true, false]) for (const level of [0, 1]) {
  const totals = {strategy:blind ? 'blind' : 'live', level};
  for (const id of [0, 1, 2, 3]) for (const delay of [.04,.21,.47,.59,.86,1.03,1.4,1.55])
    for (const rear of [0, 1]) {
      const sample = race(Sim.forTrack(id), level, delay, rear, blind);
      for (const key in sample) totals[key] = (totals[key] || 0) + sample[key];
    }
  rows.push(totals);
}
console.table(rows);
