// Per-driver qualifying. Free exhibitions never change the standings.
(() => {
  'use strict';
  const race = typeof module !== 'undefined' && module.exports ? require('./driver-race.js') : globalThis.DriverRace;
  const opponents = [0,1,2,3,4];
  const heats = 2 * opponents.length;
  function* qualify(sim, driver) {
    // One standing start, then the same five benchmarks from each side of the grid.
    const solo = yield race.create(sim,[driver],false);
    const score = {...solo.results[0], wins:0, games:0, points:0};
    for (const rival of opponents) {
      for (const seat of [0,1]) {
        const result = yield race.create(sim,seat ? [rival,driver] : [driver,rival],false);
        // All ten heats award points. A mirror match says nothing about
        // beating another driver, so neither grid position affects win rate.
        if (driver!==rival) {
          score.games++;
          if (result.winner===seat) score.wins++;
        }
        if (result.winner===seat) score.points++;
        else if (result.winner===-1) score.points+=.5;
      }
    }
    return score;
  }
  function standings(entries) {
    const sorted = entries.slice().sort((a,b)=>(b.score?.points??-1)-(a.score?.points??-1));
    let rank=0;
    return sorted.map((entry,i)=>{
      if (entry.score && sorted[i-1]?.score?.points!==entry.score.points) rank=i+1;
      return {...entry,rank:entry.score ? rank : null};
    });
  }
  const api={qualify,standings,heats};
  globalThis.DriverLeague=api;
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
})();
