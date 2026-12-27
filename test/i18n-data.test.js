'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const languages=['en','zh-Hans','zh-Hant','ja','ko','es','pt-BR'];
const scripts=['locale','i18n/site','i18n/race','i18n/boards','i18n/controls',
  'rivals','sim','tape','timing','portable','friends','touch-layout',
  'drivers','driver-grid','driver-race','driver-league','driver-board'].map(name=>{
  const filename=require.resolve('../assets/'+name+'.js');
  return new vm.Script(fs.readFileSync(filename,'utf8'),{filename});
});

// A new page for each language, with no shared JS objects or cached driver
// instances. Only the same-origin storage strings survive the reload.
function reload(data,code){
  data.set('apex.lang',code);
  const localStorage={
    get length(){return data.size},key:i=>Array.from(data.keys())[i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)
  };
  const page={localStorage,navigator:{language:'en'},location:{href:'https://example.test/'},
    URL,TextEncoder,performance,requestAnimationFrame:fn=>setImmediate(fn),
    document:{documentElement:{},getElementById:()=>null},
    Option:class {constructor(text,value){this.text=text;this.value=value}}
  };
  page.window=page;
  vm.createContext(page);
  for(const script of scripts)script.runInContext(page);
  assert.equal(page.kartLang,code);
  return page;
}

// Let the real garage handle file import, qualifying and replay generation.
// The stand-ins only collect the controls it creates.
function garage(page){
  const elements=[];
  function make(tag,cls,textContent){
    const el={tag,cls,textContent,children:[],dataset:{},classList:{add(){},toggle(){}},
      add(item){this.children.push(item)},append(...items){this.children.push(...items)},
      prepend(item){this.children.unshift(item)},replaceChildren(...items){this.children=items},
      setAttribute(){},scrollIntoView(){}};
    elements.push(el);
    return el;
  }
  const button=(cls,text,onclick)=>Object.assign(make('button',cls,text),{onclick});
  let race;
  page.DriverBoard.mount({panel:make(),hero:make(),sim:page.Sim,make,button,icon:()=>make(),
    active:()=>true,clock:String,watch:(output,names)=>{race={output,names}}});
  return {
    status:()=>elements.findLast(el=>el.cls==='aiStatus').textContent,
    id:key=>elements.findLast(el=>el.id===key),
    score:key=>elements.find(el=>el.cls==='aiTable').children.find(row=>
      row.children[0]?.children.some(el=>el.dataset.key===key)).children.slice(1),
    race:()=>race
  };
}

test('a single import keeps its identity, qualifying score and identical duel across seven languages',async()=>{
  const data=new Map(),driver={...require('../docs/tyro-AI.kartai.json'),revision:3,
    author:'涼風_Álex',model:'GPT 6.3 Astra',name:'涼風_Álex-GPT 6.3 Astra'};
  const key=driver.name+'#'+driver.revision;
  const rivals=new Set();
  let score,duel,records;
  for(const code of languages){
    const page=reload(data,code),ui=garage(page);
    const spec=code.startsWith('zh')?'APEX-KART-Driver-v0.2.md':'APEX-KART-Driver-v0.2.en.md';
    assert.equal(ui.id('driverSpec').download,spec);
    if(!score){
      const input=ui.id('driverFile');
      input.files=[{name:driver.name+'.kartai.json',text:async()=>JSON.stringify(driver)}];
      await input.onchange();
      await ui.score(key)[0].onclick();
      score=ui.score(key).map(el=>el.textContent);
      assert.equal(score.length,4);
      assert.ok(Number(score[0])>0 && Number(score[1])>0);
      records=new Map(data);
    }
    const red=ui.id('redDriver');
    assert.deepEqual(red.children.filter(o=>o.value===key).map(o=>o.text),[driver.name+' · r3']);
    red.value=key;
    red.onchange();
    await ui.id('driverWatch').onclick();
    const {names,output}=ui.race();
    assert.equal(names[0],driver.name);
    assert.equal(names[1],page.kartT('觉悟','Awakening'));
    rivals.add(names[1]);
    assert.ok(output.results.every(r=>r.totalMs>0 && r.bestMs>0));
    const splits=output.state.cars.map(car=>car.splits);
    const result=JSON.stringify([output.winner,output.results,splits,output.replay.sample(15)]);
    duel??=result;
    assert.equal(result,duel,code);
    assert.deepEqual(ui.score(key).map(el=>el.textContent),score,code);
    records.set('apex.lang',code);
    assert.deepEqual(data,records,code);
  }
  assert.ok(rivals.size>1,'The official opponent label should change with the language');
});

test('an Alpine trial, friend ghost, nickname and touch layout survive a language change',async()=>{
  const data=new Map(),first=reload(data,'ja');
  const sim=first.Sim.forTrack(2),trial=new first.KartTape.Trial(sim),state=sim.create('trial');
  while(!state.cars[0].lapTimes.length && state.time<150){
    sim.step(state,[sim.bot(state,0)]);
    trial.record(state);
  }
  new first.RaceTiming.Clock(sim.id,true,0).update(state);
  const pb=first.RaceTiming.best(sim.id),ghost=first.KartTape.exportGhost(sim);
  assert.ok(pb?.lap>0 && ghost);
  const nick='青空_한별_Éva',ms=Math.round(pb.lap*1000);
  const file=first.KartPortable.ghostFile({name:nick,track:sim.id,mode:'trial',source:'trial',timeMs:ms,ghost});
  const rows=first.KartPortable.read(file);
  assert.equal((await first.KartFriends.commit(rows)).added,1);
  const numbered=first.KartPortable.ghostFile({...rows[0],seq:1});
  const slower={name:nick,track:sim.id,mode:'trial',source:'trial',timeMs:ms+1000};
  assert.equal((await first.KartFriends.commit([slower])).record.seq,2);
  const board=await first.KartFriends.exportAll();
  const layout={auto:false,controls:{drift:{scale:112,angle:-15,x:0.81,y:0.74}}};
  assert.ok(first.TouchLayout.save(first.localStorage,layout));
  for(const code of languages){
    const page=reload(data,code),track=page.Sim.forTrack(sim.id);
    const {KartFriends:friends,KartPortable:portable,KartTape:tape}=page;
    assert.equal(JSON.stringify(page.RaceTiming.best(track.id)),JSON.stringify(pb),code);
    assert.equal(tape.exportGhost(track),ghost,code);
    const {records}=await friends.profile(nick);
    assert.deepEqual(Array.from(records,r=>[r.name,r.seq,r.timeMs,r.rank,r.hasGhost]),
      [[nick,1,ms,1,true],[nick,2,ms+1000,2,false]],code);
    const [row]=records;
    assert.equal(row.name,nick);
    assert.equal(row.timeMs,ms);
    assert.equal(row.rank,1);
    const replay=await friends.replay(row.id);
    assert.equal(Math.round(tape.readGhost(track,replay).duration*1000),ms);
    assert.equal(replay,rows[0].ghost,code);
    const restored=portable.read(board);
    assert.equal(portable.ghostFile(restored[0]),numbered,code);
    assert.deepEqual({...restored[1]},{...slower,seq:2},code);
    assert.equal((await friends.commit(portable.read(file))).skipped,1);
    assert.equal((await friends.commit(portable.read(numbered))).skipped,1);
    assert.equal(await friends.exportAll(),board,code);
    assert.deepEqual(JSON.parse(JSON.stringify(page.TouchLayout.load(page.localStorage))),layout);
  }
});

test('invalid AI imports show localized diagnostics and preserve the original identifiers',async()=>{
  const sample=require('../docs/tyro-AI.kartai.json');
  const diagnostics=new Set();
  for(const code of languages){
    const page=reload(new Map(),code),ui=garage(page);
    const input=ui.id('driverFile');
    const name='風速_Álex-GPT 6.3 Astra.kartai.json';
    async function reject(text){
      input.files=[{name,text:async()=>text}];
      await input.onchange();
      const msg=ui.status();
      assert.ok(msg.startsWith(name+' · '),code+' '+msg);
      assert.doesNotMatch(msg,/\{(?:n|name|file|actual)\}/);
      return msg;
    }
    const invalid=await reject('{');
    diagnostics.add(invalid);
    const count=await reject(JSON.stringify({...sample,author:'風速_Álex',model:'GPT 6.3 Astra',name:'風速_Álex-GPT 6.3 Astra',tracks:[]}));
    assert.ok(count.includes('tracks')&&count.includes('1–4')&&count.includes('0'),count);
    const file=await reject(JSON.stringify(sample));
    assert.ok(file.includes('tyro-AI.kartai.json'));
    const identity=await reject(JSON.stringify({...sample,author:'風速_Álex'}));
    assert.ok(identity.includes('風速_Álex-AI'));
    if(!['en','zh-Hans'].includes(code)){
      for(const message of [count,file,identity])assert.doesNotMatch(message,/Expected |Name the file |车手名应为|请将文件命名为/);
    }
  }
  assert.equal(diagnostics.size,7);
});
