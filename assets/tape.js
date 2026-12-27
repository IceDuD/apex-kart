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
        } else {
          const untilBurst = dt + b.slip - globalThis.Sim.slipDuration;
          out.draft = a.draft + (1 - a.draft) * elapsed / untilBurst;
        }
      } else {
        // Draft is a fraction, with a variable rate and gradual loss off line.
        out.draft = out.slip > 0 ? 0 : a.draft + (b.draft - a.draft) * fraction;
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
    // Check the current cadence before copying cars. Long tapes double their
    // step as they fill, and network samples need not land on fixed ticks.
    due(time) {
      const last = this.frames.at(-1);
      return !last || time - last.time >= this.step - 1e-7;
    }
    append(time, cars, final = false) {
      if (final) {
        const last = this.frames.at(-1);
        if (last && time < last.time) return;
        if (last?.time === time) this.frames.pop();
      } else if (!this.due(time)) return;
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
  function validPose(sim, c, duration, race) {
    const p = sim.at(c.progress, c.offset), fork = sim.shortcutAt(c.progress);
    const lane = fork && c.offset*fork.side;
    if ((fork && lane > 0 ? lane > fork.outer || (lane > sim.width/2 && lane < fork.inner)
                           : Math.abs(c.offset) > sim.width / 2) ||
        Math.hypot(p.x-c.x, p.z-c.z) > .5 ||
        Math.hypot(c.vx,c.vz) > 65 || Math.abs(c.angle) > 4 ||
        Math.abs(c.steer) > 1 || Math.abs(c.drift) > 1 || Math.abs(c.roll) > 1 ||
        c.impact < 0 || c.impact > 1 || Math.hypot(c.hitX,c.hitZ) > 2 ||
        c.charge < 0 || c.charge > sim.boostCapacity || c.boost < 0 || c.boost > duration + 4) return false;
    // Older single-lap race clips used a two-second draft timer. Dual
    // films additionally enforce the normalized charge limit below.
    return !race || (c.gold >= 0 && c.gold <= c.boost && c.phased >= 0 && c.phased <= sim.phaseDuration &&
      c.draft >= 0 && c.draft <= 2 && c.slip >= 0 && c.slip <= sim.slipDuration);
  }
  function validMove(sim, prev, c, dt, race) {
    // A legal reset cuts backwards and returns to the grid lane.
    // Do not grant extra forward travel to a phased kart.
    // Two timestamps and the phase timer are independently rounded to milliseconds.
    const reset = race && c.phased > prev.phased && c.phased >= sim.phaseDuration - dt - .002;
    const advance = c.progress - prev.progress;
    return Math.abs(advance + (reset ? sim.resetDistance : 0)) <= 120 * dt + .6 &&
      (reset || Math.hypot(c.x-prev.x, c.z-prev.z) <= 65 * dt + .6);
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
      const c = frame.cars[0];
      if (!validPose(sim, c, duration, race)) return false;
      if (last) {
        // Race clips retain packet timestamps. Both timing gates may be
        // fractional and the network can miss intermediate snapshots.
        const dt = frame.time - last.time, prev = last.cars[0];
        if ((frame.time !== duration && !(race && last.time === 0) && dt < step - 1e-6) ||
            dt > (race ? Math.max(.35, step * 2.5) : step + .018)) return false;
        if (!validMove(sim, prev, c, dt, race)) return false;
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

  // Only accept an already validated leaderboard tape. The posted driver's
  // clock ends at their finish, even when the film follows the other kart.
  function rivalTarget(sim, tape, row) {
    const race = row.mode === 'race', seat = race ? tape.player : 0;
    const driver = race ? tape.state?.cars[seat] : null;
    const duration = race ? driver?.finish : tape.duration;
    if (row.track !== sim.id || ![0,1].includes(seat) || !Number.isFinite(duration) ||
        duration <= 0 || ms(duration) !== row.timeMs || (!race && row.mode !== 'trial'))
      throw Error('playback');
    return {
      name:row.name, duration, race,
      // Trial.sample reads this reference without copying it into local storage.
      track:tape,
      grid(){
        if (!race) return sim.create('trial');
        const state = sim.create('chase');
        // Grid slots have equal physics. Start beside the recorded driver.
        state.cars = [state.cars[1-seat]];
        state.targetMs = row.timeMs;
        return state;
      },
      car(t) {
        return t > duration ? null : tape.sample(Math.max(0,t)).cars[seat];
      },
      gapAt(i, splits) {
        if (!driver || i < 0 || i >= driver.splits.length || i >= splits.length) return null;
        let a=0,b=0;
        for (let k=0;k<=i;k++) { a+=splits[k]; b+=driver.splits[k]; }
        return (ms(a)-ms(b))/1000;
      }
    };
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
      // Keep the previous tick for crossing interpolation even between samples.
      if (this.current?.due(now - this.start)) {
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
      if (!this.track.due(time)) return;
      this.track.append(time, state.cars.map(replayPose));
      this.duration = time;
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

  // A published race contains two visual tracks on one clock. Keep the
  // local 30 Hz tape intact and downsample only its public copy to ~15 Hz.
  const raceFileLimit = 2_000_000, filmFrames = 6002;
  function filmData(sim, player, duration, cars, frames) {
    return {format:'apex-kart-race',version:1,rules:sim.rules,circuit:sim.id,
      lengthMm:ms(sim.length),player,duration,cars,frames};
  }
  function filmStep(duration) {
    let step = 1 / 15;
    while (duration > step * (filmFrames - 2)) step *= 2;
    return step;
  }
  function filmResult(sim, car, duration) {
    const {finish, splits, lapTimes} = car;
    const valid = v => Number.isFinite(v) && v > 0 && v <= duration;
    if (!Array.isArray(splits) || splits.length > sim.laps * 3 || !splits.every(valid) ||
        !Array.isArray(lapTimes) || lapTimes.length !== Math.floor(splits.length / 3) ||
        !lapTimes.every(valid) || (lapTimes.length === sim.laps ? !valid(finish) : finish !== null))
      throw new Error('invalid');
    let elapsed = 0, lapStart = 0;
    for (let j = 0; j < splits.length; ++j) {
      elapsed += splits[j];
      if (elapsed > duration + 1e-6) throw new Error('invalid');
      if (j % 3 === 2) {
        const lap = lapTimes[Math.floor(j / 3)];
        if (Math.abs(elapsed-lapStart-lap) > 1e-6 || lap < sim.length / 100) throw new Error('invalid');
        lapStart = elapsed;
      }
    }
    if (finish !== null && Math.abs(finish-elapsed) > 1e-6) throw new Error('invalid');
    return {finish, lapTimes, splits};
  }

  function decodeFilm(sim, file) {
    const {duration, player, frames} = file;
    if (file.format !== 'apex-kart-race' || file.version !== 1 || file.rules !== sim.rules ||
        !Number.isFinite(duration) || duration <= 0 || duration > 1600 ||
        ![0,1].includes(player) || !Array.isArray(file.cars) || file.cars.length !== 2 ||
        !file.cars.every(c => c && typeof c === 'object') ||
        !Array.isArray(frames) || frames.length < 2 || frames.length > filmFrames ||
        frames[0]?.[0] !== 0 || frames.at(-1)?.[0] !== ms(duration)) throw new Error('invalid');
    if (file.circuit !== sim.id || file.lengthMm !== ms(sim.length)) throw new Error('track');
    const results = file.cars.map(c => filmResult(sim, c, duration));
    const finish = results[player].finish, other = results[1-player].finish;
    if (finish === null || duration > (other === null ? finish + 241 : Math.max(finish,other) + .5))
      throw new Error('invalid');

    const step = filmStep(duration), track = new Track(step, filmFrames);
    const grid = sim.create().cars;
    const gates = results.map(({splits}) => {
      let t = 0;
      return splits.map((v, j) => ({time:t+=v, at:Math.floor(j/3)*sim.length + sim.cuts[j%3]}));
    });
    const passed = [0,0];
    for (let n=0; n<frames.length; n++) {
      const row = frames[n], last = track.frames.at(-1);
      const final = n === frames.length-1;
      if (!Array.isArray(row) || row.length !== 1 + 2*(raceFields.length+1) ||
          !row.every(v => Number.isInteger(v) && Math.abs(v) < 1e8)) throw new Error('invalid');
      const time = final ? duration : row[0]/1000;
      const dt = time - (last?.time ?? 0);
      if (last && (dt <= 0 || (!final && dt < step-.0011) || dt > Math.max(.45,step*2.5)))
        throw new Error('invalid');
      const cars = [];
      let cursor = 1;
      for (let i=0; i<2; ++i) {
        const c = {};
        for (const key of raceFields) c[key] = row[cursor++]/1000;
        const flags = row[cursor++], prev = last?.cars[i];
        if (flags < 0 || flags > 3 || !validPose(sim,c,duration,true) || c.draft > 1 ||
            (prev ? !validMove(sim,prev,c,dt,true)
                  : c.progress !== grid[i].progress || c.offset !== grid[i].offset || c.vx || c.vz))
          throw new Error('invalid');
        c.gas = !!(flags & 1);
        c.brake = !!(flags & 2);
        // Bind the reported times to the actual laps, including the second
        // car's partial race if it timed out. Allow a reset just past a gate.
        const gate = gates[i][passed[i]];
        if (gate && time + 1e-6 >= gate.time) {
          const reset = prev && c.phased > prev.phased ? sim.resetDistance : 0;
          if (!prev || Math.abs(gate.at-prev.progress) > (gate.time-last.time)*125 + 1 ||
              Math.abs(c.progress+reset-gate.at) > (time-gate.time)*125 + 1) throw new Error('invalid');
          passed[i]++;
        }
        const next = gates[i][passed[i]];
        const nextLine = Math.floor(passed[i]/3)*sim.length + sim.cuts[passed[i]%3];
        if (passed[i] < sim.laps*3 && c.progress > (next?.at ?? nextLine) + .1) throw new Error('invalid');
        c.finish = passed[i] === sim.laps*3 ? results[i].finish : null;
        c.lap = Math.min(sim.laps, 1 + Math.floor(passed[i]/3));
        cars.push(c);
      }
      track.frames.push({time,cars});
    }
    if (results.some((r,i) => passed[i] !== r.splits.length)) throw new Error('invalid');
    // Rebuild the envelope from whitelisted fields. Dense numeric rows
    // cannot carry account details, arbitrary strings or room metadata.
    const text = JSON.stringify(filmData(sim,player,duration,results,frames));
    if (text.length > raceFileLimit) throw new Error('invalid');
    const cars = results.map((r,i) => ({...track.frames.at(-1).cars[i],...r,startTime:0,invalidLaps:[]}));
    return {duration,player,track,state:{time:duration,cars},text};
  }

  function raceFilm(sim, replay, player, state) {
    if (!replay?.done || !Array.isArray(replay.track?.frames) || ![0,1].includes(player) ||
        state?.cars?.length !== 2 || !Number.isFinite(state.cars[player]?.finish) ||
        state.cars[player].invalidLaps?.length || !Number.isFinite(replay.duration) ||
        replay.duration !== state.time || replay.duration > 1600) return null;
    try {
      const step = filmStep(replay.duration), frames = [];
      let previous = -Infinity;
      for (const {time,cars} of replay.track.frames) {
        if (time-previous < step - 1e-7 && time !== replay.duration) continue;
        const row = [ms(time)];
        for (const c of cars) {
          for (const key of raceFields) row.push(ms(c[key]));
          row.push(+c.gas + 2*c.brake);
        }
        frames.push(row);
        previous = time;
      }
      return decodeFilm(sim,filmData(sim,player,replay.duration,state.cars,frames)).text;
    } catch { return null; }
  }
  function readRaceFilm(sim, text) {
    if (typeof text !== 'string' || text.length > raceFileLimit || /[^\x00-\x7f]/.test(text))
      throw new Error('invalid');
    let file;
    try { file = JSON.parse(text); } catch { throw new Error('invalid'); }
    if (!file) throw new Error('invalid');
    return decodeFilm(sim,file);
  }

  const api = {Trial, Replay, rivalTarget, exportGhost, readGhost, raceGhost, readBoardGhost, ghostFileLimit,
    raceFilm, readRaceFilm, raceFileLimit,
    best:sim => load(sim)?.duration ?? null};
  globalThis.KartTape = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
