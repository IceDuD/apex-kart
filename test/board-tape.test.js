'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
const {Trial,Replay,readBoardGhost,readGhost,raceGhost,exportGhost,
  raceFilm,readRaceFilm,raceFileLimit} = require('../assets/tape.js');

function recordedRace(sim, online = false) {
  const state = sim.create(online ? 'online' : 'pve');
  const replay = new Replay();
  replay.record(state);
  let n = 0;
  while (state.cars.some(c => c.finish === null) && state.time < 150) {
    const inputs = state.cars.map((_, i) => sim.bot(state, i, i ? 4 : 3));
    if (online && n === 840) inputs[1].reset = true;
    sim.step(state, inputs);
    // Occasional dropped packets in a 30 Hz stream.
    n++;
    if (!online || (n % 2 === 0 && n % 14 !== 0)) replay.record(state);
  }
  replay.finish(state);
  return {replay,cars:state.cars,state};
}

test('race films keep both complete runs on one clock, including lost packets and resets', () => {
  for (let id = 0; id < 4; id++) {
    const sim = Sim.forTrack(id), online = id % 2 === 1;
    const {replay,cars,state} = recordedRace(sim,online);
    const count = replay.track.frames.length;
    const player = online ? 1 : 0;
    const text = raceFilm(sim,replay,player,state);
    assert.ok(text && Buffer.byteLength(text) < raceFileLimit, 'missing film on track ' + id);
    const film = readRaceFilm(sim,text);
    assert.equal(film.player,player);
    assert.equal(film.duration,state.time);
    assert.equal(film.text,text);
    assert.equal(replay.track.frames.length,count);
    assert.ok(film.track.frames.length < count);
    const {track} = film;
    for (const [i,source] of cars.entries()) {
      const result = film.state.cars[i];
      assert.deepEqual(result.lapTimes,source.lapTimes);
      assert.deepEqual(result.splits,source.splits);
      assert.equal(result.finish,source.finish);
      assert.equal(track.sample(0).cars[i].progress,-5);
      assert.equal(track.sample(source.finish-.1).cars[i].finish,null);
      assert.equal(track.sample(film.duration).cars[i].finish,source.finish);
      for (const frame of track.frames.filter((_,j) => j % 47 === 0)) {
        const recorded = track.sample(frame.time).cars[i];
        const raw = replay.track.frames.find(f => Math.abs(f.time-frame.time) < .00051).cars[i];
        for (const key of ['x','z','progress','charge','drift','draft','slip','gold','boost','phased'])
          assert.ok(Math.abs(recorded[key]-raw[key]) < .00051, key + ' on track ' + id);
      }
    }
    if (online) assert.ok(track.frames.some(f => f.cars[1].phased > 2.8));
    assert.ok(track.frames.some(f => f.cars.some(c => c.gold > 0)));
  }
});

test('a legal reset survives separate millisecond rounding of snapshot times and phase', () => {
  const state = Sim.create('online'), replay = new Replay();
  let next = 2;
  for (let frame = 1; state.time < 160 && state.cars.some(c => c.finish === null); frame++) {
    const red = state.cars[0], input = Sim.bot(state,0,4);
    if (red.splits.length === 2 && !red.phased) input.reset = true;
    Sim.step(state,[input,Sim.bot(state,1,1)]);
    if (frame === next) {
      replay.record(state);
      next += (frame * 13 + 92) % 11 === 0 ? 7 : 2;
    }
  }
  replay.finish(state);
  assert.ok(replay.track.frames.some(f => f.cars[0].phased > 2.9));
  assert.ok(raceFilm(Sim,replay,0,state));
});

test('only the finisher can publish a race with a partial rival run through the DNF timeout', () => {
  const state = Sim.create('online'), replay = new Replay();
  const [red,blue] = state.cars;
  while (state.time < 160 && (blue.finish === null || state.time - blue.finish < 20)) {
    Sim.step(state,[red.lapTimes.length ? {brake:true} : Sim.bot(state,0,2),Sim.bot(state,1,4)]);
    replay.record(state);
  }
  assert.equal(raceFilm(Sim,replay,1,state),null);
  replay.finish(state);
  assert.equal(raceFilm(Sim,replay,0,state),null);
  const film = readRaceFilm(Sim,raceFilm(Sim,replay,1,state));
  assert.ok(film.duration >= blue.finish + 20);
  assert.equal(film.state.cars[0].finish,null);
  assert.equal(film.state.cars[0].lapTimes.length,1);
  assert.equal(film.track.sample(film.duration).cars[0].finish,null);
  assert.equal(film.state.cars[1].finish,blue.finish);
  replay.track.frames.splice(100,30);
  assert.equal(raceFilm(Sim,replay,1,state),null);
});

test('public races validate both sets of timing gates and strip unrelated data', () => {
  const {state,replay} = recordedRace(Sim);
  state.cars[1].id = 'private';
  state.room = 'private';
  const text = raceFilm(Sim,replay,0,state);
  assert.ok(text && !text.includes('private'));
  const file = JSON.parse(text);
  file.token = 'private';
  file.cars[0].nickname = 'private';
  assert.equal(readRaceFilm(Sim,JSON.stringify(file)).text,text);
  assert.throws(() => readGhost(Sim,text), /invalid/);
  assert.throws(() => readBoardGhost(Sim,text), /invalid/);
  assert.throws(() => readRaceFilm(Sim.forTrack(1),text), /track/);
  assert.throws(() => readRaceFilm(Sim,text.padEnd(raceFileLimit+1)), /invalid/);
  for (const change of [
    f => f.player = 2,
    f => f.rules = 'other-rules',
    f => f.cars.pop(),
    f => f.cars[0].lapTimes[2] -= 1,
    f => f.cars[1].finish = null,
    f => { f.cars[1].splits[0] += 1; f.cars[1].splits[1] -= 1; },
    f => f.frames[0][4] = 0,
    f => f.frames[10][18] = 1001,
    f => f.frames[400][21] += 5000,
    f => f.frames[50].push('anything'),
    f => f.frames.splice(50,20),
    f => f.frames.pop()
  ]) {
    const altered = JSON.parse(text);
    change(altered);
    assert.throws(() => readRaceFilm(Sim,JSON.stringify(altered)), /invalid/, change.toString());
  }
});

test('each podium lap clips one seat to its own timing gates on every circuit', () => {
  for (let id = 0; id < 4; id++) {
    const sim = Sim.forTrack(id), online = id % 2 === 1;
    const {replay,cars} = recordedRace(sim, online);
    for (const [seat,car] of cars.entries()) {
      assert.equal(car.lapTimes.length, 3);
      let start = 0;
      for (const [lapIndex,duration] of car.lapTimes.entries()) {
        const text = raceGhost(sim,replay,seat,lapIndex,car);
        assert.ok(text, 'missing clip for ' + [id,seat,lapIndex]);
        const lap = readBoardGhost(sim,text);
        assert.equal(lap.text,text);
        assert.equal(lap.mode,'race');
        assert.equal(lap.duration,duration);
        const first = lap.track.sample(0), last = lap.track.sample(duration);
        assert.equal(first.cars.length,1);
        assert.equal(first.cars[0].progress,lapIndex ? 0 : -5);
        assert.ok(Math.abs(last.cars[0].progress - sim.length) < .001);
        for (const t of [0, duration/2, duration]) {
          const source = replay.sample(start + t).cars[seat], recorded = lap.track.sample(t).cars[0];
          for (const key of ['x','z','charge','drift','slip','gold','phased']) {
            assert.ok(Math.abs(recorded[key]-source[key]) < .002, key + ' on lap ' + lapIndex);
          }
          for (const key of ['lapTimes','finish','splits','lap','resetHeld']) assert.ok(!(key in recorded));
        }
        if (online && seat && !lapIndex) {
          assert.ok(lap.track.frames.some(f => f.cars[0].phased > 2.8));
          assert.ok(lap.track.frames.some(f => f.cars[0].gold > 0 || f.cars[0].boost > 0));
        }
        start += duration;
      }
    }
  }
});

test('leaderboard clips cannot be imported as trial PBs or smuggle arbitrary extra properties', () => {
  const {replay,cars:[driver]} = recordedRace(Sim);
  const clip = () => raceGhost(Sim,replay,0,0,driver);
  const text = clip();
  assert.throws(() => readGhost(Sim,text), /invalid/);
  assert.throws(() => readBoardGhost(Sim.forTrack(1),text), /track/);
  const payload = JSON.parse(text);
  payload.otherPlayer = {secret:'irrelevant'};
  assert.equal(readBoardGhost(Sim,JSON.stringify(payload)).text,text);
  for (const change of [
    f => f.frames[0][4] = -10000,
    f => f.frames[1][1] += 5000,
    f => f.frames[3].push('injected'),
    f => f.frames[3][16] = 1000000,
    f => f.frames[3][17] = -1,
    f => f.frames[3][18] = 3000,
    f => f.frames[3][19] = 9000,
    f => f.frames.pop(),
    f => f.format = 'apex-kart-ghost'
  ]) {
    const file = JSON.parse(text);
    change(file);
    assert.throws(() => readBoardGhost(Sim,JSON.stringify(file)), /invalid/, change.toString());
  }
  assert.equal(raceGhost(Sim,replay,0,3,driver),null);
  assert.equal(raceGhost(Sim,new Replay(),0,0,driver),null);
  driver.invalidLaps.push(1);
  assert.equal(clip(),null);
});

test('the latest valid trial lap stays separate from the local best and an imported target', () => {
  const state = Sim.create('trial'), car = state.cars[0];
  const trial = new Trial(Sim, {duration:11});
  const complete = (delay, reset = false) => {
    const number = car.lap;
    for (let i = 0; car.lap === number && i < 9000; i++) {
      const input = i < delay ? {brake:true} : Sim.bot(state,0);
      if (reset && i === 240) input.reset = true;
      Sim.step(state,[input]);
      trial.record(state);
    }
    assert.equal(car.lap,number+1);
  };
  assert.equal(trial.lastGhost(),null);
  complete(0);
  const fastest = exportGhost(Sim);
  assert.equal(readBoardGhost(Sim,fastest).mode,'trial');
  assert.equal(trial.lastGhost(),fastest);
  complete(600);
  assert.ok(car.lapTimes[1] > trial.duration);
  const latest = trial.lastGhost();
  assert.equal(readBoardGhost(Sim,latest).duration,car.lapTimes[1]);
  assert.equal(exportGhost(Sim),fastest);
  complete(0,true);
  assert.deepEqual(car.invalidLaps,[3]);
  assert.equal(trial.lastGhost(),latest);
  assert.equal(exportGhost(Sim),fastest);
});
