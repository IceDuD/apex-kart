'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
const {Trial,Replay,readBoardGhost,readGhost,raceGhost,exportGhost} = require('../assets/tape.js');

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
  return {replay,cars:state.cars};
}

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
