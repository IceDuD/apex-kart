// Build with Node >=22.6. Released files must work offline without npm.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {crc32,deflateRawSync} = require('node:zlib');
const Sim = require('../assets/sim.js');

const root = path.resolve(__dirname,'..');
const destination = path.join(root,'assets/APEX-KART-Driver-Kit.zip');
const names = ['蔚蓝海岸','赤岩峡谷','雪峰环线','霓虹夜城'];
const locales = ['en','zh-Hans','zh-Hant','ja','ko','es','pt-BR'];
const read = file => fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n');

// Inline only the same public runtime that ships in this archive. Opening
// START.html from disk must not require a server or fetch local resources.
function trainer(files) {
  const ui = name => read('tools/driver-kit/ui/'+name);
  const strings = Object.fromEntries(locales.map(code=>[code,JSON.parse(ui(code+'.json'))]));
  const sample = JSON.parse(files.get('docs/tyro-AI.kartai.json'));
  const scripts = ['sim','drivers','driver-race'].map(name=>files.get('assets/'+name+'.js'));
  const runtime = [...scripts,ui('search.js')].join('\n');
  const resources = JSON.stringify({sample,strings}).replaceAll('<','\\u003c');
  return ui('page.html').replace('/* STYLE */',()=>ui('style.css'))
    .replace('/* SIMULATOR */',()=>runtime)
    .replace('/* RESOURCES */',()=>resources)
    .replace('/* UI */',()=>ui('app.js'));
}

// Export every knot in the simulator's own road table. Each sample gives
// the main carriageway and, within a fork, the extra channel and dividers.
function circuit(sim) {
  const {id,recordId,rules,length,width,spacing,laps,cuts,shortcut} = sim;
  const grid = sim.create().cars.map(({x,z,angle,offset,progress})=>({x,z,angle,offset,progress}));
  const samples = sim.track.map(({x,z,angle},i)=>{
    const s = i*spacing, branch = sim.shortcutAt(s);
    const xyz = offset=>{
      const {x,z} = sim.at(s,offset);
      return [x,sim.height(x,z),z];
    };
    const point = {s,center:[x,sim.height(x,z),z],angle,left:xyz(-width/2),right:xyz(width/2)};
    if (branch) {
      const {side,inner,outer,center} = branch;
      point.branch = {...branch, insideEdge:xyz(side*inner), outsideEdge:xyz(side*outer),
        guide:xyz(center), boost:sim.inBoostLane(s,side*(inner+outer)/2)};
    }
    return point;
  });
  return {id,name:names[id],recordId,rules,length,width,spacing,laps,cuts,grid,shortcut,samples};
}

function contents() {
  const files = new Map();
  function include(file,src=file) {
    files.set(file,read(src));
  }
  // Explicit list only; do not include user imports, race logs or local config.
  for (const code of locales) {
    const file=code==='zh-Hans'?'README.md':'README.'+code+'.md';
    include(file,'tools/driver-kit/'+file);
  }
  include('evaluate.js','tools/driver-kit/evaluate.js');
  for (const file of ['LICENSE.md','docs/APEX-KART-Driver-v0.2.md','docs/APEX-KART-Driver-v0.2.en.md',
    'docs/tyro-AI.kartai.json']) include(file);
  for (const name of ['sim','drivers','driver-race','tape']) include('assets/'+name+'.js');
  // Keep the race physics, including post-finish coasting, but do not
  // distribute the official opponent module or expose any bot selection.
  const physics=files.get('assets/sim.js')
    .replace(/  let externalAI;[\s\S]*?(?=  function forTrack\()/,'')
    .replace(/  function bot\(state,index,level=1\)[\s\S]*?(?=  const sim=\{)/,'')
    .replace('createSector,basicBot,bot,step','createSector,step');
  const race=files.get('assets/driver-race.js')
    .replace(/    if \(Number\.isInteger\(entry\)[^\n]*\n      return state => sim\.bot[^\n]*\n/,'');
  if(/rivals\.js|rivalInput|externalAI|\bbot\b|,basicBot,/.test(physics+race))
    throw Error('Review simulator dependencies before distributing the kit.');
  files.set('assets/sim.js',physics);
  files.set('assets/driver-race.js',race);
  files.set('START.html', trainer(files));
  for (const id of names.keys()) files.set('tracks/'+id+'.json',JSON.stringify(circuit(Sim.forTrack(id)))+'\n');
  return files;
}

// Small, reproducible ZIP32 archive. Fixed timestamps, UTF-8 names and
// deflated entries, no host paths, no extra metadata or executable bits.
function build() {
  const entries=[],directory=[];
  let position=0;
  for(const [filename,text] of contents()){
    const file=Buffer.from(filename),source=Buffer.from(text),data=deflateRawSync(source,{level:9});
    const local=Buffer.alloc(30),central=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(0x800,6);
    local.writeUInt16LE(8,8);
    local.writeUInt16LE(0x21,12); // 1980-01-01
    local.writeUInt32LE(crc32(source),14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(source.length,22);
    local.writeUInt16LE(file.length,26);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20,4);
    local.copy(central,6,4);
    central.writeUInt32LE(position,42);
    entries.push(local,file,data);
    directory.push(central,file);
    position+=local.length+file.length+data.length;
  }
  const end=Buffer.alloc(22),index=Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length/2,8);
  end.writeUInt16LE(directory.length/2,10);
  end.writeUInt32LE(index.length,12);
  end.writeUInt32LE(position,16);
  return Buffer.concat([...entries,index,end]);
}

if (require.main===module) {
  const archive=build();
  fs.writeFileSync(destination,archive);
  console.log(path.basename(destination),archive.length,'bytes');
}
module.exports={contents,destination};
