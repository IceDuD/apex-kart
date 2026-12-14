'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
require('../assets/timing.js');
const dt = 1 / 60;

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
}

function trial() {
  const state = Sim.create('trial');
  state.time = 0;
  return state;
}

test('one press spends one tank, holding does not repeat, re-press extends boost', () => {
  const state = trial(), c = state.cars[0];
  assert.equal(Sim.boostCapacity, 2);
  c.charge = 2;
  for (let n = 0; n < 12; n++) Sim.step(state, [{ boost: true }]);
  assert.equal(c.charge, 1);
  close(c.boost, Sim.boostDuration - 12 * dt);
  Sim.step(state, [{}]);
  Sim.step(state, [{ boost: true }]);
  assert.equal(c.charge, 0);
  close(c.boost, 2 * Sim.boostDuration - 14 * dt);
  Sim.step(state, [{ brake: true }]);
  assert.equal(c.boost, 0);
});

test('two quick taps in a single input frame respect available whole tanks', () => {
  for (const charge of [0.75, 1.25, 2]) {
    const state = trial(), c = state.cars[0];
    c.charge = charge;
    Sim.step(state, [{ boostPresses: 2 }]);
    close(c.charge, charge % 1);
    close(c.boost, Math.max(0, Math.floor(charge) * Sim.boostDuration - dt));
  }
});

test('a drift keeps charging through the tank boundary while boosting', () => {
  const state = trial(), c = state.cars[0];
  Object.assign(c, { vz: 29, charge: 1.99 });
  const slide = { gas: true, steer: 0.7, drift: true, boost: true };
  for (let i = 0; i < 22; i++) Sim.step(state, [slide]);
  assert.ok(c.boost > 0 && c.charge > 1 && c.charge < 2);
  c.charge = 1.999;
  Sim.step(state, [slide]);
  assert.equal(c.charge, 2);
});

test('rear impact transfers speed and separates the two karts', () => {
  const state = Sim.create(), [rear, front] = state.cars;
  state.time = 0;
  Object.assign(rear, { x: 0, offset: 0, vz: 24 });
  Object.assign(front, { x: 0, offset: 0, z: -2.32, progress: -2.32 });
  Sim.step(state, [{}, {}]);
  assert.ok(rear.impact > 0 && front.impact > 0);
  assert.ok(front.vz > rear.vz && rear.vz > 0);
  assert.ok(front.vz ** 2 + rear.vz ** 2 < 24 ** 2);
  assert.ok(front.z - rear.z >= 2.6);
});

test('a side impact prevents escape through the rail and cancels boost', () => {
  const state = trial(), c = state.cars[0];
  Object.assign(c, { x: 6.1, offset: -6.1, vx: 25, vz: 18, boost: 1 });
  Sim.step(state, [{}]);
  assert.ok(c.impact > 0 && c.vx < 0);
  assert.ok(Math.abs(c.offset) < Sim.width / 2);
  assert.equal(c.boost, 0);
});

test('trial timing starts at the stripe, ignores recrossings and flags resets', () => {
  const state = trial(), c = state.cars[0];
  assert.equal(c.startTime, null);
  Object.assign(c, { z: -0.08, progress: -0.08, vz: 18 });
  Sim.step(state, [{}]);
  const start = c.startTime;
  assert.ok(start > 0 && start < dt);
  for (const vz of [-8, -8, 18]) {
    c.vz = vz;
    Sim.step(state, [{}]);
  }
  assert.equal(c.startTime, start);
  assert.deepEqual(c.splits, []);
  for (let i = 0; i < 3; i++) Sim.step(state, [{ reset: true }]);
  assert.deepEqual(c.invalidLaps, [1]);
});

test('a PvE reset still excludes the lap from best times', () => {
  const state = Sim.create('pve');
  state.time = 1;
  Sim.step(state, [{ reset: true }, {}]);
  assert.equal(state.cars[0].invalid, true);
  assert.deepEqual(state.cars[0].invalidLaps, [1]);
  assert.deepEqual(state.cars[1].invalidLaps, []);
});

for (const [id, name] of ['Coast', 'Canyon', 'Alpine', 'City'].entries()) {
  test(`${name}: both PvP drivers keep timing, gates and valid results after recovery`, () => {
    const sim = Sim.forTrack(id), state = sim.create('online');
    // Recover after launch, before S1 on lap two, after S2 on lap three and just before finish.
    const resets = [0.1, sim.length + sim.cuts[0] - 1.2, 2 * sim.length + sim.cuts[1] + 0.5, 3 * sim.length - 1.2];
    const next = [0, 0];
    while (state.time < 240 && state.cars.some(c => c.finish === null)) {
      const before = state.time;
      const inputs = state.cars.map((c, i) =>
        next[i] < resets.length && c.progress >= resets[next[i]] ? { reset: true } : sim.bot(state, i, 2));
      const recovering = state.cars.map((c, i) => inputs[i].reset ? structuredClone(c) : null);
      sim.step(state, inputs);
      recovering.forEach((prev, i) => {
        if (!prev) return;
        next[i]++;
        const c = state.cars[i];
        close(state.time, before + dt);
        close(c.progress, prev.progress);
        close(Math.hypot(c.vx, c.vz), 0);
        assert.equal(c.startTime, 0);
        assert.equal(c.finish, null);
        assert.equal(c.lap, prev.lap);
        assert.deepEqual(c.splits, prev.splits);
        assert.deepEqual(c.lapTimes, prev.lapTimes);
        assert.equal(c.invalid, false);
      });
    }
    state.cars.forEach((c, i) => {
      assert.equal(next[i], resets.length);
      assert.deepEqual(c.invalidLaps, []);
      assert.equal(c.lapTimes.length, 3);
      assert.equal(c.splits.length, 9);
      assert.ok(c.splits.every(time => time > 0));
      assert.ok(Number.isFinite(c.finish));
      close(c.splits.reduce((sum, t) => sum + t, 0), c.finish);
      close(c.lapTimes.reduce((sum, t) => sum + t, 0), c.finish);
      const clock = new globalThis.RaceTiming.Clock(id, false, i);
      clock.update(state);
      close(clock.pb, Math.min(...c.lapTimes));
      assert.ok(clock.rows.flat().every(e => e.tone !== 'invalid'));
    });
  });

  test(`${name}: closed loop, ordered sectors, four progressively faster rivals`, () => {
    const sim = Sim.forTrack(id);
    assert.equal(sim.id, id);
    const a = sim.at(0), b = sim.at(sim.length);
    close(a.x, b.x);
    close(a.z, b.z);
    assert.ok(0 < sim.cuts[0] && sim.cuts[0] < sim.cuts[1] && sim.cuts[1] < sim.length);
    let previous = Infinity;
    for (let level = 0; level < 4; level++) {
      const state = sim.create(), c = state.cars[1];
      while (c.finish === null && state.time < 300) {
        const input = sim.bot(state, 1, level);
        if (input.boost) assert.ok(c.charge >= 1 && c.boost === 0);
        sim.step(state, [{}, input], dt);
        assert.equal(c.impact, 0, `unexpected contact at ${c.progress} m, level ${level}`);
      }
      assert.ok(Number.isFinite(c.finish) && c.finish < previous, `level ${level}: ${c.finish} s`);
      assert.equal(c.lapTimes.length, 3);
      assert.equal(c.splits.length, 9);
      assert.ok(c.splits.every(t => t > 0));
      assert.deepEqual(c.invalidLaps, []);
      close(c.splits.reduce((sum, t) => sum + t, 0), c.finish);
      close(c.lapTimes.reduce((sum, t) => sum + t, 0), c.finish);
      previous = c.finish;
    }
  });
}
