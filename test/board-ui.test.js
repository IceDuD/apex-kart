'use strict';
// Exercise the browser scripts together without starting a host or a renderer.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Sim = require('../assets/sim.js');
const Tape = require('../assets/tape.js');
const Portable = require('../assets/portable.js');

function browser(data = new Map(), navigator = {}) {
  const downloads = [];
  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.dataset = {};
      this.classList = {toggle(){},add(){}};
      this.selectedIndex = 0;
    }
    append(...items) { for (const item of items) { item.parent=this; this.children.push(item); } }
    prepend(item) { this.children.unshift(item); }
    get firstChild() { return this.children[0]??null; }
    get isConnected() { return this===body || !!(this.parent?.children.includes(this)&&this.parent.isConnected); }
    add(item) { this.append(item); }
    replaceChildren(...items) { this.children=[]; this.append(...items); }
    replaceWith(item) { item.parent=this.parent; this.parent.children[this.parent.children.indexOf(this)]=item; }
    remove() { this.parent.children=this.parent.children.filter(c=>c!==this); }
    setAttribute() {}
    focus() {}
    scrollIntoView() {}
    addEventListener() {}
    querySelector(selector) {
      return find(this,n=>n.className?.split(' ').includes(selector.slice(1)));
    }
    querySelectorAll(selector) {
      const items=[];
      find(this,n=>{if(n.className?.split(' ').includes(selector.slice(1)))items.push(n)});
      return items;
    }
    showModal() { this.open=true; }
    close() { this.open=false; }
    click() {
      if (this.tag==='a') downloads.push({file:this.href,name:this.download});
      else return this.onclick?.();
    }
  }
  const body = new Element('body');
  function find(node,match) {
    if (match(node)) return node;
    for (const child of node.children) {
      const result=find(child,match);
      if (result) return result;
    }
  }
  const byId=id=>find(body,n=>n.id===id);
  const byClass=name=>find(body,n=>n.className===name);
  const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
  for (const [,id] of html.matchAll(/id="(leaderboard|board[A-Z]\w*)"/g))
    body.append(Object.assign(new Element('div'),{id}));
  const context=vm.createContext({
    navigator:{language:'zh-CN',...navigator},Sim,KartTape:Tape,RaceTiming:{time:x=>String(x),best:()=>null},
    TextEncoder,performance,requestAnimationFrame:fn=>setImmediate(fn),
    localStorage:{get length(){return data.size},key:i=>Array.from(data.keys())[i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    location:{protocol:'file:',hostname:'',href:'file:///index.html'},document:{body,documentElement:{},getElementById:byId,
      createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t)},
    Option:Element,Blob,URL:class extends URL { static createObjectURL(b){return b} },setTimeout(){}
  });
  context.window=context;
  for (const name of ['locale','i18n/boards','portable','friends','drivers','driver-race','driver-league','driver-grid','driver-board','board']) {
    const file=require.resolve('../assets/'+name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  let playback,challenge;
  const board=context.KartBoard;
  board.init(['Coast','Canyon','Alpine','City'].map(name=>[name,'',name.toLowerCase()]),(sim,tape,row,resume)=>{playback={tape,row,resume};},
    (sim,tape,row,resume)=>{challenge={target:Tape.rivalTarget(sim,tape,row),resume};});
  async function preview(...files) {
    const input=byId('boardFile');
    input.files=files;
    await input.onchange();
    assert.equal(byId('boardMsg').textContent,'');
    assert.ok(byId('boardConfirm'));
  }
  return {board,downloads,byId,byClass,preview,playback:()=>playback,challenge:()=>challenge,data,
    button:label=>find(body,n=>n.tag==='button'&&n.textContent===label)};
}

test('the AI tab opens on Extreme vs Awakening and returns without posting a player score',async()=>{
  const ui=browser();
  await ui.board.show(Sim,'race');
  assert.equal(ui.byId('driverWatch'),undefined);
  await ui.button('AI 车手').click();
  assert.equal(ui.byId('boardImport'),undefined);
  assert.equal(ui.byClass('aiTable').querySelectorAll('.aiName').length,6);
  await ui.byId('driverWatch').click();
  assert.deepEqual([...ui.playback().row.driverNames],['极限','觉悟']);
  assert.equal(ui.playback().tape.sample(1).cars.length,2);
  assert.equal(ui.byId('leaderboard').open,false);
  ui.playback().resume();
  assert.equal(ui.byId('leaderboard').open,true);
  await ui.byClass('aiSwap').click();
  await ui.byId('driverWatch').click();
  assert.deepEqual([...ui.playback().row.driverNames],['觉悟','极限']);
  ui.playback().resume();
  assert.equal(ui.data.size,0);
  const pending=ui.byId('driverWatch').click();
  await ui.button('计时榜').click();
  await pending;
  assert.ok(ui.byId('boardImport'));
  assert.equal(ui.byId('leaderboard').open,true);
});

test('phones and tablets can watch, swap and inspect drivers without file or qualifying controls',async()=>{
  for(const nav of [{userAgent:'iPhone Mobile'},{platform:'MacIntel',maxTouchPoints:5,userAgent:'Macintosh'},
                    {userAgent:'Linux Android 15'},{userAgentData:{mobile:true}}]){
    const ui=browser(new Map(),nav);
    await ui.board.show(Sim,'race');
    const file=ui.byId('boardFile');
    file.files=[{name:'Test-AI.kartai.json'}];
    await file.onchange();
    assert.match(ui.byId('boardMsg').textContent,/电脑端/);
    await ui.button('AI 车手').click();
    for(const id of ['driverFile','driverImport','driverSpec','driverKit','boardImport'])
      assert.equal(ui.byId(id),undefined);
    assert.match(ui.byClass('aiDesktopHint').textContent,/电脑.*训练/);
    await ui.button('比赛规则').click();
    assert.equal(ui.byId('driverGuide').hidden,false);
    assert.equal(ui.button('单独下载 tyro-AI 示例'),undefined);
    const names=ui.byClass('aiTable').querySelectorAll('.aiName');
    assert.equal(names.length,6);
    await names.find(n=>n.title==='tyro-AI').click();
    for(const label of ['重新评测','导出车手','移除','参加积分赛'])assert.equal(ui.button(label),undefined);
    await ui.button('选为红车').click();
    await ui.byClass('aiSwap').click();
    await ui.byId('driverWatch').click();
    const {row,tape,resume}=ui.playback();
    assert.equal(row.watchOnly,true);
    assert.deepEqual([...row.driverNames],['觉悟','tyro-AI']);
    assert.ok(tape.state.cars.every(c=>c.lapTimes.length===3));
    resume();
    assert.equal(ui.data.size,0);
    assert.equal(ui.downloads.length,0);
    await ui.button('计时榜').click();
    assert.ok(ui.byId('boardImport'));
  }
});

test('desktop touchscreens keep the full driver garage',async()=>{
  const ui=browser(new Map(),{userAgent:'Windows NT',maxTouchPoints:10});
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  for(const id of ['driverImport','driverFile','driverSpec','driverKit'])assert.ok(ui.byId(id));
  await ui.byId('driverWatch').click();
  assert.equal(ui.playback().row.watchOnly,false);
});

test('mirror races work from both pickers, expose the rules and keep player and driver scores unchanged',async()=>{
  const key='apex.aiDrivers.'+Sim.rules+'.score.0@bot4';
  const previous=new Map([[key,JSON.stringify({wins:9,points:9,totalMs:58226,bestMs:18386})]]);
  const ui=browser(new Map(previous));
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  const getRate=()=>ui.byClass('aiTable').querySelectorAll('.aiRow')[1].children[3].textContent;
  assert.equal(getRate(),'100%');
  assert.equal(ui.byId('driverKit').download,'APEX-KART-Driver-Kit.zip');
  assert.equal(ui.byId('driverSpec').download,'APEX-KART-Driver-v0.2.md');
  assert.equal(ui.byId('driverGuide').hidden,true);
  await ui.button('比赛规则').click();
  assert.equal(ui.byId('driverGuide').hidden,false);
  await ui.button('比赛规则').click();
  for(const [key,name] of [['bot4','觉悟'],['tyro-AI#1','tyro-AI']]){
    for(const id of ['redDriver','blueDriver']){
      const select=ui.byId(id);
      select.value=key;
      select.onchange();
    }
    assert.match(ui.byClass('aiMirror').textContent,/不计入胜率/);
    assert.equal(ui.byClass('aiSwap').disabled,true);
    await ui.byId('driverWatch').click();
    const {row,tape,resume}=ui.playback();
    assert.deepEqual([...row.driverNames],[name+' · 红车',name+' · 蓝车']);
    assert.ok(tape.state.cars.every(car=>car.finish>0));
    resume();
    assert.deepEqual(ui.data,previous);
    assert.equal(getRate(),'100%');
  }
});

test('driver import errors localize the kit diagnostics and preserve names and field paths',async()=>{
  const driver={...require('../docs/tyro-AI.kartai.json'),name:'雪-GPT 6.3 Astra',author:'雪',model:'GPT 6.3 Astra'};
  const name=driver.name+'.kartai.json';
  for(const [language,tab] of [['zh-TW','AI 車手'],['ja','AI ドライバー'],['ko','AI 드라이버'],['es','Pilotos IA'],['pt-BR','Pilotos IA']]){
    const ui=browser(new Map(),{language});
    await ui.board.show(Sim,'race');
    await ui.button(tab).click();
    const spec=language.startsWith('zh')?'APEX-KART-Driver-v0.2.md':'APEX-KART-Driver-v0.2.en.md';
    assert.equal(ui.byId('driverSpec').download,spec);
    assert.equal(ui.byId('driverSpec').href,'docs/'+spec);
    const input=ui.byId('driverFile');
    input.files=[['other.json',driver],[name,{...driver,name:'wrong'}],[name,{...driver,tracks:[]}]]
      .map(([file,doc])=>Object.assign(new Blob([JSON.stringify(doc)]),{name:file}));
    await input.onchange();
    const errors=ui.byClass('aiStatus').textContent;
    assert.doesNotMatch(errors,/Expected |Name the file |请将文件命名|车手名应为|应有 |\{\w+\}/);
    assert.ok(errors.split('\n').some(line=>line.includes('other.json')&&line.includes(name)));
    assert.match(errors,/name · .*雪-GPT 6\.3 Astra/);
    assert.match(errors,/tracks · .*1–4.*0/);
  }
});

test('driver filenames, imports, track selection, qualifying and removal stay on this device',async()=>{
  const driver={...require('../docs/tyro-AI.kartai.json'),name:'Icedudu-GPT 6.3 Astra',author:'Icedudu',model:'GPT 6.3 Astra'};
  driver.tracks=driver.tracks.slice(0,1);
  let ui=browser();
  const filename=driver.name+'.kartai.json';
  async function load(name) {
    const input=ui.byId('driverFile');
    input.files=[Object.assign(new Blob([JSON.stringify(driver)]),{name})];
    await input.onchange();
  }
  await ui.board.show(Sim.forTrack(2),'race');
  await ui.button('AI 车手').click();
  await load('other.json');
  assert.equal(ui.data.size,0);
  assert.ok(ui.byClass('aiStatus').textContent.includes(filename));
  await load(filename);
  assert.equal(ui.byId('redDriver').parent.querySelector('.aiSeatText').children[1].textContent,driver.name);
  assert.equal(ui.byId('redDriver').parent.querySelector('.aiBrand').dataset.brand,'openai');
  assert.equal(ui.byId('blueDriver').parent.querySelector('.aiBrand'),undefined);
  const cancel=ui.button('参加积分赛').click();
  await ui.button('取消').click();
  await cancel;
  assert.equal(ui.data.size,1);
  await ui.button('参加积分赛').click();
  const saved=Array.from(ui.data).find(([key])=>key.includes('score.0@'));
  assert.equal(JSON.parse(saved[1]).totalMs,84873);
  assert.ok([...ui.data.keys()].every(k=>k.startsWith('apex.aiDrivers.')));
  await ui.byId('driverWatch').click();
  assert.equal(ui.playback().row.driverNames[0],driver.name);
  ui.playback().resume();
  ui=browser(ui.data);
  await ui.board.show(Sim,'trial');
  await ui.button('AI 车手').click();
  const custom=ui.byClass('aiTable').querySelectorAll('.aiName').find(el=>el.title===driver.name);
  assert.ok(custom);
  assert.equal(ui.button('参加积分赛'),undefined);
  await custom.click();
  await ui.button('导出车手').click();
  assert.equal(ui.downloads[0].name,filename);
  assert.deepEqual(JSON.parse(await ui.downloads[0].file.text()),driver);
  await ui.button('移除').click();
  await ui.button('确认移除').click();
  assert.equal(ui.data.size,0);
});

function friendFile(author,revision=1,tracks=[0,1,2,3]){
  const sample=require('../docs/tyro-AI.kartai.json');
  const doc={...sample,author,name:author+'-AI',revision,tracks:tracks.map(i=>sample.tracks[i])};
  return Object.assign(new Blob([JSON.stringify(doc)]),{name:doc.name+'.kartai.json'});
}
async function loadDrivers(ui,...files){
  const input=ui.byId('driverFile');
  assert.equal(input.multiple,true);
  input.files=files;
  await input.onchange();
  assert.equal(input.value,'');
}
const driverNames=ui=>ui.byClass('aiTable').querySelectorAll('.aiName').map(n=>n.title);

test('consecutive imports seat both friends, replay three laps, and retain their files after reload',async()=>{
  let ui=browser();
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  const first=friendFile('Cloud',1,[0,2]),second=friendFile('Sky',1,[2,3]);
  await loadDrivers(ui,first);
  await loadDrivers(ui,second);
  assert.equal(ui.data.size,2);
  assert.match(ui.byClass('aiStatus').textContent,/已选为蓝车/);
  await ui.byId('driverWatch').click();
  const {row,tape,resume}=ui.playback();
  assert.deepEqual([...row.driverNames],['Cloud-AI','Sky-AI']);
  assert.ok(tape.state.cars.every(c=>c.lapTimes.length===3));
  resume();
  assert.equal(ui.data.size,2);
  ui=browser(ui.data);
  await ui.board.show(Sim.forTrack(2),'race');
  await ui.button('AI 车手').click();
  assert.ok(driverNames(ui).includes('Cloud-AI'));
  assert.ok(driverNames(ui).includes('Sky-AI'));
  for(const [id,key] of [['redDriver','Sky-AI#1'],['blueDriver','Cloud-AI#1']]){
    const select=ui.byId(id);
    select.value=key;select.onchange();
  }
  await ui.byId('driverWatch').click();
  assert.deepEqual([...ui.playback().row.driverNames],['Sky-AI','Cloud-AI']);
});

test('batch imports preserve distinct revisions, report bad files and still seat a compatible pair',async()=>{
  const ui=browser();
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  const one=friendFile('Ada',1,[1]),other=friendFile('Lin',1,[0]);
  const two=friendFile('Ada',2,[1]);
  const bad=Object.assign(new Blob(['{']),{name:'bad.json'});
  await loadDrivers(ui,other,one,bad,one,friendFile('Ada',1,[0]),two);
  assert.equal(ui.data.size,3);
  assert.deepEqual(driverNames(ui).slice(-2),['Ada-AI · r1','Ada-AI · r2']);
  const status=ui.byClass('aiStatus').textContent;
  assert.match(status,/新增 3.*已有 1.*失败 2/);
  assert.match(status,/bad.json/);
  assert.match(status,/revision/);
  assert.match(status,/Lin-AI \(01\)/);
  await ui.byId('driverWatch').click();
  assert.deepEqual([...ui.playback().row.driverNames],['Ada-AI · r1','Ada-AI · r2']);
  ui.playback().resume();
  const track=ui.byId('boardTrack');
  track.value='0';track.onchange();
  assert.deepEqual(driverNames(ui).slice(-1),['Lin-AI']);
  assert.equal(driverNames(ui).length,7);
});

test('a second import after reload can pair across tracks, and incompatible imports say where to look',async()=>{
  let ui=browser();
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  await loadDrivers(ui,friendFile('Nova',1,[1]));
  ui=browser(ui.data);
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  await loadDrivers(ui,friendFile('Star',1,[1,2]));
  await ui.byId('driverWatch').click();
  assert.deepEqual([...ui.playback().row.driverNames].sort(),['Nova-AI','Star-AI']);
  ui.playback().resume();
  await loadDrivers(ui,friendFile('Blue',1,[3]));
  assert.match(ui.byClass('aiStatus').textContent,/暂无共同赛道.*AI \(02/);
  assert.ok(driverNames(ui).includes('Blue-AI'));
});

test('partial storage failure leaves both friends playable and retries only the unsaved file',async()=>{
  const data=new Map(),write=data.set.bind(data);
  const ui=browser(data);
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  data.set=(key,value)=>{if(key.includes('River-AI'))throw Error('full');write(key,value)};
  const first=friendFile('Peak'),second=friendFile('River');
  await loadDrivers(ui,first,second);
  assert.match(ui.byClass('aiStatus').textContent,/仅在本页有效.*River-AI/);
  assert.equal(data.size,1);
  await ui.byId('driverWatch').click();
  assert.deepEqual([...ui.playback().row.driverNames],['Peak-AI','River-AI']);
  ui.playback().resume();
  data.set=write;
  await loadDrivers(ui,second);
  assert.equal(data.size,2);
  assert.equal(driverNames(ui).length,8);
});

test('two open tabs cannot silently overwrite a friend’s revision',async()=>{
  const data=new Map();
  const a=browser(data),b=browser(data);
  for(const ui of [a,b]){
    await ui.board.show(Sim,'race');
    await ui.button('AI 车手').click();
  }
  const doc=friendFile('Sol',1,[0]);
  await loadDrivers(a,doc);
  const saved=new Map(data);
  await loadDrivers(b,friendFile('Sol',1,[1]));
  assert.match(b.byClass('aiStatus').textContent,/revision/);
  assert.deepEqual(data,saved);
  await loadDrivers(b,doc);
  assert.ok(driverNames(b).includes('Sol-AI'));
});

test('leaving the driver panel cancels an in-flight batch without replacing current content',async()=>{
  const ui=browser();
  await ui.board.show(Sim,'race');
  await ui.button('AI 车手').click();
  let release;
  const file=friendFile('Slow'),text=await file.text();
  file.text=()=>new Promise(resolve=>{release=resolve});
  const pending=loadDrivers(ui,file,friendFile('Next'));
  await ui.button('计时榜').click();
  release(text);
  await pending;
  assert.equal(ui.data.size,0);
  assert.ok(ui.byId('boardImport'));
});

test('driver imports ignore JSON key order but protect existing strategies, even at the size limit',async()=>{
  const ui=browser();
  await ui.board.show(Sim,'race');
  const sample=require('../docs/tyro-AI.kartai.json');
  const layer=(n,m)=>({w:Array.from({length:m},()=>Array(n).fill(-0.12345678901234567)),b:Array(m).fill(0)});
  const layers=[layer(6,60),layer(60,60),layer(60,60),layer(60,6)];
  const doc={...sample,author:'Test',name:'Test-AI',
    plans:[0,1,2,3].map(i=>({when:i<3?[['track',i,i]]:[],layers}))};
  const name=doc.name+'.kartai.json';
  async function load(text,id='driverFile'){
    const input=ui.byId(id);
    input.files=[Object.assign(new Blob([text]),{name})];
    await input.onchange();
  }
  const json=JSON.stringify(doc);
  assert.ok(Buffer.byteLength(JSON.stringify(doc,null,2))>1024*1024);
  await load(json,'boardFile');
  assert.match(ui.byId('boardMsg').textContent,/AI 车手/);
  await ui.button('AI 车手').click();
  await load(json);
  await load(JSON.stringify(doc,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
    Object.fromEntries(Object.entries(v).reverse()):v));
  assert.match(ui.byClass('aiStatus').textContent,/已选为红车/);
  await load(JSON.stringify({...doc,inputs:doc.inputs.slice().reverse()}));
  assert.match(ui.byClass('aiStatus').textContent,/revision/);
  await ui.byClass('aiTable').querySelectorAll('.aiName').find(el=>el.title===doc.name).click();
  await ui.button('导出车手').click();
  const exported=ui.downloads[0].file;
  assert.ok(exported.size<=1024*1024);
  await load(await exported.text());
  assert.match(ui.byClass('aiStatus').textContent,/已选为红车/);
});

test('export a named race, import it on a second device, replay and reshare under the original name',async()=>{
  const first=browser(), second=browser();
  const state=Sim.create('online'), tape=new Tape.Replay();
  tape.record(state);
  while (state.cars.some(c=>c.finish===null)&&state.time<150) {
    Sim.step(state,[Sim.bot(state,0,2),Sim.bot(state,1,4)]);
    tape.record(state);
  }
  tape.finish(state);
  first.board.keepRace(Sim,'online',tape,1,state);
  first.board.shareRace(Sim,tape).save('蓝色车手');
  const {file,name}=first.downloads[0];
  assert.match(name,/蓝色车手.*\.race\.json$/);
  await second.board.show(Sim,'trial');
  await second.preview(file);
  assert.equal(second.data.size,0);
  await second.byId('boardConfirm').click();
  await new Promise(setImmediate);
  assert.equal(second.byClass('boardDriver').textContent,'蓝色车手');
  await second.byClass('boardPlay').click();
  const playback=second.playback();
  assert.equal(playback.tape.player,1);
  assert.equal(playback.tape.state.cars.length,2);
  assert.equal(playback.row.timeMs,Math.round(state.cars[1].finish*1000));
  playback.tape.shareGhost.save('其他车手');
  const numbered={...Portable.read(await file.text())[0],seq:1};
  assert.equal(playback.row.seq,numbered.seq);
  assert.equal(second.downloads[0].name,name.replace('.race.json','-#01.race.json'));
  assert.deepEqual(Portable.read(await second.downloads[0].file.text()),[numbered]);
  playback.resume();
  await second.byClass('boardChase').click();
  const {target,resume}=second.challenge();
  assert.equal(target.name,'蓝色车手');
  assert.equal(target.duration,playback.tape.state.cars[1].finish);
  assert.ok(target.duration<playback.tape.duration);
  assert.deepEqual(target.car(1),playback.tape.sample(1).cars[1]);
  assert.equal(target.car(target.duration+.01),null);
  const splits=playback.tape.state.cars[1].splits;
  assert.equal(target.gapAt(8,splits),0);
  assert.equal(target.gapAt(8,[splits[0]+.25,...splits.slice(1)]),.25);
  assert.equal(target.gapAt(8,[]),null);
  const chase=target.grid(),driver=chase.cars[0];
  assert.equal(chase.cars.length,1);
  assert.equal(driver.x,Sim.create('online').cars[0].x);
  assert.equal(chase.targetMs,playback.row.timeMs);
  while(driver.finish===null&&chase.time<160)Sim.step(chase,[Sim.basicBot(chase,0)]);
  assert.equal(driver.lapTimes.length,3);
  assert.equal(driver.slip,0);
  assert.notEqual(driver.finish,null);
  resume();
  assert.equal(second.byId('leaderboard').open,true);
  await second.byId('boardExport').click();
  const archive=second.downloads[1].file;
  assert.deepEqual(Portable.read(await archive.text()),[numbered]);
  await second.preview(archive);
  assert.equal(second.byId('boardConfirm').textContent,'查看本机榜');
  assert.ok(!second.data.has('apex.friends.name'));
});

test('a slower post and a retry display the correct run, including time-only exports',async()=>{
  const ui=browser(),nick='西风_Lee';
  async function save(timeMs){
    await ui.board.show(Sim,'trial',[{timeMs,source:'trial'}]);
    const name=ui.byId('boardName');
    if(!name.readOnly)name.value=nick;
    assert.equal(name.value,nick);
    assert.equal(ui.byId('boardGhost').disabled,true);
    await name.parent.onsubmit({preventDefault(){}});
    assert.equal(ui.byId('boardMsg').textContent,'');
    const done=ui.byId('boardSuccess');
    assert.equal(done.children.find(n=>n.tag==='strong').textContent,String(timeMs/1000));
    return done.children.find(n=>n.tag==='p').textContent;
  }
  assert.match(await save(24000),/#01.*第 1 名/);
  assert.match(await save(25000),/#02.*第 2 名/);
  assert.match(await save(25000),/#02.*第 2 名/);
  assert.ok(ui.byId('boardSuccess').children.some(n=>n.textContent==='这条成绩已保存'));
  await ui.board.show(Sim,'trial');
  await ui.byClass('boardDriver').click();
  const actions=ui.byId('boardBody').querySelectorAll('.recordSave');
  assert.equal(actions.length,2);
  await actions[1].click();
  assert.deepEqual(Portable.read(await ui.downloads[0].file.text()),[
    {name:nick,seq:2,source:'trial',mode:'trial',track:0,timeMs:25000}
  ]);
});

test('a multi-file preview keeps two times for one driver and the profile manages one replay at a time',async()=>{
  const ui=browser(),nick='青空_Álex';
  const times=[0,1].map(delay=>{
    const state=Sim.create('trial'),tape=new Tape.Trial(Sim);
    while (!state.cars[0].lapTimes.length&&state.time<140) {
      const command=Sim.bot(state,0);
      const elapsed=state.time-state.cars[0].startTime;
      if(state.cars[0].startTime!=null && elapsed<delay)command.gas=false;
      Sim.step(state,[command]);
      tape.record(state);
    }
    return Portable.read(tape.lastGhost(),nick)[0];
  }).sort((a,b)=>a.timeMs-b.timeMs);
  const [fast,slow]=times;
  assert.ok(fast.timeMs<slow.timeMs);
  const first=new Blob([Portable.ghostFile(slow)]),second=new Blob([Portable.encode([fast])]);
  await ui.board.show(Sim,'trial');
  assert.equal(ui.byId('boardFile').multiple,true);
  await ui.preview(first,second,first);
  assert.deepEqual(ui.byClass('importChanges').children.map(c=>c.firstChild.textContent),[1,1,0,1]);
  assert.equal(ui.data.size,0,'preview must not commit scores');
  await ui.byId('boardConfirm').click();
  await new Promise(setImmediate);
  const all=cls=>ui.byId('boardBody').querySelectorAll('.'+cls);
  const badges=()=>all('boardSeq').map(b=>b.textContent);
  assert.deepEqual(all('boardDriver').map(b=>b.textContent),[nick,nick]);
  assert.deepEqual(badges(),['#02','#01'],'sort by time without renumbering');
  await ui.byClass('boardDriver').click();
  assert.equal(ui.byClass('profileHeading').firstChild.textContent,nick);
  assert.deepEqual(badges(),['#02','#01']);
  await all('recordSave')[1].click();
  assert.equal(ui.downloads.length,1);
  assert.match(ui.downloads[0].name,/-#01\.ghost\.json$/);
  assert.deepEqual(Portable.read(await ui.downloads[0].file.text()),[{...slow,seq:1}]);
  const snapshot=new Map(ui.data);
  await all('recordDelete')[1].click();
  await ui.byClass('recordCancel').click();
  assert.deepEqual(ui.data,snapshot);
  assert.equal(all('recordDelete').length,2);
  await all('boardPlay')[0].click();
  assert.equal(ui.playback().row.seq,2);
  ui.playback().resume();
  await all('recordDelete')[0].click();
  await ui.byClass('recordConfirm').click();
  await new Promise(setImmediate);
  assert.deepEqual(badges(),['#01']);
  assert.equal(ui.byClass('boardRank').textContent,1);
  assert.equal(all('recordSave').length,1);
  const reopened=browser(ui.data);
  await reopened.board.show(Sim,'trial');
  assert.equal(reopened.byClass('boardSeq').textContent,'#01');
  await reopened.byId('boardExport').click();
  assert.deepEqual(Portable.read(await reopened.downloads[0].file.text()),[{...slow,seq:1}]);
  await reopened.byClass('boardPlay').click();
  assert.equal(reopened.playback().row.timeMs,slow.timeMs);
  reopened.playback().resume();
  await reopened.byClass('boardDriver').click();
  await reopened.byClass('recordDelete').click();
  await reopened.byClass('recordConfirm').click();
  await new Promise(setImmediate);
  assert.ok(reopened.byClass('boardEmpty'));
  assert.equal(reopened.byClass('boardDriver'),undefined);
});

test('an unsigned lap prompts for its owner and can be watched from the time trial board',async()=>{
  const ui=browser();
  const state=Sim.create('trial'), tape=new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length&&state.time<100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  await ui.board.show(Sim,'race');
  const input=ui.byId('boardFile');
  input.files=[new Blob([tape.lastGhost()])];
  await input.onchange();
  const name=ui.byId('boardName');
  name.value='雪峰车手';
  name.parent.onsubmit({preventDefault(){}});
  await new Promise(setImmediate);
  await ui.byId('boardConfirm').click();
  await new Promise(setImmediate);
  await ui.byClass('boardPlay').click();
  const playback=ui.playback();
  assert.equal(playback.row.mode,'trial');
  assert.equal(playback.row.name,'雪峰车手');
  assert.equal(playback.row.timeMs,Math.round(state.cars[0].lapTimes[0]*1000));
  playback.tape.shareGhost.save();
  assert.match(ui.downloads[0].name,/雪峰车手.*\.ghost\.json$/);
  assert.ok(Tape.readGhost(Sim,await ui.downloads[0].file.text()));
  playback.resume();
  const before=new Map(ui.data);
  await ui.byClass('boardChase').click();
  const {target,resume}=ui.challenge();
  const run=target.grid(),trial=new Tape.Trial(Sim,target);
  assert.equal(target.race,false);
  assert.equal(run.mode,'trial');
  assert.equal(trial.sample(run),null);
  while(run.cars[0].startTime===null && run.time<12){
    Sim.step(run,[Sim.basicBot(run,0)]);
    trial.record(run);
  }
  const ghost=trial.sample(run);
  assert.ok(ghost);
  assert.deepEqual(ghost,playback.tape.sample(run.time-run.cars[0].startTime).cars[0]);
  resume();
  assert.deepEqual(ui.data,before);
  assert.equal(ui.byId('leaderboard').open,true);
});
