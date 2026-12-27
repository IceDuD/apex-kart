// Regenerate when changing physics, AI, qualifying rules or the sample.
// This avoids simulating 264 races on a phone simply to open the leaderboard.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const Sim = require('../assets/sim.js');
const drivers = require('../assets/drivers.js');
const league = require('../assets/driver-league.js');
const sample = drivers.parse(fs.readFileSync(path.join(__dirname,'../docs/tyro-AI.kartai.json'),'utf8'),'tyro-AI.kartai.json');
const results={};
for (let i=0;i<4;i++) {
  const sim=Sim.forTrack(i);
  results[sim.recordId]=[0,1,2,3,4,sample].map(entry=>{
    const run=league.qualify(sim,entry);
    let job=run.next();
    while(!job.done) job=run.next(job.value.advance(60*240));
    return job.value;
  });
  console.log(sim.recordId,results[sim.recordId]);
}
const data={rules:Sim.rules,sample,results};
fs.writeFileSync(path.join(__dirname,'../assets/driver-grid.js'),
  '// Generated with node tools/driver-grid.js\nglobalThis.DriverGrid='+JSON.stringify(data)+';\n');
