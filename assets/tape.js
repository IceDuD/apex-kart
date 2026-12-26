// Visual trajectories only. Never feed a recorded kart to Sim.step or the lap clock.
(() => {
  'use strict';
  const fields = ['x','z','angle','progress','offset','steer','roll','vx','vz',
                  'impact','boost','drift','hitX','hitZ','charge'];
  const raceFields = [...fields,'gold','phased','draft','slip'];
  const ghostLimit = 3600, replayLimit = 12000, ghostFileLimit = 1_000_000;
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

  // Race effects belong to replays only. Keep the portable v1 ghost row
  // unchanged so old imports and saved personal bests remain interchangeable.
  function replayPose(c) {
    return {...pose(c), gold:c.gold ?? 0, phased:c.phased ?? 0,
      draft:c.draft ?? 0, slip:c.slip ?? 0};
  }

  function interpolate(a, b, fraction, dt, step, time) {
    if (fraction >= 1) return {...b};
    const out = {...a};
    if (fraction <= 0) return out;
    const elapsed = dt * fraction;
    if (a.phased !== undefined) {
      // Derive the cut from the simulation countdown even when the key
      // press itself occurred between two recorded snapshots.
      if (b.phased > a.phased && globalThis.Sim.phaseDuration - b.phased >= dt - elapsed)
        return {...b, phased:Math.min(globalThis.Sim.phaseDuration, b.phased + dt - elapsed)};
      out.phased = Math.max(0, a.phased - elapsed);
      out.gold = Math.max(0, a.gold - elapsed);
      out.boost = Math.max(0, a.boost - elapsed);
      out.slip = Math.max(0, a.slip - elapsed);
      // A burst is an edge, not a fade. Recover its start from the next
      // snapshot's countdown, even when the activation frame was dropped.
      if (b.slip > 0) {
        const remaining = b.slip + (dt - elapsed);
        if (remaining <= globalThis.Sim.slipDuration + 1e-9) {
          out.draft = 0;
          out.slip = Math.min(globalThis.Sim.slipDuration, remaining);
        } else if (a.draft > 0) {
          out.draft = Math.min(globalThis.Sim.draftDuration, a.draft + elapsed);
        }
      } else if (b.draft > 0) {
        out.draft = Math.max(0, b.draft - (dt - elapsed));
      }
    }
    // Hold just this kart through a reset, or an implausible jump. With a missing
    // stretch of snapshots, cut to the next shot rather than driving through walls.
    if (b.phased > a.phased || (!a.phased && b.resetHeld && !a.resetHeld) || dt > Math.max(.35, step * 2.5) ||
        Math.hypot(b.x - a.x, b.z - a.z) > 60 * dt + .6) return out;
    for (const k of fields) {
      if (k === 'boost' && a.phased !== undefined) continue;
      if (k === 'charge' && b.charge < a.charge - .5) continue;
      out[k] = a[k] + (b[k] - a[k]) * fraction;
    }
    const d = b.angle - a.angle;
    out.angle = a.angle + Math.atan2(Math.sin(d), Math.cos(d)) * fraction;
    if (b.boost > a.boost && a.phased === undefined) out.boost = a.boost;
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
  const key = sim => 'apex.ghost.v1.' + (sim.shortcut ? sim.recordId : sim.id+'.'+ms(sim.length));
  const temporary = new Map();
  function encode({duration, track}, columns = fields) {
    // Store coordinates in millimetres and angles in milliradians.
    const frames = track.frames.map(({time, cars:[c]}) =>
      [time, ...columns.map(k => Math.round(c[k] * 1000)), +c.gas, +c.brake]);
    return {duration, step:track.step, frames};
  }
  function decode({duration, step, frames}, columns = fields) {
    if (!Number.isFinite(duration) || duration <= 0 ||
        !Number.isFinite(step) || step < (columns === raceFields ? 1/30 : .05) || !Array.isArray(frames) ||
        frames.length < 2 || frames.length > ghostLimit ||
        frames[0]?.[0] !== 0 || frames.at(-1)?.[0] !== duration) return null;
    const track = new Track(step, ghostLimit);
    let previous = -1;
    for (const row of frames) {
      if (!Array.isArray(row) || row.length !== columns.length + 3 ||
          !Number.isFinite(row[0]) || row[0] <= previous ||
          row.slice(1).some(v => !Number.isInteger(v) || Math.abs(v) > 1e7) ||
          ![0,1].includes(row.at(-2)) || ![0,1].includes(row.at(-1))) return null;
      previous = row[0];
      const car = {};
      for (let j = 0; j < columns.length; j++) car[columns[j]] = row[j + 1] / 1000;
      car.gas = !!row.at(-2);
      car.brake = !!row.at(-1);
      track.frames.push({time:row[0], cars:[car]});
    }
    return {duration, track};
  }
  function load(sim) {
    const id = key(sim), memory = temporary.get(id) || null;
    try {
      const raw = localStorage.getItem(id);
      if (!raw || raw.length > 750000) return memory;
      const lap = decode(JSON.parse(raw));
      return lap && faster(lap.duration, memory) ? lap : memory;
    } catch { return memory; }
  }
  function save(sim, lap) {
    const id = key(sim);
    try {
      localStorage.setItem(id, JSON.stringify(encode(lap)));
      temporary.delete(id);
    } catch {
      temporary.set(id, lap);
    }
  }

  // A guest lap is a visual reference and never enters the storage, timing
  // or publishing paths. Only locally recorded laps are offered for export.
  function serializeLap(sim, lap, race = false) {
    return lap && JSON.stringify({format:race ? 'apex-kart-race-lap' : 'apex-kart-ghost', version:1,
      circuit:sim.id, lengthMm:ms(sim.length), ...encode(lap, race ? raceFields : fields)});
  }
  function exportGhost(sim) {
    return serializeLap(sim, load(sim));
  }
  function plausible(sim, {duration, track}, race = false) {
    const {frames, step} = track;
    const start = frames[0].cars[0].progress;
    if (duration < sim.length / 100 || duration > 86400 ||
        !Number.isInteger(Math.log2(step / (race ? 1/30 : .05))) ||
        (race ? step > .5 : (step > .05 && frames.length < ghostLimit / 2)) ||
        (start !== 0 && !(race && start === -5)) ||
        ms(frames.at(-1).cars[0].progress) !== ms(sim.length)) return false;
    let last;
    for (const frame of frames) {
      const c = frame.cars[0], p = sim.at(c.progress, c.offset);
      const fork = sim.shortcutAt(c.progress);
      const lane = fork && c.offset*fork.side;
      if ((fork && lane > 0 ? lane > fork.outer || (lane > sim.width/2 && lane < fork.inner)
                             : Math.abs(c.offset) > sim.width / 2) ||
          Math.hypot(p.x-c.x, p.z-c.z) > .5 ||
          Math.hypot(c.vx,c.vz) > 65 || Math.abs(c.angle) > 4 ||
          Math.abs(c.steer) > 1 || Math.abs(c.drift) > 1 || Math.abs(c.roll) > 1 ||
          c.impact < 0 || c.impact > 1 || Math.hypot(c.hitX,c.hitZ) > 2 ||
          c.charge < 0 || c.charge > sim.boostCapacity || c.boost < 0 || c.boost > duration + 4) return false;
      if (race && (c.gold < 0 || c.gold > c.boost || c.phased < 0 || c.phased > sim.phaseDuration ||
          c.draft < 0 || c.draft > sim.draftDuration || c.slip < 0 || c.slip > sim.slipDuration)) return false;
      if (last) {
        // Race clips retain packet timestamps. Both timing gates may be
        // fractional and the network can miss intermediate snapshots.
        const dt = frame.time - last.time, prev = last.cars[0];
        if ((frame.time !== duration && !(race && last.time === 0) && dt < step - 1e-6) ||
            dt > (race ? Math.max(.35, step * 2.5) : step + .018)) return false;
        // A legal reset cuts backwards and returns to the grid lane.
        // Do not grant extra forward travel to a phased kart.
        const reset = race && c.phased > prev.phased && c.phased >= sim.phaseDuration - dt - .001;
        const advance = c.progress - prev.progress;
        if (Math.abs(advance + (reset ? sim.resetDistance : 0)) > 120 * dt + .6 ||
            (!reset && Math.hypot(c.x-prev.x, c.z-prev.z) > 65 * dt + .6)) return false;
      }
      last = frame;
    }
    return true;
  }
  function parseLap(sim, text, allowRace) {
    // The format uses ASCII JSON only, so this also bounds bytes before parsing.
    if (typeof text !== 'string' || text.length > ghostFileLimit || /[^\x00-\x7f]/.test(text))
      throw new Error('invalid');
    let file;
    try { file = JSON.parse(text); } catch { throw new Error('invalid'); }
    const race = allowRace && file?.format === 'apex-kart-race-lap';
    if ((!race && file?.format !== 'apex-kart-ghost') || file.version !== 1 ||
        !Number.isInteger(file.circuit) || !Number.isInteger(file.lengthMm)) throw new Error('invalid');
    if (file.circuit !== sim.id || file.lengthMm !== ms(sim.length)) throw new Error('track');
    const lap = decode(file, race ? raceFields : fields);
    if (!lap || !plausible(sim, lap, race)) throw new Error('invalid');
    return {lap, race};
  }
  function readGhost(sim, text) {
    return parseLap(sim, text, false).lap;
  }
  function readBoardGhost(sim, text) {
    const {lap, race} = parseLap(sim, text, true);
    // Re-encode the allowlisted fields only, including for a portable v1 lap.
    return {...lap, mode:race ? 'race' : 'trial', text:serializeLap(sim, lap, race)};
  }

  // Cut one kart from the recorded race using its own clock. Keep the exact
  // crossing poses and timestamps even for the second player or a late finish.
  function raceGhost(sim, replay, player, lapIndex, car) {
    if (!replay?.done || !Array.isArray(car?.lapTimes) || !Array.isArray(car.invalidLaps) ||
        ![0,1].includes(player) || !Number.isInteger(lapIndex) ||
        lapIndex < 0 || lapIndex >= sim.laps || lapIndex >= car.lapTimes.length ||
        car.invalidLaps.includes(lapIndex + 1)) return null;
    const duration = car.lapTimes[lapIndex];
    const from = car.lapTimes.slice(0,lapIndex).reduce((a,b) => a + b, 0);
    const to = from + duration;
    if (!(duration > 0) || !(to <= replay.duration + 1e-7)) return null;
    const track = new Track(replay.track.step, ghostLimit);
    function gate(time, progress) {
      const c = replay.sample(time).cars[player];
      return {...c, progress};
    }
    track.append(0, [gate(from, lapIndex === 0 ? -5 : 0)]);
    for (const {time,cars} of replay.track.frames) {
      if (time <= from + 1e-7) continue;
      if (time >= to - 1e-7) break;
      const c = cars[player];
      // The first partial interval is shorter than a normal sample.
      track.append(time - from, [{...c, progress:c.progress - lapIndex * sim.length}], track.frames.length === 1);
    }
    track.append(duration, [gate(to, sim.length)], true);
    const lap = {duration, track};
    return plausible(sim, lap, true) ? serializeLap(sim, lap, true) : null;
  }

  class Trial {
    constructor(sim, guest = null) {
      this.sim = sim;
      this.best = load(sim);
      this.guest = guest;
      this.last = null;
    }
    get duration() { return this.best?.duration ?? null; }
    get temporary() { return !!this.best && temporary.get(key(this.sim)) === this.best; }
    lastGhost() { return serializeLap(this.sim, this.last); }

    record(state) {
      const c = state.cars[0], now = state.time;
      const previous = this.previous;
      this.previous = {time:now, car:pose(c)};
      if (c.startTime == null) return false;
      const count = c.lapTimes.length;
      let changed = false;
      if (count !== this.count) {
        // Both ends of a lap share one interpolated pose at the exact timing gate.
        const crossing = c.startTime + c.lapTimes.reduce((a,b) => a + b, 0);
        const dt = previous ? now - previous.time : 0;
        const line = dt > 0 ? interpolate(previous.car, this.previous.car,
          (crossing - previous.time) / dt, dt, .05, crossing) : {...this.previous.car};
        if (this.current && count === this.count + 1 && !c.invalidLaps.includes(count)) {
          const duration = c.lapTimes[count - 1];
          this.current.append(duration, [{...line, progress:this.sim.length}], true);
          this.last = {duration, track:this.current};
          if (faster(duration, this.best)) {
            // A faster ghost could have been saved in a different tab since launch.
            const stored = load(this.sim);
            if (stored && faster(stored.duration, this.best)) this.best = stored;
            if (faster(duration, this.best)) {
              this.best = this.last;
              save(this.sim, this.best);
              changed = true;
            }
          }
          // A valid lap can beat the imported target without beating an
          // earlier local best. Use the fastest recorded path in either case.
          if (this.guest && faster(duration, this.guest)) {
            this.guest = null;
            changed = true;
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
      return changed;
    }

    sample(state, extraGhost = this.guest) {
      const car = state.cars[0];
      const lap = extraGhost || this.best;
      if (!lap || car.startTime == null) return null;
      const from = this.count === car.lapTimes.length ? this.start :
        car.startTime + car.lapTimes.reduce((a,b) => a + b, 0);
      const t = state.time - from;
      if (t < 0 || t > lap.duration) return null;
      return lap.track.sample(t).cars[0];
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
      if (!this.track.frames.length && time > 0) this.track.append(0, state.cars.map(replayPose));
      this.track.append(time, state.cars.map(replayPose));
      this.duration = this.track.frames.at(-1).time;
    }
    finish(state) {
      if (this.done || !state || state.cars?.length !== 2 || !Number.isFinite(state.time) ||
          state.time < this.duration) return;
      if (!this.track.frames.length) this.record(state);
      this.track.append(state.time, state.cars.map(replayPose), true);
      this.duration = state.time;
      this.done = true;
    }
    sample(seconds) {
      return this.track.sample(Number.isFinite(seconds) ? seconds : 0);
    }
  }

  const api = {Trial, Replay, exportGhost, readGhost, raceGhost, readBoardGhost, ghostFileLimit,
    best:sim => load(sim)?.duration ?? null};
  globalThis.KartTape = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
