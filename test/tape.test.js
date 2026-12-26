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

test('only a strictly faster valid lap switches the imported reference to a local path', () => {
  const api = tab(), sender = tab(), practice = Sim.create('trial');
  const source = new sender.Trial(Sim);
  lap(Sim, source, practice);
  const guest = api.readGhost(Sim, sender.exportGhost(Sim));
  const tape = new api.Trial(Sim, guest), state = Sim.create('trial');
  lap(Sim, tape, state);
  assert.equal(tape.guest, guest, 'matching the imported time keeps the target');
  lap(Sim, tape, state, true);
  assert.deepEqual(state.cars[0].invalidLaps, [2]);
  assert.equal(tape.guest, guest, 'reset laps never change the target');
  assert.equal(lap(Sim, tape, state), true);
  assert.ok(tape.duration < guest.duration);
  assert.equal(tape.guest, null);
  assert.ok(tape.sample(state).progress < 1);
  assert.equal(api.best(Sim), tape.duration);
});

test('beating an import without setting a PB switches to the earlier fastest recording', () => {
  const api = tab(), home = new api.Trial(Sim), original = Sim.create('trial');
  lap(Sim, home, original);
  const first = home.duration;
  lap(Sim, home, original);
  assert.ok(home.duration < first);
  const oldFile = api.exportGhost(Sim);
  const guest = {duration:first + 1, track:home.best.track};
  const tape = new api.Trial(Sim, guest), state = Sim.create('trial');
  assert.equal(tape.guest, guest, 'a deliberate import can be slower than the local best');
  assert.equal(lap(Sim, tape, state), true);
  assert.equal(tape.guest, null);
  assert.equal(tape.duration, home.duration);
  assert.equal(api.exportGhost(Sim), oldFile);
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
  assert.equal(api.readGhost(Sim, privateTab.exportGhost(Sim)).duration, tape.duration);
  assert.equal(tab(data).best(Sim), null);
});

test('portable ghosts work on every circuit and never replace the receiving driver’s records', () => {
  const sender = tab(), data = new Map([['apex.trial.v2.0', '{"lap":20.5}']]), receiver = tab(data);
  for (let i = 0; i < 4; i++) {
    const sim = Sim.forTrack(i), game = sim.create('trial'), driver = new sender.Trial(sim);
    const home = new receiver.Trial(sim);
    assert.equal(receiver.exportGhost(sim), null);
    lap(sim,driver,game);
    const file = sender.exportGhost(sim);
    assert.ok(file.length < receiver.ghostFileLimit);
    assert.equal(JSON.parse(file).version,1);
    assert.ok(JSON.parse(file).frames.every(row => row.length === 18));
    assert.deepEqual(Object.keys(JSON.parse(file)).sort(),
      ['circuit','duration','format','frames','lengthMm','step','version']);
    const guest = receiver.readGhost(sim, file);
    assert.equal(guest.duration, driver.duration);
    const state = {time:10, cars:[{startTime:0, lapTimes:[]}]};
    const reference = new sender.Trial(sim).sample(state);
    const before = structuredClone(state);
    assert.equal(home.sample(sim.create('trial'), guest), null);
    assert.equal(home.sample(state), null);
    assert.equal(home.sample(state,guest).x, reference.x);
    assert.equal(home.sample(state,guest).z, reference.z);
    assert.equal(home.sample({...state,time:guest.duration + .1},guest), null);
    assert.deepEqual(state, before);
    assert.equal(receiver.best(sim), null);
    assert.equal(receiver.exportGhost(sim), null);
    assert.throws(() => receiver.readGhost(sim.forTrack((i+1)%4), file), /^Error: track$/);
  }
  assert.deepEqual([...data], [['apex.trial.v2.0', '{"lap":20.5}']]);
  const local = new receiver.Trial(Sim), own = Sim.create('trial');
  lap(Sim,local,own);
  lap(Sim,local,own);
  const ownFile = receiver.exportGhost(Sim);
  const guest = receiver.readGhost(Sim, sender.exportGhost(Sim));
  assert.ok(local.duration < guest.duration);
  const time = {time:1, cars:[{startTime:0, lapTimes:[]}]};
  assert.notEqual(local.sample(time,guest).progress, local.sample(time).progress);
  assert.equal(receiver.exportGhost(Sim), ownFile);
});

test('ghost import rejects oversized, malformed, incompatible and implausible files', () => {
  const api = tab();
  lap(Sim,new api.Trial(Sim),Sim.create('trial'));
  const raw = api.exportGhost(Sim);
  const read = text => api.readGhost(Sim, text);
  for (const bad of [null, 'null', '{}', '{', raw.padEnd(api.ghostFileLimit + 1)]) {
    assert.throws(() => read(bad), /^Error: invalid$/);
  }
  for (const change of [
    file => file.version++,
    file => file.format = 'unknown',
    file => file.frames[0] = null,
    file => file.frames[1][0] = 0,
    file => file.frames[2][1] = null,
    file => file.frames[3][2] += 15000,
    file => file.frames[3][8] = 150000,
    file => file.frames[4].pop(),
    file => file.frames.splice(10,1),
    file => file.frames.at(-1)[4] = 0,
    file => file.step = .2,
    file => file.duration++
  ]) {
    const file = JSON.parse(raw);
    change(file);
    assert.throws(() => read(JSON.stringify(file)), /^Error: invalid$/, change.toString());
  }
  const file = JSON.parse(raw);
  file.lengthMm++;
  assert.throws(() => read(JSON.stringify(file)), /^Error: track$/);
  assert.equal(api.exportGhost(Sim), raw);
});

test('trial keeps intermediate ticks for exact crossings without storing extra ghost frames', () => {
  const {Trial} = tab(), tape = new Trial(Sim), state = Sim.create('trial'), c = state.cars[0];
  state.time = c.startTime = 0;
  tape.record(state);
  state.time = 20;
  c.x = 0;
  tape.record(state);
  state.time = 20 + 1/60;
  c.x = .2;
  tape.record(state);
  assert.equal(tape.current.frames.length, 2);
  state.time = 20 + 2/60;
  c.x = .8;
  c.lapTimes.push(20.025);
  tape.record(state);
  const line = tape.last.track.frames.at(-1);
  assert.equal(line.time, 20.025);
  assert.ok(Math.abs(line.cars[0].x - .5) < 1e-8);
  assert.equal(tape.current.frames.length, 1);
  assert.equal(tape.current.frames[0].cars[0].x, line.cars[0].x);
});

test('replay skips reading poses between samples and still replaces a same-time finish', () => {
  const tape = new Replay(), state = Sim.create('online');
  let reads = 0;
  for (const car of state.cars) {
    const x = car.x;
    Object.defineProperty(car, 'x', {get() { reads++; return x; }});
  }
  tape.record(state);
  for (const time of [-1, 0, 1/60, 1/30 - 2e-7]) {
    state.time = time;
    tape.record(state);
  }
  assert.equal(reads, 2, 'countdown and early snapshots only need one grid pose per car');
  const packet = 1/30 - 5e-8;
  for (const time of [packet, .01, .05, .083]) {
    state.time = time;
    tape.record(state);
  }
  assert.equal(reads, 6, 'accept clock jitter and irregular packets, skip stale or early data');
  state.cars[0].finish = .082;
  tape.finish(state);
  assert.equal(reads, 8);
  assert.deepEqual(tape.track.frames.map(f => f.time), [0, packet, .083]);
  assert.equal(tape.sample(tape.duration).cars[0].finish, .082);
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

test('gold never fades in before a tap and expires on time even through missing snapshots', () => {
  const tape = new Replay(), state = Sim.create('online'), c = state.cars[0];
  c.charge = 2;
  tape.record(state);
  state.time = .1;
  c.charge = 0;
  c.gold = c.boost = Sim.goldDuration;
  tape.record(state);
  state.time = 5;
  c.gold = c.boost = 0;
  tape.finish(state);
  assert.equal(tape.sample(.09).cars[0].charge,2);
  assert.equal(tape.sample(.09).cars[0].gold,0);
  assert.equal(tape.sample(.1).cars[0].gold,Sim.goldDuration);
  assert.ok(Math.abs(tape.sample(.6).cars[0].gold - (Sim.goldDuration - .5)) < 1e-7);
  assert.equal(tape.sample(4).cars[0].gold,0);
  assert.equal(tape.sample(4).cars[0].boost,0);
});

test('a slipstream burst starts at the threshold on both replay seeks and lost activation frames', () => {
  const tape = new Replay(), state = Sim.create('online'), c = state.cars[1];
  tape.record(state);
  state.time = .2;
  c.draft = .12;
  tape.record(state);
  state.time = .4;
  c.draft = .04;
  tape.record(state);
  state.time = 2;
  c.draft = .92;
  tape.record(state);
  state.time = 2.2;
  c.draft = 0;
  c.slip = Sim.slipDuration - .12;
  tape.record(state);
  state.time = 4;
  c.slip = 0;
  tape.finish(state);
  const car=t=>tape.sample(t).cars[1];
  assert.ok(Math.abs(car(.1).draft-.06)<1e-8);
  assert.ok(Math.abs(car(.3).draft-.08)<1e-8);
  assert.equal(car(2.07).slip,0);
  assert.ok(Math.abs(car(2.07).draft-.99)<1e-8);
  assert.equal(car(2.08).draft,0);
  assert.ok(Math.abs(car(2.08).slip-Sim.slipDuration)<1e-8);
  assert.ok(Math.abs(car(2.58).slip-(Sim.slipDuration-.5))<1e-8);
  assert.equal(car(2.09+Sim.slipDuration).slip,0);
  assert.equal(tape.sample(2.18).cars[0].slip,0);
  assert.equal(car(2.05).slip,0);
});

test('a missed reset press leaves a clean cut at the timer edge, with no second cut on a blocked tap', () => {
  const tape = new Replay(), state = Sim.create('online');
  const [a,b] = state.cars;
  a.z = b.z = 10;
  tape.record(state);
  state.time = .2;
  a.z = 0;
  a.phased = 2.9;
  b.z = 16;
  tape.record(state);
  state.time = .3;
  a.z = 1;
  a.resetHeld = true;
  a.phased = 2.8;
  tape.finish(state);
  assert.equal(tape.sample(.09).cars[0].z,10);
  assert.equal(tape.sample(.09).cars[0].phased,0);
  assert.equal(tape.sample(.11).cars[0].z,0);
  assert.ok(Math.abs(tape.sample(.11).cars[0].phased - 2.99) < 1e-7);
  assert.equal(tape.sample(.1).cars[1].z,13);
  assert.equal(tape.sample(.25).cars[0].z,.5);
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
