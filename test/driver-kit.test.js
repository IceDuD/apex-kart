'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {crc32,inflateRawSync}=require('node:zlib');
const {contents,destination}=require('../tools/driver-kit.js');
const Sim=require('../assets/sim.js');

// Verify the checked-in download, not an archive regenerated just for the test.
test('the driver ZIP has the four current road tables, one sample and no official models or training tools',()=>{
  const zip=fs.readFileSync(destination);
  const expected=contents();
  assert.deepEqual([...expected.keys()].sort(),[
    'LICENSE.md','README.en.md','README.md','assets/driver-race.js','assets/drivers.js','assets/sim.js','assets/tape.js',
    'docs/APEX-KART-Driver-v0.2.en.md','docs/APEX-KART-Driver-v0.2.md','docs/tyro-AI.kartai.json','evaluate.js',
    'tracks/0.json','tracks/1.json','tracks/2.json','tracks/3.json'
  ]);
  const end=zip.length-22;
  assert.equal(zip.readUInt32LE(end),0x06054b50);
  assert.equal(zip.readUInt16LE(end+10),expected.size);
  let offset=zip.readUInt32LE(end+16);
  while(offset<end){
    assert.equal(zip.readUInt32LE(offset),0x02014b50);
    const size=zip.readUInt16LE(offset+28);
    const name=zip.toString('utf8',offset+46,offset+46+size);
    assert.ok(expected.has(name),name);
    const header=zip.readUInt32LE(offset+42);
    assert.equal(zip.readUInt32LE(header),0x04034b50);
    const start=header+30+size;
    assert.equal(zip.toString('utf8',header+30,start),name);
    const raw=inflateRawSync(zip.subarray(start,start+zip.readUInt32LE(offset+20)));
    assert.doesNotMatch(raw.toString(),/rivals\.js|driver-league|train\.js|rivalInput|externalAI|sim\.bot\(/);
    assert.equal(crc32(raw),zip.readUInt32LE(offset+16));
    assert.equal(raw.length,zip.readUInt32LE(offset+24));
    if(name.startsWith('tracks/')){
      const map=JSON.parse(raw),sim=Sim.forTrack(map.id);
      assert.equal(name,'tracks/'+sim.id+'.json');
      assert.equal(map.recordId,sim.recordId);
      assert.equal(map.rules,sim.rules);
      assert.equal(map.width,sim.width);
      assert.deepEqual(map.shortcut,sim.shortcut);
      assert.equal(map.samples.length,sim.track.length);
      for(const [i,p] of map.samples.entries()){
        const {x,z}=sim.track[i];
        assert.ok(Math.hypot(p.center[0]-x,p.center[1]-sim.height(x,z),p.center[2]-z)<1e-7);
        assert.ok(Math.abs(Math.hypot(p.right[0]-p.left[0],p.right[2]-p.left[2])-sim.width)<1e-7);
        if(p.branch)assert.equal(p.branch.boost,sim.inBoostLane(p.s,p.branch.side*(p.branch.inner+p.branch.outer)/2));
      }
    }else assert.ok(raw.toString()===expected.get(name),name+' changed; run node tools/driver-kit.js');
    expected.delete(name);
    offset+=46+size;
  }
  assert.equal(offset,end);
  assert.equal(expected.size,0);
});

test('both kit languages link to the matching spec and document the same driver and rules',()=>{
  const files=contents(),sample=JSON.parse(files.get('docs/tyro-AI.kartai.json'));
  for(const suffix of ['','.en']){
    const other=suffix?'':'.en';
    const readme='README'+suffix+'.md',spec='docs/APEX-KART-Driver-v0.2'+suffix+'.md';
    const guide=files.get(readme),rules=files.get(spec);
    assert.ok(guide.includes('](README'+other+'.md)'));
    assert.ok(guide.includes(']('+spec+')'));
    assert.ok(rules.includes('](APEX-KART-Driver-v0.2'+other+'.md)'));
    for(const file of [readme,spec]){
      const md=files.get(file);
      assert.ok(md.includes('](https://icedud.github.io/apex-kart/#start)'));
      assert.doesNotMatch(md,/[?&]lang=/);
      for(const [,href] of md.matchAll(/\]\(([^)]+)\)/g)){
        if(href.startsWith('https://')) continue;
        assert.ok(files.has(path.posix.join(path.posix.dirname(file),href)),file+' → '+href);
      }
    }
    assert.deepEqual(JSON.parse(rules.split('```json')[1].split('```')[0]),sample);
    assert.ok(rules.includes('`'+Sim.rules+'`'));
    for(const {id,recordId} of sample.tracks){
      assert.ok(guide.includes('](tracks/'+id+'.json)'));
      assert.ok(rules.includes('| '+id+' | `"'+recordId+'"` |'));
    }
  }
});

test('the offline kit validates, times and races a supplied driver without modifying its strategy',t=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'apex-training-'));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  for(const [name,text] of contents()){
    const file=path.join(temp,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,text);
  }
  function run(...args){
    const result=spawnSync(process.execPath,args,{cwd:temp,encoding:'utf8',timeout:30000});
    assert.equal(result.status,0,result.stderr);
    return result.stdout.trim();
  }
  const file='docs/tyro-AI.kartai.json';
  const before=fs.readFileSync(path.join(temp,file));
  assert.equal(JSON.parse(run('evaluate.js',file,'0','check')).valid,true);
  const results=run('evaluate.js',file,'all','solo').split(/\r?\n/).map(line=>JSON.parse(line));
  assert.deepEqual(results.map(row=>row.track),[0,1,2,3]);
  assert.ok(results.every(row=>row.totalMs>0&&row.bestMs>0));
  const score=JSON.parse(run('evaluate.js'));
  assert.equal(score.name,'tyro-AI');
  assert.equal(score.totalMs,84873);
  const duel=JSON.parse(run('evaluate.js',file,'0','vs'));
  assert.equal(duel.heats.length,2);
  assert.ok(duel.heats.every(row=>row.results.every(s=>s.totalMs>0)));
  assert.deepEqual(fs.readFileSync(path.join(temp,file)),before);
  const localSim=require(path.join(temp,'assets/sim.js'));
  assert.equal(localSim.bot,undefined);
  assert.equal(localSim.basicBot,undefined);
  assert.throws(()=>require(path.join(temp,'assets/driver-race.js')).create(localSim,[4,4],false),/driver/);
});
