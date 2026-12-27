// Read-only format check and timed runs. No training or model updates.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const Sim = require('./assets/sim.js');
const Drivers = require('./assets/drivers.js');
const Race = require('./assets/driver-race.js');
const sample=path.join(__dirname,'docs/tyro-AI.kartai.json');

function read(file){
  if (fs.statSync(file).size>Drivers.fileLimit) throw Error('Driver files cannot exceed 1 MiB. / 车手文件不能超过 1 MiB');
  return Drivers.parse(fs.readFileSync(file,'utf8'),path.basename(file));
}

function evaluate(sim,driver,mode) {
  if (!Drivers.supports(driver,sim)) throw Error('Unsupported circuit / 车手不支持赛道 '+sim.id);
  if (mode==='check') return {valid:true};
  if (mode==='solo') return Race.create(sim,[driver],false).advance(14400).results[0];
  if (mode==='vs') {
    const opponent=read(sample);
    return {heats:[0,1].map(seat=>{
      const grid=seat ? [opponent,driver] : [driver,opponent];
      const {winner,results}=Race.create(sim,grid,false).advance(14400);
      return {seat,winner,results};
    })};
  }
  throw Error('Choose solo, check or vs. / 可选模式为 solo、check 或 vs');
}

function main([file=sample,track,mode='solo',...extra]) {
  if (extra.length) throw Error('Usage: node evaluate.js "driver file" [track] [mode] / 用法：node evaluate.js "车手文件" [赛道] [评测模式]');
  const driver=read(file);
  if (track===undefined) track=String(driver.tracks[0].id);
  if (!/^(all|[0-3])$/.test(track)) throw Error('Choose 0 through 3 or all. / 赛道编号可选 0 至 3，或 all');
  const ids=track==='all' ? driver.tracks.map(t=>t.id) : [Number(track)];
  for (const id of ids) {
    const sim=Sim.forTrack(id);
    const result=evaluate(sim,driver,mode);
    console.log(JSON.stringify({name:driver.name,revision:driver.revision,track:id,recordId:sim.recordId,mode,...result}));
  }
}

try { main(process.argv.slice(2)); }
catch (err) { console.error(err.englishMessage ? err.englishMessage+' / '+err.message : err.message); process.exitCode=1; }
