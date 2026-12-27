'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');
const Tape = require('../assets/tape.js');
const Race = require('../assets/driver-race.js');

test('AI race rejects missing seats, unknown levels and invalid batch sizes', () => {
  for (const pair of [null, [], [1,2,3], [5], [-1,0], [0.5], ['4'], [null]])
    assert.throws(() => Race.create(Sim, pair));
  const race = Race.create(Sim, [4]);
  for (const ticks of [-1, 0, 1.5, NaN, Infinity]) assert.throws(() => race.advance(ticks));
  assert.equal(race.time, 0);
});

test('the regular AI controllers do not mutate the race before Sim.step', () => {
  const state = Sim.create();
  state.time = 0;
  Sim.step(state, [{gas:true}, {gas:true}], 1/60);
  const before = structuredClone(state);
  for (let level = 0; level <= 4; level++) {
    Sim.bot(state, 0, level);
    Sim.bot(state, 1, level);
  }
  assert.deepEqual(state, before);
});

test('batching and capturing video do not affect the three-lap results', () => {
  const sim = Sim.forTrack(2), race = Race.create(sim, [3,4]);
  assert.equal(race.advance(1), null);
  assert.equal(race.time, 1/60);
  let match;
  do { match = race.advance(); } while (!match);
  assert.equal(race.advance(), match);
  const batch = Race.create(sim, [3,4], false).advance(14400);
  assert.equal(batch.replay, null);
  assert.deepEqual(match.results, batch.results);
  assert.deepEqual(match.state, batch.state);
  const {replay, state, results} = match;
  assert.ok(replay instanceof Tape.Replay && replay.done);
  assert.equal(replay.duration, race.time);
  assert.deepEqual(replay.sample(0).cars.map(car => car.offset), [-1.95, 1.95]);
  assert.deepEqual(replay.sample(240).cars.map(car => car.finish), state.cars.map(car => car.finish));
  for (const [i, car] of state.cars.entries()) {
    assert.equal(car.splits.length, 9);
    assert.equal(results[i].totalMs, Math.round(car.finish * 1000));
    assert.equal(results[i].bestMs, Math.round(Math.min(...car.lapTimes.slice(1)) * 1000));
  }
});

test('single-car runs retain the left grid position and the same standing-start clock', () => {
  const expected = Sim.create();
  expected.cars.length = 1;
  expected.time = 0;
  while (expected.cars[0].finish === null && expected.time < 240)
    Sim.step(expected, [Sim.bot(expected, 0, 4)], 1/60);
  const run = Race.create(Sim, [4]).advance(14400);
  assert.deepEqual(run.state, expected);
  assert.equal(run.winner, 0);
  assert.equal(run.replay, null);
  assert.ok(run.results[0].totalMs > run.results[0].bestMs);
});

test('judge compares rounded milliseconds, excludes lap one and rejects skipped timing gates', () => {
  function judge(times, skipped = false) {
    const sim = {...Sim, step(state) {
      state.cars.forEach((car, index) => {
        car.finish = times[index];
        car.lapTimes = [18, 20, car.finish - 38];
        car.splits = car.lapTimes.flatMap(t => [t/3, t/3, t/3]);
      });
      if (skipped) state.cars[0].splits.pop();
    }};
    return Race.create(sim, [0,1], false).advance(1);
  }
  assert.equal(judge([59.0001,59.0004]).winner, -1);
  assert.equal(judge([59.0001,59.0007]).winner, 0);
  assert.equal(judge([59,60]).results[0].bestMs, 20000);
  const invalid = judge([59,60], true);
  assert.equal(invalid.winner, 1);
  assert.deepEqual(invalid.results[0], {totalMs:null,bestMs:null});
});

test('imported stationary cars time out at 240 s and remain watchable even with no finisher', () => {
  const driver = require('../assets/drivers.js').parse(JSON.stringify({
    format:'apex-kart-driver',version:1,name:'Pit-AI',author:'Pit',model:'AI',revision:1,
    rules:Sim.rules, tracks:[{id:0,recordId:Sim.recordId}],inputs:['speed'],
    plans:[{when:[],layers:[{w:Array.from({length:6},()=>[0]),b:[0,0,0,0,0,0]}]}]
  }));
  assert.throws(() => Race.create(Sim.forTrack(1), [driver,4]), /track/);
  const race = Race.create(Sim, [driver,driver]);
  assert.equal(race.advance(14399), null);
  const {results, winner, replay} = race.advance(1);
  assert.equal(winner, -2);
  assert.ok(results.every(r => r.totalMs === null && r.bestMs === null));
  assert.equal(replay.duration, 240);
  assert.equal(replay.track.frames.length, 7201);
  assert.equal(replay.sample(239.99).cars.length, 2);
  const one = Race.create(Sim, [driver,4]).advance(14400);
  assert.equal(one.winner, 1);
  assert.equal(one.results[0].totalMs, null);
  assert.ok(one.results[1].totalMs > 0);
  assert.equal(one.replay.sample(240).cars[1].finish, one.state.cars[1].finish);
});
