'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
const tape = require('../assets/tape.js');
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

test('the two original flat courses retain their layout IDs and one racing surface', () => {
  for (const [id, lengthMm] of [960325, 1346389].entries()) {
    const sim = Sim.forTrack(id);
    assert.equal(Math.round(sim.length * 1000), lengthMm);
    for (let s = 0; s < sim.length; s += 5) {
      const p = sim.at(s);
      assert.equal(sim.height(p.x, p.z), 0);
      assert.equal(sim.shortcutAt(s), null);
      assert.equal(sim.laneOffset(s, -5), -5);
    }
  }
});

// Follow the marked line with normal inputs, including the shorter inside arc.
function line(sim, s) {
  return sim.at(s, sim.shortcutAt(s)?.center || 0);
}
function drive(sim, car) {
  const v = Math.hypot(car.vx, car.vz), look = 4 + .34 * v;
  const a = line(sim, car.progress - .5), b = line(sim, car.progress + .5);
  const point = line(sim, car.progress + look / Math.hypot(b.x - a.x, b.z - a.z));
  const error = wrap(Math.atan2(point.x - car.x, point.z - car.z) - car.angle);
  const turn = 1.47 * Math.tanh(v / 8) / (1 + .0105 * v);
  return {gas:v < 24, brake:v > 26, steer:Math.max(-1, Math.min(1, -2 * error * v / (look * turn || 1)))};
}

for (const id of [2, 3]) {
  const sim = Sim.forTrack(id), {start, end, split, merge, side} = sim.shortcut;
  test('circuit ' + (id+1) + ' has smooth grades and open but technical bends', () => {
    let tightest = Infinity, peak = 0;
    for (let s = 0; s < sim.length; s++) {
      const a = sim.at(s-1), b = sim.at(s+1);
      const radius = 2 / Math.abs(wrap(b.angle - a.angle));
      tightest = Math.min(tightest, radius);
      if (id === 2 && s >= 120 && s <= 270) assert.ok(radius > 41);
      if (id === 2 && s >= 350 && s <= 480) assert.ok(radius > 35);
      const y = sim.height(a.x, a.z);
      assert.ok(Math.abs(sim.height(b.x, b.z) - y) / 2 < .135);
      peak = Math.max(peak, y);
    }
    assert.ok(tightest > 28 && tightest < 35);
    assert.ok(peak > 9 && peak < 14);
  });

  test('circuit ' + (id+1) + ' shortcut saves distance and records a valid three-sector ghost', () => {
    let length = 0, last = line(sim, start);
    for (let s = start + .25; s <= end; s += .25) {
      const p = line(sim, s);
      length += Math.hypot(p.x - last.x, p.z - last.z);
      last = p;
    }
    assert.ok(end - start - length > 25);
    const state = sim.create('trial'), c = state.cars[0], trial = new tape.Trial(sim);
    let inside = 0;
    while (c.lap === 1 && state.time < 100) {
      sim.step(state, [drive(sim, c)]);
      trial.record(state);
      assert.equal(c.impact, 0);
      const fork = sim.shortcutAt(c.progress);
      if (fork?.island) {
        assert.ok(side * c.offset > 7 + fork.island && side * c.offset < fork.outer);
        inside++;
      }
    }
    assert.ok(inside > 90);
    assert.equal(c.splits.length, 3);
    assert.ok(Math.abs(c.splits.reduce((a,b) => a+b) - c.lapTimes[0]) < 1e-6);
    const file = tape.exportGhost(sim);
    assert.equal(tape.readGhost(sim, file).duration, c.lapTimes[0]);
    const old = JSON.parse(file);
    old.lengthMm = [1537640, 1440430][id-2];
    assert.throws(() => tape.readGhost(sim, JSON.stringify(old)), /track/);
  });

  test('circuit ' + (id+1) + ' median blocks both directions and the outside rail contains the kart', () => {
    const s = (split + merge) / 2, fork = sim.shortcutAt(s);
    for (const [offset, velocity] of [[5.8,20], [10.4,-20], [15.4,20]]) {
      const state = sim.create('trial'), c = state.cars[0], p = sim.at(s, side * offset);
      state.time = 5;
      Object.assign(c, p, {progress:s, offset:side * offset,
        vx:-side * velocity * Math.cos(p.angle), vz:side * velocity * Math.sin(p.angle)});
      let hit = false;
      for (let tick = 0; tick < 10; tick++) {
        sim.step(state, [{}]);
        hit ||= c.impact > 0;
        const u = side * c.offset;
        assert.ok(offset < 7 ? u < 7 : u > 7 + fork.island && u < fork.outer);
      }
      assert.ok(hit);
    }
  });

  test('circuit ' + (id+1) + ' fastest rival takes the shortcut on lap two only', () => {
    const state = sim.create(), c = state.cars[1], laps = new Set();
    while (!c.finish && state.time < 160) {
      sim.step(state, [{}, sim.bot(state, 1, 3)]);
      assert.equal(c.impact, 0);
      if (sim.shortcutAt(c.progress)?.island && c.offset * side > 7) laps.add(c.lap);
    }
    assert.ok(c.finish);
    assert.equal(c.splits.length, 9);
    assert.deepEqual([...laps], [2]);
  });
}
