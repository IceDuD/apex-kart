'use strict';
// Run with node tools/benchmark.js. Use the game's unmodified input and
// physics loops, including the countdown, grid offsets and lap timing gates.
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');

function race(sim, seat, hz, opponent) {
  const state = sim.create(), kart = state.cars[seat];
  const solo = opponent === 'solo', duel = opponent === 'extreme';
  if (solo) state.cars = [kart];
  const index = solo ? 0 : seat, inputs = state.cars.map(() => ({}));
  const cuts = new Set();
  let single = 0, superNitro = 0, impact = false, tow = false;
  while (kart.finish === null && state.time < 180) {
    const input = sim.bot(state, index, 4);
    if (input.boost) {
      if (kart.charge >= sim.boostCapacity) superNitro++;
      else single++;
    }
    inputs[index] = input;
    if (duel) inputs[1-index] = sim.bot(state, 1-index, 3);
    sim.step(state, inputs, 1/hz);
    if (kart.impact > 0) impact = true;
    if (kart.slip > 0) tow = true;
    if (sim.inBoostLane(kart.progress, kart.offset)) cuts.add(kart.lap);
  }
  const name = [sim.id, seat, hz, opponent].join('/');
  assert.ok(kart.finish > 0 && kart.splits.length === 9, name + ' incomplete');
  if (!duel) {
    assert.ok(!impact && !tow, name + ' impact or tow');
    const limit = (solo ? [58.5,85.5,102,98] : [59.5,85.5,102,98])[sim.id];
    assert.ok(kart.finish < limit, name + ' exceeded ' + limit + ' s');
    if (sim.shortcut) assert.equal(cuts.size, sim.laps, name + ' missed a strip');
  }
  return { track:sim.id+1, grid:seat+1, hz, opponent,
    total:kart.finish.toFixed(3), flying:Math.min(...kart.lapTimes.slice(1)).toFixed(3),
    single, superNitro, strips:cuts.size, impact, tow };
}

const rows = [];
for (let id = 0; id < 4; id++) {
  const sim = Sim.forTrack(id);
  for (const opponent of ['solo', 'parked', 'extreme']) {
    for (const hz of opponent === 'extreme' ? [60] : [60, 30, 120]) {
      for (const seat of [1,0]) rows.push(race(sim,seat,hz,opponent));
    }
  }
}
console.table(rows);
