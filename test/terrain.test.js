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
    assert.equal(sim.width, 14);
    assert.equal(sim.inBoostLane(340, 9.3), false);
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
  if (sim.inBoostLane(car.progress, car.offset)) return {};
  const v = Math.hypot(car.vx, car.vz), look = 4 + .34 * v;
  const a = line(sim, car.progress - .5), b = line(sim, car.progress + .5);
  const point = line(sim, car.progress + look / Math.hypot(b.x - a.x, b.z - a.z));
  const error = wrap(Math.atan2(point.x - car.x, point.z - car.z) - car.angle);
  const turn = 1.47 * Math.tanh(v / 8) / (1 + .0105 * v);
  return {gas:v < 24, brake:v > 26, steer:Math.max(-1, Math.min(1, -2 * error * v / (look * turn || 1)))};
}

for (const id of [2, 3]) {
  const sim = Sim.forTrack(id), {start, end, split, merge, side} = sim.shortcut;
  const wall = sim.width / 2, mid = (split + merge) / 2;
  function place(c, s, lane, v, across = 0) {
    const p = sim.at(s, lane * side), x = Math.sin(p.angle), z = Math.cos(p.angle);
    Object.assign(c, p, {progress:s, offset:lane * side, vx:v*x - across*side*z, vz:v*z + across*side*x});
  }
  test('circuit ' + (id+1) + ' admits a lined-up kart but rejects a clipped splitter', () => {
    assert.equal(sim.width, 15.4);
    for (let s = split; s <= split+6; s += .25) {
      const f = sim.shortcutAt(s);
      assert.ok(Math.abs(f.outer - f.inner - 3.2) < 1e-6);
    }
    assert.ok(sim.shortcutAt(mid).outer - sim.shortcutAt(mid).inner > 7);
    for (const lane of [0, wall-.9, wall+.5, wall+1.6]) {
      const state = sim.create('trial'), c = state.cars[0];
      state.time = 2;
      place(c, split-.1, lane, 27);
      sim.step(state, [{}]);
      assert.ok(c.progress > split);
      assert.equal(sim.inBoostLane(c.progress, c.offset), lane === wall+1.6);
      if (lane < wall+1.6) assert.ok(side*c.offset < wall);
    }
  });

  test('circuit ' + (id+1) + ' strip accelerates a coasting kart without spending nitro, then releases it', () => {
    for (const hz of [30, 60, 120]) {
      const state = sim.create('trial'), c = state.cars[0];
      state.time = 1;
      place(c, split-.1, wall+1.6, 27);
      c.charge = 1.75;
      while (c.progress < merge && state.time < 4) {
        sim.step(state, [{}], 1/hz);
        if (c.progress < merge) assert.ok(sim.boostingInLane(c));
        assert.equal(c.charge, 1.75);
        assert.equal(c.boost, 0);
      }
      assert.ok(c.progress >= merge);
      assert.ok(Math.hypot(c.vx,c.vz) > 48);
      assert.equal(sim.boostingInLane(c), false);
      assert.equal(sim.inBoostLane(mid + sim.length, 0), false);
      assert.equal(sim.inBoostLane(mid + sim.length, sim.shortcutAt(mid).center), true);
    }
  });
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

  if (id === 2) test('Alpine strip releases past the apex with time to steer at all three power levels', () => {
    // Include the two extremes of steering through the strip. Keep the
    // throttle down and either coast straight out or turn after 300 ms.
    for (const hz of [30, 60, 120]) for (const tanks of [0, 1, 2]) {
      for (const held of [-1, 0, 1]) for (const turn of [0, side]) {
        const state = sim.create('trial'), c = state.cars[0];
        state.time = 1;
        place(c, split-.1, wall+1.6, 27);
        c.charge = tanks;
        let released = null;
        while (c.progress < end && state.time < 7) {
          const elapsed = state.time - released;
          const steer = released === null ? (c.progress > split+2 ? held : 0) :
            elapsed >= .3 && elapsed < .5 ? turn : 0;
          sim.step(state, [{gas:true, steer, boost:c.progress > merge-30}], 1/hz);
          if (released === null && c.progress >= merge) {
            released = state.time;
            assert.ok(Math.hypot(c.vx, c.vz) > 49);
            assert.equal(c.gold > 0, tanks === 2);
            assert.equal(sim.boostingInLane(c), false);
          }
          assert.equal(c.impact, 0, 'wall hit at '+c.progress+' m');
        }
        assert.ok(released && c.progress >= end && Math.abs(c.offset) < wall-.84);
      }
    }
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
        assert.ok(side * c.offset > fork.inner && side * c.offset < fork.outer);
        inside++;
      }
    }
    assert.ok(inside > 50);
    assert.equal(c.splits.length, 3);
    assert.ok(Math.abs(c.splits.reduce((a,b) => a+b) - c.lapTimes[0]) < 1e-6);
    const file = tape.exportGhost(sim);
    assert.equal(tape.readGhost(sim, file).duration, c.lapTimes[0]);
    const old = JSON.parse(file);
    old.lengthMm = [1537640, 1440430][id-2];
    assert.throws(() => tape.readGhost(sim, JSON.stringify(old)), /track/);
  });

  test('circuit ' + (id+1) + ' both strip rails redirect hard hits and only the main side pays a penalty', () => {
    const f = sim.shortcutAt(mid);
    for (const [offset, across] of [[wall-.87,20], [f.inner+.87,-20], [f.outer-.87,20]]) {
      const state = sim.create('trial'), c = state.cars[0];
      state.time = 5;
      place(c, mid, offset, 27, across);
      c.boost = c.gold = 1.5;
      sim.step(state, [{}], 1/120);
      const u = side * c.offset;
      if (offset < wall) {
        assert.ok(u < wall && c.impact > .55);
        assert.equal(c.boost, 0);
        assert.equal(c.gold, 0);
      } else {
        assert.ok(u > f.inner+.8 && u < f.outer-.8);
        assert.ok(Math.hypot(c.vx,c.vz) > Math.hypot(27,across)-.3);
        assert.ok(Math.abs(c.boost - (1.5-1/120)) < 1e-9);
        assert.equal(c.gold, c.boost);
      }
    }
  });

  test('circuit ' + (id+1) + ' a rear-end contact on the strip leaves both boosts running', () => {
    const state = sim.create('online'), [a,b] = state.cars, lane = side*sim.shortcutAt(mid).center;
    state.time = 5;
    place(a, mid, lane, 45);
    place(b, mid+2, lane, 22);
    a.boost = b.boost = b.gold = 1.5;
    sim.step(state,[{},{}],1/120);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z) > 2.5);
    assert.ok(Math.hypot(a.vx,a.vz) >= 45);
    assert.ok(Math.abs(a.boost - (1.5-1/120)) < 1e-9);
    assert.equal(b.boost, a.boost);
    assert.equal(b.gold, a.boost);
    sim.step(state,[{brake:true},{reset:true}]);
    assert.equal(a.boost, 0);
    assert.equal(sim.boostingInLane(a), false);
    assert.equal(sim.boostingInLane(b), false);
    assert.ok(b.phased > 2.9 && !b.gold && !b.boost);
  });

  for (const level of [3,4]) test('circuit ' + (id+1) + ' level '+level+' takes the shortcut from lap one', () => {
    const state = sim.create(), c = state.cars[1], laps = new Set();
    while (!c.finish && state.time < 160) {
      sim.step(state, [{}, sim.bot(state, 1, level)]);
      assert.equal(c.impact, 0);
      if (sim.inBoostLane(c.progress, c.offset)) laps.add(c.lap);
    }
    assert.ok(c.finish);
    assert.equal(c.splits.length, 9);
    assert.deepEqual([...laps], [1,2,3]);
  });
}
