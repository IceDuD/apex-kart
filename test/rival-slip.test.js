'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Sim = require('../assets/sim.js');

function place(car, progress, offset, speed) {
  const p = Sim.at(progress, offset);
  Object.assign(car, p, {progress, offset,
    vx:speed*Math.sin(p.angle), vz:speed*Math.cos(p.angle)});
}

for (const [level, pace] of [24, 31].entries()) {
  const name = level ? 'Pro' : 'Rookie';
  test(name + ' can earn and use a full tow to pass on the Coast straight', () => {
    for (const hz of [30, 60, 120]) for (const rear of [0, 1]) {
      const race = Sim.create('pve');
      race.time = 39;
      race.cars.forEach((car, i) => {
        car.splits = [13, 13];
        place(car, Sim.length - (i === rear ? 40 : 36), i ? 1.35 : -1.35, pace);
      });
      const follower = race.cars[rear], leader = race.cars[1-rear];
      let frames = 0;
      for (let j = 0; j < 3*hz; j++) {
        Sim.step(race, race.cars.map((_,i) => Sim.bot(race,i,level)), 1/hz);
        if (follower.slip > 0) frames++;
        assert.equal(follower.impact + leader.impact, 0);
      }
      assert.ok(frames >= Math.floor(Sim.slipDuration*hz));
      assert.ok(follower.progress > leader.progress + 2.6, 'clear the other kart');
    }
  });

  test(name + ' still brakes for corners, impacts, and ordinary overspeed', () => {
    const race = Sim.create('pve'), car = race.cars[0];
    const brake = () => Sim.bot(race,0,level).brake;
    place(car, 0, 0, pace+4.25);
    car.draft = Sim.draftDuration;
    assert.equal(brake(), true, 'stored draft is not an active tow');
    car.slip = Sim.slipDuration;
    assert.equal(brake(), false);
    car.impact = .5;
    assert.equal(brake(), true);
    car.impact = 0;
    place(car, 325, 0, pace+4.25);
    assert.equal(brake(), true);
  });
}

test('Expert, Extreme and Awakening retain their original priorities during a tow', () => {
  const race = Sim.create('pve'), car = race.cars[0];
  for (const level of [2, 3, 4]) {
    place(car, 0, 0, [36, 49, 55][level-2]+4);
    car.slip = 0;
    const original = Sim.bot(race,0,level);
    car.slip = Sim.slipDuration;
    assert.deepEqual(Sim.bot(race,0,level), original);
  }
});
