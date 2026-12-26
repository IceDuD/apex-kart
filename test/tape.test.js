'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Sim = require('../assets/sim.js');
const {Replay} = require('../assets/tape.js');
const tapeScript = new vm.Script(fs.readFileSync(require.resolve('../assets/tape.js'),'utf8'));

function tab(data = new Map(), storage = {
  getItem: k => data.get(k) ?? null,
  setItem: (k, v) => data.set(k, v)
}) {
  const globals = {localStorage:storage};
  tapeScript.runInNewContext(globals);
  return globals.KartTape;
}

function lap(sim, recording, state, reset = false) {
  const c = state.cars[0], number = c.lap;
  for (let i = 0; i < 9000; i++) {
    const input = sim.bot(state, 0);
    if (reset && i === 240) input.reset = true;
    sim.step(state, [input]);
    const fresh = recording.record(state);
    if (c.lap !== number) return fresh;
  }
  assert.fail('Simulated lap never finished');
}

test('trial records timed laps independently per circuit and never edits the older split records', () => {
  const data = new Map([['apex.trial.v2.0', '{"lap":23.5}']]);
  const {Trial, best} = tab(data);
  for (let id = 0; id < 4; id++) {
    const sim = Sim.forTrack(id), state = sim.create('trial'), c = state.cars[0];
    const tape = new Trial(sim);
    assert.equal(best(sim), null);
    assert.equal(lap(sim, tape, state), true);
    assert.equal(tape.duration, c.lapTimes[0]);
    assert.ok(tape.sample(state).progress < 1, 'new lap starts from the timing line');
    const before = structuredClone(state);
    const reload = new (tab(data).Trial)(sim);
    assert.equal(reload.duration, tape.duration);
    assert.equal(reload.sample(sim.create('trial')), null);
    const at = seconds => reload.sample({time:seconds, cars:[{...c, startTime:0, lapTimes:[]}]});
    assert.equal(at(0).progress, 0);
    assert.ok(Math.abs(at(0).z) < .01, 'crossing interpolated, not one tick late');
    assert.ok(Math.abs(at(tape.duration).progress - sim.length) < .001);
    assert.equal(at(tape.duration + .01), null, 'never loop within a slow lap');
    assert.ok(at(10).progress > 100);
    assert.deepEqual(state, before);
  }
  assert.equal(data.size, 5);
  assert.equal(data.get('apex.trial.v2.0'), '{"lap":23.5}');
});

test('an invalid reset lap cannot make a ghost, and the next valid lap can', () => {
  const {Trial, best} = tab(), tape = new Trial(Sim), state = Sim.create('trial');
  assert.equal(lap(Sim, tape, state, true), false);
  assert.deepEqual(state.cars[0].invalidLaps, [1]);
  assert.equal(best(Sim), null);
  assert.equal(lap(Sim, tape, state), true);
  assert.equal(best(Sim), state.cars[0].lapTimes[1]);
  assert.ok(tape.sample(state).progress < 1);
});

test('the faster valid lap survives slower runs and a stale recorder in another tab', () => {
  const data = new Map(), api = tab(data), earlier = new (tab(data).Trial)(Sim);
  const tape = new api.Trial(Sim), state = Sim.create('trial');
  assert.equal(lap(Sim, tape, state), true);
  assert.equal(lap(Sim, tape, state), true);
  const faster = tape.duration;
  assert.ok(faster < state.cars[0].lapTimes[0]);
  assert.equal(lap(Sim, earlier, Sim.create('trial')), false);
  assert.equal(earlier.duration, faster);
  assert.equal(api.best(Sim), faster);
});

test('corrupt or unavailable storage leaves the clock alone and falls back to session recording', () => {
  const data = new Map(), api = tab(data);
  lap(Sim, new api.Trial(Sim), Sim.create('trial'));
  const [key, raw] = [...data][0];
  const damaged = JSON.parse(raw);
  damaged.frames[3][0] = -1;
  for (const bad of ['null','{','{}',JSON.stringify(damaged)]) {
    data.set(key,bad);
    assert.equal(api.best(Sim), null);
  }
  const blocked = () => {throw new Error('Storage not available')};
  const privateTab = tab(data,{getItem:blocked, setItem:blocked});
  const tape = new privateTab.Trial(Sim);
  assert.equal(lap(Sim, tape, Sim.create('trial')), true);
  assert.equal(tape.temporary, true);
  assert.equal(privateTab.best(Sim), tape.duration);
  assert.equal(new privateTab.Trial(Sim).duration, tape.duration);
  assert.equal(tab(data).best(Sim), null);
});

test('replay seeks both cars together, wraps heading, ignores stale packets and includes the final state', () => {
  const tape = new Replay(), state = Sim.create('online');
  assert.equal(tape.sample(0), null);
  const [a,b] = state.cars;
  b.z = -5;
  a.angle = Math.PI - .05;
  const startX = a.x;
  tape.record(state);
  state.time = .1;
  a.angle = -Math.PI + .05;
  a.x += 2;
  b.z += 3;
  b.boost = 1.8;
  tape.record(state);
  state.time = .05;
  b.z += 100;
  tape.record(state);
  const mid = tape.sample(.05);
  assert.ok(Math.abs(mid.cars[0].angle - Math.PI) < 1e-7);
  assert.equal(mid.cars[0].x,startX + 1);
  assert.equal(mid.cars[1].z,-3.5);
  assert.equal(mid.cars[1].boost,0);
  assert.equal(tape.sample(.1).cars[1].boost,1.8);
  state.time = .11;
  b.z = -1.8;
  b.finish = .105;
  tape.finish(state);
  assert.equal(tape.duration,.11);
  assert.equal(tape.sample(400).cars[1].finish,.105);
  assert.equal(tape.sample(0).time,0);
  mid.cars[0].x = 999;
  a.x = -999;
  state.time = .15;
  tape.record(state);
  assert.equal(tape.sample(.05).cars[0].x,startX + 1);
  assert.equal(tape.sample(-.5).cars[0].x,startX);
  assert.equal(tape.duration,.11);
});

test('resets cut only the affected kart, missing stretches never draw a line through the circuit', () => {
  const tape = new Replay(), state = Sim.create('online');
  const [a,b] = state.cars;
  a.z = b.z = -5;
  tape.record(state);
  state.time = .1;
  a.resetHeld = true;
  a.z += 3;
  b.z += 3;
  tape.record(state);
  assert.equal(tape.sample(.05).cars[0].z,-5);
  assert.equal(tape.sample(.05).cars[1].z,-3.5);
  assert.equal(tape.sample(.1).cars[0].z,-2);
  state.time = 3;
  b.z = 110;
  tape.finish(state);
  assert.equal(tape.sample(2).cars[1].z,-2);
  assert.equal(tape.sample(3).cars[1].z,110);
});

test('extended replays keep the start and the finish in bounded storage', () => {
  const tape = new Replay(), state = Sim.create('online');
  for (let n = 0; n < 26000; n++) {
    state.time = n / 30;
    state.cars[0].z = n / 10;
    tape.record(state);
  }
  state.cars[0].finish = state.time;
  tape.finish(state);
  assert.ok(tape.track.frames.length <= 12000);
  assert.equal(tape.sample(0).cars[0].z,0);
  assert.equal(tape.sample(tape.duration).cars[0].finish,state.time);
  assert.ok(Math.abs(tape.sample(100.05).cars[0].z - 300.15) < 1e-6);
});
