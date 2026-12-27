'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Drivers = require('../assets/drivers.js');
const Sim = require('../assets/sim.js');

function layer(rows,cols) {
  return {w:Array.from({length:rows},()=>Array(cols).fill(0)),b:Array(rows).fill(0)};
}
function fixture(inputs=['speed']) {
  return {format:'apex-kart-driver',version:1,name:'tyro-AI',author:'tyro',model:'AI',
    revision:1,rules:Sim.rules,tracks:[0,1,2,3].map(id=>({id,recordId:Sim.forTrack(id).recordId})),
    inputs,plans:[{when:[],layers:[layer(6,inputs.length)]}]};
}
const checked=d=>Drivers.parse(JSON.stringify(d));
function invalid(mutate,pattern) {
  const d=fixture();
  mutate(d,d.plans[0],d.plans[0].layers[0]);
  assert.throws(()=>checked(d),pattern);
}

test('Driver file names retain model spaces, case, punctuation and CJK player names',()=>{
  for (const [author,model] of [['Icedudu','GPT 6.3 Astra'],['车手_01','试跑 (v2)+'],['tyro','AI']]) {
    const name=author+'-'+model, d={...fixture(),name,author,model};
    const file=name+'.kartai.json';
    assert.equal(Drivers.filename(d),file);
    assert.deepEqual(Drivers.parse('\ufeff'+JSON.stringify(d),file),d);
    assert.throws(()=>Drivers.parse(JSON.stringify(d),'old.kartai.json'),e=>e.message.includes(file));
  }
  invalid(d=>d.name='tyro',/name/);
  invalid(d=>delete d.model,/model/);
  for (const author of ['A/B','x'.repeat(17),'','x x',true]) invalid(d=>d.author=author,/author/);
  for (const model of ['','x'.repeat(49),' GPT','A ','<svg>','x\\y','foo\nbar',3]) invalid(d=>d.model=model,/model/);
});

test('Closed, bounded JSON schema rejects executable content, escaped duplicates and invalid versions',()=>{
  const text=JSON.stringify(fixture());
  for (const raw of ['','null','{}','[]','bad JSON','function(){}',
    text.replace('"w":','"\\u0077":[], "w":'),text.replace('"name":','"name":null,"name":'),
    text.replace('"author":','"__proto__":{},"author":'),
    text.replace('"version":1','"version":"1"'),text.replace('"b":[0','"b":[1e999')]) {
    assert.throws(()=>Drivers.parse(raw));
  }
  const padded=text.padEnd(Drivers.fileLimit,' ');
  assert.deepEqual(Drivers.parse(padded),fixture());
  assert.throws(()=>Drivers.parse(padded+' '),/1 MiB/);
  assert.throws(()=>Drivers.parse(padded.replaceAll('tyro','车手')),/1 MiB/);
  invalid(d=>d.script='alert(1)');
  invalid((d,p,w)=>w.official=true);
  invalid(d=>d.format='apex-kart-ghost');
  invalid(d=>d.version=2);
  for (const r of [0,1.1,2147483648,'1']) invalid(d=>d.revision=r,/revision/);
});

test('Track versions must match; unknown IDs never fall back to Coast',()=>{
  invalid(d=>d.rules='old',/rules/);
  invalid(d=>d.tracks=[],/tracks/);
  invalid(d=>d.tracks[1]=d.tracks[0],/tracks/);
  for (const id of [-1,'0',4,1.5]) invalid(d=>d.tracks[0].id=id,/tracks/);
  invalid(d=>d.tracks[3].recordId='3',/recordId/);
  const d=fixture();
  d.tracks=[d.tracks[1]];
  assert.ok(Drivers.supports(checked(d),Sim.forTrack(1)));
  assert.ok(!Drivers.supports(d,Sim));
  assert.ok(!Drivers.supports(d,{...Sim.forTrack(1),rules:'old'}));
  assert.ok(!Drivers.supports(d,{...Sim.forTrack(1),recordId:'old'}));
  assert.throws(()=>Drivers.input(d,Sim,Sim.create(),0),/tracks/);
});

test('Reject invalid sensors, ranges, fallback placement and oversized or malformed networks',()=>{
  for (const inputs of [[],['speed','speed'],['boostPresses'],['constructor'],['__proto__'],[['rival']]])
    invalid(d=>d.inputs=inputs,/inputs/);
  invalid(d=>d.plans=[]);
  invalid((d,p)=>d.plans=Array(17).fill(p));
  invalid((d,p)=>d.plans.unshift(p),/when/);
  invalid((d,p)=>p.when=[['speed',0,1]],/when/);
  for (const when of [[['otherInput',0,1]],[['speed',2,1]],[['speed',0,100001]],
    [['gap',0,null]],[['gap',1]],Array(9).fill(['speed',0,1])])
    invalid((d,p)=>d.plans.unshift({...p,when}),/when/);
  invalid((d,p)=>p.layers=[]);
  invalid((d,p)=>p.layers.unshift(layer(65,1)));
  invalid((d,p)=>p.layers.unshift(...Array(4).fill(layer(1,1))));
  invalid((d,p,m)=>m.b.pop(),/\.b/);
  invalid((d,p,m)=>m.w.push([0]),/\.w/);
  invalid((d,p,m)=>m.w[2]=[0,0],/plans\[0\]\.layers\[0\]\.w\[2\]/);
  invalid((d,p,m)=>m.w[0][0]=-100001);
  invalid((d,p,m)=>m.b[2]='1');
  invalid((d,p)=>{
    p.layers=[layer(64,1),layer(64,64),layer(64,64),layer(6,64)];
    d.plans=[...Array(3).fill({...p,when:[['lap',1,2]]}),p];
  },/32768/);
});

test('First inclusive condition wins, ReLU only on hidden layers, no edits to either kart',()=>{
  const d=fixture(['speed','offset']), state=Sim.create();
  const output=layer(6,2);
  output.w[0]=[1,-1]; output.b=[0,1,-1,0,1,0];
  d.plans.unshift({when:[['gap',-4,14],['rival',1,1]],layers:[
    {w:[[0,1],[.5,0]],b:[0,-1]},output
  ]},{when:[['rival',1,1]],layers:[{...layer(6,2),b:[2,0,0,1,0,1]}]});
  const bot=checked(d), original=structuredClone(bot);
  state.cars[0].vx=3;
  for (const gap of [-4,14]) {
    state.cars[1].progress=state.cars[0].progress+gap;
    const before=structuredClone(state);
    assert.deepEqual(Drivers.input(bot,Sim,state,0),
      {steer:-.5,gas:true,brake:false,drift:false,boost:true,reset:false});
    assert.deepEqual(state,before);
  }
  assert.equal(Drivers.input(bot,Sim,state,1).steer,1);
  state.cars[1].progress+=.001;
  assert.deepEqual(Drivers.input(bot,Sim,state,0),
    {steer:1,gas:false,brake:false,drift:true,boost:false,reset:true});
  state.cars[1].finish=0;
  assert.equal(Drivers.input(bot,Sim,state,0).steer,0);
  assert.deepEqual(bot,original);
  state.cars[0].vx=Infinity;
  assert.throws(()=>Drivers.input(bot,Sim,state,0),/speed/);
});

test('The racing reference frame distinguishes lapped, finished, absent and strip rivals',()=>{
  const sim=Sim.forTrack(2), state=sim.create(), [c,r]=state.cars;
  function read(name) {
    const d=fixture([name]);
    d.plans[0].layers[0].w[0]=[.0001];
    return Drivers.input(checked(d),sim,state,0).steer*10000;
  }
  function near(name,value) {
    assert.ok(Math.abs(read(name)-value)<1e-9,name);
  }
  near('s',sim.length-5);
  near('stripSide',-1);
  near('heading',0);
  assert.ok(read('aim18')>0);
  r.progress=sim.length-8;
  near('gap',sim.length-3);
  near('nearGap',-3);
  r.progress=650;
  r.offset=sim.shortcutAt(650).center;
  r.phased=.1;
  near('rivalStrip',1);
  near('rivalPhased',1);
  near('strip',0);
  r.finish=100;
  for (const n of ['rival','gap','nearGap','rivalOffset','rivalSpeed','rivalPhased','rivalStrip']) near(n,0);
  state.cars.pop();
  near('rival',0);
  near('gap',0);
  c.angle=-.2;
  near('heading',.2);
});

test('A file-driven kart finishes under the regular simulation, including drifting and nitro',()=>{
  const d=fixture(['aim18','speed','stuck','bend24','charge']);
  d.plans[0].layers=[{
    w:[[2.6,0,0,0,0],[0,-1,0,-14,0],[0,1,0,14,0],[0,0,0,1,0],[0,0,0,0,1],[0,0,1,0,0]],
    b:[0,41,-44,-.29,-1,-1.6]
  }];
  const bot=checked(d), state=Sim.create();
  state.cars.pop();
  let boosted=false, drifted=false;
  const c=state.cars[0];
  while (state.time<120 && c.finish===null) {
    Sim.step(state,[Drivers.input(bot,Sim,state,0)],1/60);
    boosted ||= c.boost>0;
    drifted ||= Math.abs(c.drift)>.1;
  }
  assert.ok(c.finish>80 && c.finish<90 && boosted && drifted);
  assert.equal(c.splits.length,9);
});
