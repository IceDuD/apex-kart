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

test('a single tank preserves partial charge, holding does not repeat, re-press extends boost', () => {
  const state = trial(), c = state.cars[0];
  assert.equal(Sim.boostCapacity, 2);
  c.charge = 1.5;
  Sim.step(state, [{ boost: true }]);
  close(c.charge, .5);
  c.charge = 1; // The player charged another half tank while holding the button.
  for (let n = 0; n < 12; n++) Sim.step(state, [{ boost: true }]);
  assert.equal(c.charge, 1);
  close(c.boost, Sim.boostDuration - 13 * dt);
  assert.equal(c.gold, 0);
  Sim.step(state, [{}]);
  Sim.step(state, [{ boost: true }]);
  assert.equal(c.charge, 0);
  close(c.boost, 2 * Sim.boostDuration - 15 * dt);
  Sim.step(state, [{ brake: true }]);
  assert.equal(c.boost, 0);
});

test('two quick taps in a single input frame respect available whole tanks', () => {
  for (const charge of [0.75, 1.25, 2]) {
    const state = trial(), c = state.cars[0];
    c.charge = charge;
    Sim.step(state, [{ boostPresses: 2 }]);
    close(c.charge, charge % 1);
    const duration = charge === 2 ? Sim.goldDuration : Math.floor(charge) * Sim.boostDuration;
    close(c.boost, Math.max(0, duration - dt));
    close(c.gold, charge === 2 ? duration - dt : 0);
  }
});

test('gold spends both tanks for higher acceleration and speed, without a sudden cut on expiry', () => {
  const normal = trial(), gold = trial(), a = normal.cars[0], b = gold.cars[0];
  assert.ok(Sim.goldDuration > Sim.boostDuration && Sim.goldDuration < 2 * Sim.boostDuration);
  a.charge = 1;
  b.charge = 2;
  a.vz = b.vz = 49;
  for (let n = 0; n < 60; n++) {
    for (const s of [normal, gold]) Sim.step(s, [{boost:true, gas:true}]);
    assert.ok(b.vz > a.vz);
  }
  close(a.vz, 50);
  close(b.vz, 53);
  assert.equal(b.charge, 0);
  close(b.gold, Sim.goldDuration - 1);
  close(b.boost, b.gold);
  b.gold = b.boost = dt;
  const before = b.vz;
  Sim.step(gold, [{gas:true}]);
  assert.equal(b.gold, 0);
  assert.equal(b.boost, 0);
  assert.ok(b.vz > before - 1);
});

test('shorter Super Nitro keeps both B launch forces and carries overspeed after a tow', () => {
  for (const [tanks, motor, duration] of [[1,27.5,1.85],[2,33,2.8]]) {
    const state = trial(), c = state.cars[0];
    c.charge = tanks;
    Sim.step(state, [{gas:true, boost:true}], 1/120);
    close(c.vz, motor/120);
    close(c.boost, duration-1/120);
    c.vz = 54;
    Sim.step(state, [{gas:true}], 1/120);
    assert.ok(c.vz > 53.9 && c.vz <= 54);
  }
});

test('Super Nitro expires after 2.8 seconds, leaving only the 1.85 s normal extension', () => {
  for (const hz of [30,60,120]) {
    const state = trial(), c = state.cars[0];
    c.charge = 2;
    for (let frame = 0; frame < Math.round(2.8*hz); frame++) {
      if (frame === 2) c.charge = 1;
      if (frame > 0) assert.ok(c.gold > 0);
      Sim.step(state, [{boost:frame === 0 || frame === 2, gas:true}], 1/hz);
    }
    assert.equal(c.gold, 0);
    close(c.boost, 1.85);
    close(c.charge, 0);
  }
});

test('gold permits drift recharge and normal extensions without upgrading the tail', () => {
  const state = trial(), c = state.cars[0];
  Object.assign(c, {vz:29, charge:2});
  Sim.step(state, [{boost:true}]);
  for (let i = 0; i < 20; i++) Sim.step(state, [{gas:true, drift:true, steer:1}]);
  assert.ok(c.charge > 0 && c.charge < 1 && c.gold > 0);
  c.charge = 1;
  Sim.step(state, [{boost:true}]);
  close(c.boost - c.gold, Sim.boostDuration);
  c.gold = dt;
  c.boost = dt + Sim.boostDuration;
  Sim.step(state, [{}]);
  assert.equal(c.gold, 0);
  close(c.boost, Sim.boostDuration);
  c.charge = 2;
  Sim.step(state, [{boost:true}]);
  close(c.gold, Sim.goldDuration - dt);
  close(c.boost - c.gold, Sim.boostDuration);
  Sim.step(state, [{brake:true}]);
  assert.equal(c.boost, 0);
  assert.equal(c.gold, 0);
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

test('a fast drift carries briefly on lift, yields to countersteering and fades without free charge', () => {
  const state = trial(), c = state.cars[0];
  c.vz = 30;
  for (let i = 0; i < 18; i++) Sim.step(state, [{gas:true, drift:true, steer:1}]);
  const charge = c.charge, catching = structuredClone(state), braking = structuredClone(state);
  for (let i = 0; i < 6; i++) {
    Sim.step(state, [{gas:true}]);
    Sim.step(catching, [{gas:true, steer:-1}]);
    Sim.step(braking, [{brake:true}]);
  }
  assert.ok(c.drift > .35 && c.drift < .6 && Math.abs(c.angle) > .18);
  assert.ok(catching.cars[0].yaw > .5 && Math.abs(catching.cars[0].angle) < Math.abs(c.angle));
  assert.ok(braking.cars[0].drift < .2);
  for (let i = 0; i < 30; i++) Sim.step(state, [{gas:true}]);
  assert.ok(Math.abs(c.angle) < .02 && Math.abs(c.yaw) < .05 && Math.abs(c.drift) < .01);
  close(c.charge, charge);
});

test('lifting preserves lateral slip, but a prompt or delayed opposite input catches it on either side', () => {
  const lateral = c => c.vx*Math.cos(c.angle) - c.vz*Math.sin(c.angle);
  for (const direction of [-1,1]) {
    const state = trial(), c = state.cars[0];
    c.vz = 30;
    for (let i = 0; i < 18; i++) Sim.step(state, [{gas:true, drift:true, steer:direction}]);
    const charge = c.charge;
    for (const delay of [0,3,6]) {
      const catchRun = structuredClone(state), kart = catchRun.cars[0];
      for (let i = 0; i < delay; i++) Sim.step(catchRun, [{gas:true}]);
      assert.ok(direction*lateral(kart) > 3);
      for (let i = 0; i < 5; i++) Sim.step(catchRun, [{gas:true, steer:-direction}]);
      assert.ok(Math.abs(lateral(kart)) < 1 && Math.abs(kart.drift) < .1);
      assert.ok(direction*kart.yaw > .5);
      close(kart.charge,charge);
    }
    const held = structuredClone(state);
    for (let i = 0; i < 6; i++) {
      Sim.step(state, [{gas:true}]);
      Sim.step(held, [{gas:true, steer:direction}]);
    }
    assert.ok(direction*lateral(c) > 3 && Math.abs(c.drift) > .45);
    assert.ok(direction*lateral(held.cars[0]) > 5.9);
    close(held.cars[0].charge,charge);
  }
});

test('a short drift tap settles quickly and a loaded drift regains grip near the rail', () => {
  const state = trial(), c = state.cars[0];
  c.vz = 30;
  for (let i = 0; i < 6; i++) Sim.step(state, [{gas:true, drift:true, steer:1}]);
  const tap = structuredClone(state);
  for (let i = 0; i < 6; i++) Sim.step(tap, [{gas:true}]);
  assert.ok(tap.cars[0].drift < .08 && Math.abs(tap.cars[0].angle) < .05);
  for (let i = 0; i < 12; i++) Sim.step(state, [{gas:true, drift:true, steer:1}]);
  const edge = structuredClone(state), kart = edge.cars[0];
  Object.assign(kart,{x:-4.5,offset:4.5});
  for (let i = 0; i < 6; i++) {
    Sim.step(state, [{gas:true}]);
    Sim.step(edge, [{gas:true}]);
  }
  assert.ok(kart.drift < c.drift/2 && kart.impact === 0);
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
  Object.assign(c, { x: 6.1, offset: -6.1, vx: 25, vz: 18, boost: 1, gold: 1 });
  Sim.step(state, [{steer:1}]);
  assert.ok(c.impact > 0 && c.vx < 0);
  assert.ok(Math.abs(c.offset) < Sim.width / 2);
  assert.equal(c.boost, 0);
  assert.equal(c.gold, 0);
});

test('reset costs ten metres and three seconds of lockout, including held and simultaneous buttons', () => {
  const state = trial(), c = state.cars[0], old = c.progress;
  assert.equal(Sim.phaseDuration, 3);
  const ticks = Math.round(Sim.phaseDuration / dt);
  Object.assign(c, {vz:40,charge:2,gold:1,boost:1});
  Sim.step(state, [{gas:true,reset:true,boost:true}]);
  close(c.progress, old - 10);
  close(c.phased, Sim.phaseDuration - dt);
  assert.equal(c.charge, 2);
  assert.equal(c.gold, 0);
  for (let i = 1; i <= ticks; i++) {
    const pressed = i % 2 === 0 || i >= ticks - 1;
    Sim.step(state, [{gas:true,reset:pressed,boost:pressed}]);
    close(c.phased, Math.max(0, Sim.phaseDuration - (i+1)*dt));
    assert.equal(c.boost, 0);
    assert.equal(c.charge, 2);
  }
  assert.ok(c.vz > 20 && c.progress > old);
  Sim.step(state, [{}]);
  Sim.step(state, [{boost:true}]);
  assert.ok(c.gold > 0);
  const next = c.progress;
  Sim.step(state, [{reset:true}]);
  close(c.progress, next - 10);
  close(c.phased, Sim.phaseDuration - dt);
});

test('a phased kart can cross a rival, remains contained by rails and becomes solid again', () => {
  const state = Sim.create('online'), [a,b] = state.cars;
  state.time = 1;
  Sim.step(state, [{reset:true},{}]);
  const overlap = () => Object.assign(b, Sim.at(a.progress - 2.32,a.offset),
    {progress:a.progress-2.32, offset:a.offset, vz:24, vx:0});
  overlap();
  Sim.step(state, [{},{}]);
  assert.equal(a.impact, 0);
  assert.equal(b.impact, 0);
  close(a.vz, 0);
  const rail = structuredClone(state);
  Object.assign(rail.cars[0], {x:6.1,offset:-6.1,vx:25,vz:18});
  Sim.step(rail,[{},{}]);
  assert.ok(rail.cars[0].impact > 0 && rail.cars[0].vx < 0);
  for (let i = 2; i < 179; i++) Sim.step(state, [{},{}]);
  close(a.phased,dt);
  overlap();
  Sim.step(state, [{},{}]);
  assert.equal(a.impact, 0);
  assert.equal(b.impact, 0);
  assert.equal(a.phased, 0);
  overlap();
  Sim.step(state, [{},{}]);
  assert.ok(a.impact > 0 && a.vz > 0);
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

test('in an AI race a first-lap reset across S1 keeps the live splits, lap and personal best', () => {
  const state = Sim.create('pve'), [c] = state.cars;
  const clock = new globalThis.RaceTiming.Clock(0, false, 0);
  let firstSplit;
  while (c.lap === 1 && state.time < 90) {
    const reset = !firstSplit && c.splits.length === 1;
    if (reset) firstSplit = c.splits[0];
    Sim.step(state, [reset ? {reset:true} : Sim.bot(state,0,2), Sim.bot(state,1,3)]);
    clock.update(state);
    if (reset) {
      assert.ok(c.progress < Sim.cuts[0]);
      close(c.phased, 3 - dt);
    }
    assert.equal(c.invalid,false);
    assert.deepEqual(c.invalidLaps,[]);
  }
  assert.ok(firstSplit > 0);
  assert.equal(c.splits.length,3);
  close(c.splits[0],firstSplit);
  close(c.splits.reduce((sum,t) => sum+t,0),c.lapTimes[0]);
  close(clock.pb,c.lapTimes[0]);
  assert.equal(clock.rows[0].length,4);
  assert.doesNotMatch(clock.table(),/class="invalid"/);
});

for (const [id, name] of ['Coast', 'Canyon', 'Alpine', 'City'].entries()) {
  test(`${name}: steering off the outside rail works at normal and gold boost speeds`, () => {
    const sim = Sim.forTrack(id);
    for (let s = 0; s < sim.length; s += 4) {
      const turn = sim.at(s+16).angle - sim.at(s).angle;
      const curve = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (Math.abs(curve) < .07) continue;
      const side = Math.sign(curve);
      for (const speed of [47,55]) {
        const state = sim.create('trial'), c = state.cars[0];
        state.time = 2;
        const offset = side*(sim.width/2-.85-.035*1.26), p = sim.at(s,offset), angle = p.angle-side*.035;
        Object.assign(c,p,{offset,angle,progress:s,vx:Math.sin(angle)*speed,vz:Math.cos(angle)*speed,
          boost:1.5,gold:speed>49?1.5:0});
        for (let i = 0; i < 3; i++) sim.step(state,[{gas:true,steer:side}]);
        let clear = 0;
        for (let i = 0; i < 30 && clear < 3; i++) {
          sim.step(state,[{gas:true,steer:-side}]);
          clear = side*c.offset < sim.width/2-1.8 ? clear+1 : 0;
          assert.ok(Math.abs(c.offset) < sim.width/2 && c.boost > 0);
        }
        assert.equal(clear, 3, `stuck at ${s} m at ${speed} m/s`);
      }
    }
  });

  for (const mode of ['online','pve']) test(`${name}: both ${mode} drivers keep timing, gates and valid results after recovery`, () => {
    const sim = Sim.forTrack(id), state = sim.create(mode);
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
        close(c.progress, prev.progress - Sim.resetDistance);
        close(c.phased, 3 - dt);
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

  test(`${name}: closed loop, ordered sectors, five progressively faster rivals`, () => {
    const sim = Sim.forTrack(id);
    assert.equal(sim.id, id);
    const a = sim.at(0), b = sim.at(sim.length);
    close(a.x, b.x);
    close(a.z, b.z);
    assert.ok(0 < sim.cuts[0] && sim.cuts[0] < sim.cuts[1] && sim.cuts[1] < sim.length);
    let previous = Infinity;
    for (let level = 0; level < 5; level++) {
      const state = sim.create(), c = state.cars[1];
      while (c.finish === null && state.time < 300) {
        const input = sim.bot(state, 1, level);
        if (input.boost) {
          assert.ok(c.charge >= 1 && !c.boostHeld && !input.brake && !c.phased);
          // Awakening can chain nitro just before the previous tank expires.
          assert.ok(level === 4 ? c.boost < .7 : c.boost === 0);
        }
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
