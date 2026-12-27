// AI exhibitions and timed runs are isolated from the player's session.
// The caller schedules batches. Physics and decisions never use wall time.
(() => {
  'use strict';
  const hz = 60, seconds = 240, limit = hz * seconds;
  const ms = value => Math.round(value * 1000);
  function score(car, laps) {
    const valid = t => Number.isFinite(t) && t > 0 && t <= seconds;
    if (!valid(car.finish) || car.splits.length !== laps * 3 || !car.splits.every(valid) ||
        car.lapTimes.length !== laps || !car.lapTimes.every(valid) || car.invalidLaps.length)
      return {totalMs:null, bestMs:null};
    return {totalMs:ms(car.finish), bestMs:ms(Math.min(...car.lapTimes.slice(1)))};
  }

  function winner(results) {
    const a = results[0].totalMs, b = results[1]?.totalMs ?? null;
    if (a === null) return b === null ? -2 : 1;
    if (b === null) return 0;
    return a === b ? -1 : a < b ? 0 : 1;
  }

  // Imported drivers are parsed data, never callbacks supplied by a player.
  function controller(sim, entry, seat) {
    if (Number.isInteger(entry) && entry >= 0 && entry <= 4)
      return state => sim.bot(state, seat, entry);
    if (!entry || typeof entry !== 'object') throw Error('driver');
    const drivers = globalThis.KartDrivers || require('./drivers.js');
    if (!drivers.supports(entry, sim)) throw Error('track');
    return state => drivers.input(entry, sim, state, seat);
  }

  function create(sim, entrants, record = true) {
    if (!Array.isArray(entrants) || ![1, 2].includes(entrants.length)) throw Error('entrants');
    const controls = Array.from(entrants, (entry, i) => controller(sim, entry, i));
    // Keep the standing start and finish gates for solo runs. The game's
    // free practice mode has a rolling clock and deliberately never finishes.
    const state = sim.create();
    state.cars.length = controls.length;
    state.time = 0;
    // Replay is a two-kart tape. Do not open a Trial here, which would
    // replace the player's personal best when an AI sets a faster lap.
    const replay = record && controls.length === 2
      ? new (globalThis.KartTape || require('./tape.js')).Replay() : null;
    replay?.record(state);
    const inputs = [];
    let tick = 0, outcome = null;

    function advance(ticks = 90) {
      if (!Number.isSafeInteger(ticks) || ticks < 1) throw Error('ticks');
      if (outcome) return outcome;
      const end = Math.min(tick + ticks, limit);
      while (tick < end) {
        // Both controllers read the same pre-step state. After a finish,
        // the simulator coasts that kart and disables its collisions.
        for (let i = 0; i < controls.length; ++i)
          inputs[i] = state.cars[i].finish === null ? controls[i](state) : null;
        sim.step(state, inputs, 1 / hz);
        ++tick;
        if (tick === limit || state.cars.every(car => car.finish !== null)) {
          if (tick === limit) state.time = seconds;
          replay?.finish(state);
          const results = state.cars.map(car => score(car, sim.laps));
          outcome = {state, replay, results, winner:winner(results)};
          return outcome;
        }
        replay?.record(state);
      }
      return null;
    }
    return {advance, get time() { return state.time; }};
  }

  const api = {create};
  globalThis.DriverRace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
