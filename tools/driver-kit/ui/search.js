// Tiny local search. The simulator and file parser are shared with evaluate.js.
// Only the valid three-lap solo time matters. No per-track or action-specific rules.
(() => {
  'use strict';
  const attempts = 64;

  function vary(driver, random = Math.random) {
    const next = structuredClone(driver);
    // Keep the submitted architecture, conditions and sparse connections intact.
    // Pick a non-zero weight or bias uniformly, irrespective of its purpose.
    const entries = [];
    for (const plan of next.plans) for (const layer of plan.layers) {
      for (const row of [...layer.w,layer.b]) {
        for (let i=0; i<row.length; i++) if (row[i]) entries.push([row,i]);
      }
    }
    if (entries.length) {
      const [row,i] = entries[Math.floor(random()*entries.length)];
      const value = row[i] * (1 + (random() - .5) * .32);
      row[i] = Math.max(-100000,Math.min(100000,Number(value.toPrecision(8))));
    }
    return next;
  }

  function run(base, emit, random = Math.random) {
    const K = globalThis.KartDrivers;
    const sim = globalThis.Sim.forTrack(base.tracks[0].id);
    function time(driver) {
      const race = globalThis.DriverRace.create(sim,[driver],false);
      return race.advance(14400).results[0].totalMs;
    }
    let best = K.parse(JSON.stringify(base)), ms = time(best);
    emit({index:0,ms,driver:best});
    for (let index=1; index<=attempts; index++) {
      const candidate = vary(best,random);
      // A file just below the size limit can grow by a few digits.
      if (new TextEncoder().encode(JSON.stringify(candidate)).length<=K.fileLimit) {
        const trial = time(candidate);
        if (trial !== null && (ms === null || trial < ms)) {
          best = candidate;
          ms = trial;
          emit({index,ms,driver:best});
          continue;
        }
      }
      emit({index,ms});
    }
  }

  globalThis.KartLite = {attempts,run,vary};
  if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
    self.onmessage = event => {
      try { run(event.data, result => self.postMessage(result)); }
      catch { self.postMessage({error:true}); }
    };
  }
})();
