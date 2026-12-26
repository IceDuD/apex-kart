// Visual trajectories only. Never feed a recorded kart to Sim.step or the lap clock.
(() => {
  'use strict';
  const fields = ['x','z','angle','progress','offset','steer','roll','vx','vz',
                  'impact','boost','drift','hitX','hitZ','charge'];
  const ghostLimit = 3600, replayLimit = 12000;
  const ms = t => Math.round(t * 1000);
  const faster = (time, reference) => !reference || ms(time) < ms(reference.duration);

  // Copy just the visual fields, not timing arrays, room information or player inputs.
  function pose(c) {
    const p = {};
    for (const k of fields) p[k] = c[k];
    p.gas = !!c.gas;
    p.brake = !!c.brake;
    p.resetHeld = !!c.resetHeld;
    p.lap = c.lap;
    p.finish = c.finish;
    return p;
  }

  function interpolate(a, b, fraction, dt, step, time) {
    if (fraction >= 1) return {...b};
    const out = {...a};
    // Hold just this kart through a reset, or an implausible jump. With a missing
    // stretch of snapshots, cut to the next shot rather than driving through walls.
    if (fraction <= 0 || (b.resetHeld && !a.resetHeld) || dt > Math.max(.35, step * 2.5) ||
        Math.hypot(b.x - a.x, b.z - a.z) > 60 * dt + .6) return out;
    for (const k of fields) out[k] = a[k] + (b[k] - a[k]) * fraction;
    const d = b.angle - a.angle;
    out.angle = a.angle + Math.atan2(Math.sin(d), Math.cos(d)) * fraction;
    if (b.boost > a.boost) out.boost = a.boost;
    if (b.impact > a.impact) out.impact = a.impact;
    if (b.finish != null && b.finish <= time) out.finish = b.finish;
    return out;
  }

  class Track {
    constructor(step, limit) {
      this.step = step;
      this.limit = limit;
      this.frames = [];
    }
    append(time, cars, final = false) {
      const last = this.frames.at(-1);
      if (last) {
        if (time < last.time) return;
        if (final && last.time === time) this.frames.pop();
        else if (!final && time - last.time < this.step - 1e-7) return;
      }
      // Bound even an unattended race without dropping the beginning.
      if (this.frames.length >= this.limit) {
        this.frames = this.frames.filter((_, i) => i % 2 === 0);
        this.step *= 2;
      }
      this.frames.push({time, cars});
    }
    sample(time) {
      const frames = this.frames;
      let lo = 0, hi = frames.length - 1;
      if (hi < 0) return null;
      time = Math.max(0, Math.min(frames[hi].time, time));
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (frames[mid].time <= time) lo = mid;
        else hi = mid;
      }
      const a = frames[lo], b = frames[hi], dt = b.time - a.time;
      const f = dt > 0 ? (time - a.time) / dt : 0;
      return {time, cars:a.cars.map((c, i) => interpolate(c, b.cars[i], f, dt, this.step, time))};
    }
  }

  // A ghost has its own record. An older personal best may predate recording.
  const key = sim => 'apex.ghost.v1.' + sim.id + '.' + ms(sim.length);
  const temporary = new Map();
  function load(sim) {
    const id = key(sim), memory = temporary.get(id) || null;
    try {
      const raw = localStorage.getItem(id);
      if (!raw || raw.length > 750000) return memory;
      const {duration, step, frames} = JSON.parse(raw);
      if (!Number.isFinite(duration) || duration <= 0 || !faster(duration, memory) ||
          !Number.isFinite(step) || step < .05 || !Array.isArray(frames) ||
          frames.length < 2 || frames.length > ghostLimit ||
          frames[0][0] !== 0 || frames.at(-1)[0] !== duration) return memory;
      const track = new Track(step, ghostLimit);
      let previous = -1;
      for (const row of frames) {
        if (!Array.isArray(row) || row.length !== fields.length + 3 ||
            !row.every(Number.isFinite) || row[0] <= previous ||
            row.slice(1).some(v => Math.abs(v) > 1e7)) return memory;
        previous = row[0];
        const car = {};
        for (let j = 0; j < fields.length; j++) car[fields[j]] = row[j + 1] / 1000;
        car.gas = !!row.at(-2);
        car.brake = !!row.at(-1);
        track.frames.push({time:row[0], cars:[car]});
      }
      return {duration, track};
    } catch { return memory; }
  }
  function save(sim, lap) {
    const id = key(sim), {duration, track} = lap;
    try {
      // Millimetres and milliradians are sufficient for the translucent model.
      const frames = track.frames.map(({time, cars:[c]}) =>
        [time, ...fields.map(k => Math.round(c[k] * 1000)), +c.gas, +c.brake]);
      localStorage.setItem(id, JSON.stringify({duration, step:track.step, frames}));
      temporary.delete(id);
    } catch {
      temporary.set(id, lap);
    }
  }

  class Trial {
    constructor(sim) {
      this.sim = sim;
      this.best = load(sim);
    }
    get duration() { return this.best?.duration ?? null; }
    get temporary() { return !!this.best && temporary.get(key(this.sim)) === this.best; }

    record(state) {
      const c = state.cars[0], now = state.time;
      const previous = this.previous;
      this.previous = {time:now, car:pose(c)};
      if (c.startTime == null) return false;
      const count = c.lapTimes.length;
      let improved = false;
      if (count !== this.count) {
        // Both ends of a lap share one interpolated pose at the exact timing gate.
        const crossing = c.startTime + c.lapTimes.reduce((a,b) => a + b, 0);
        const dt = previous ? now - previous.time : 0;
        const line = dt > 0 ? interpolate(previous.car, this.previous.car,
          (crossing - previous.time) / dt, dt, .05, crossing) : {...this.previous.car};
        if (this.current && count === this.count + 1 && !c.invalidLaps.includes(count)) {
          const duration = c.lapTimes[count - 1];
          if (faster(duration, this.best)) {
            // A faster ghost could have been saved in a different tab since launch.
            const stored = load(this.sim);
            if (stored && faster(stored.duration, this.best)) this.best = stored;
            if (faster(duration, this.best)) {
              this.current.append(duration, [{...line, progress:this.sim.length}], true);
              this.best = {duration, track:this.current};
              save(this.sim, this.best);
              improved = true;
            }
          }
        }
        this.count = count;
        this.start = crossing;
        this.current = null;
        if ((previous?.time ?? now) <= crossing + 1e-7) {
          this.current = new Track(1 / 20, ghostLimit);
          this.current.append(0, [{...line, progress:0}]);
        }
      }
      if (c.invalid) this.current = null;
      if (this.current) {
        this.current.append(now - this.start, [{...this.previous.car,
          progress:c.progress - count * this.sim.length}]);
      }
      return improved;
    }

    sample(state) {
      const car = state.cars[0];
      if (!this.best || car.startTime == null) return null;
      const from = this.count === car.lapTimes.length ? this.start :
        car.startTime + car.lapTimes.reduce((a,b) => a + b, 0);
      const t = state.time - from;
      if (t < 0 || t > this.best.duration) return null;
      return this.best.track.sample(t).cars[0];
    }
  }

  class Replay {
    constructor() {
      this.track = new Track(1 / 30, replayLimit);
      this.duration = 0;
      this.done = false;
    }
    record(state) {
      if (this.done || !state || state.cars?.length !== 2 || !Number.isFinite(state.time)) return;
      // The static grid is our t=0 fallback if the launch packet is delayed.
      const time = Math.max(0, state.time);
      if (!this.track.frames.length && time > 0) this.track.append(0, state.cars.map(pose));
      this.track.append(time, state.cars.map(pose));
      this.duration = this.track.frames.at(-1).time;
    }
    finish(state) {
      if (this.done || !state || state.cars?.length !== 2 || !Number.isFinite(state.time) ||
          state.time < this.duration) return;
      if (!this.track.frames.length) this.record(state);
      this.track.append(state.time, state.cars.map(pose), true);
      this.duration = state.time;
      this.done = true;
    }
    sample(seconds) {
      return this.track.sample(Number.isFinite(seconds) ? seconds : 0);
    }
  }

  const api = {Trial, Replay, best:sim => load(sim)?.duration ?? null};
  globalThis.KartTape = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
