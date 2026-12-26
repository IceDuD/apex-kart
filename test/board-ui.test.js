'use strict';
// Exercise the browser scripts together without starting a host or a renderer.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Sim = require('../assets/sim.js');
const Tape = require('../assets/tape.js');
const Portable = require('../assets/portable.js');

function browser() {
  const downloads = [], data = new Map();
  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.dataset = {};
      this.classList = {toggle(){}};
      this.selectedIndex = 0;
    }
    append(...items) { for (const item of items) { item.parent=this; this.children.push(item); } }
    prepend(item) { this.children.unshift(item); }
    add(item) { this.append(item); }
    replaceChildren(...items) { this.children=[]; this.append(...items); }
    replaceWith(item) { item.parent=this.parent; this.parent.children[this.parent.children.indexOf(this)]=item; }
    remove() { this.parent.children=this.parent.children.filter(c=>c!==this); }
    setAttribute() {}
    focus() {}
    scrollIntoView() {}
    addEventListener() {}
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
    Sim,KartTape:Tape,RaceTiming:{time:x=>String(x),best:()=>null},kartT:zh=>zh,
    localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    location:{protocol:'file:',hostname:''},document:{body,getElementById:byId,
      createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t)},
    Option:Element,Blob,URL:{createObjectURL:b=>b},setTimeout(){}
  });
  context.window=context;
  for (const name of ['portable','friends','board']) {
    const file=require.resolve('../assets/'+name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  let playback;
  const board=context.KartBoard;
  board.init([['Coast','','coast']],(sim,tape,row,resume)=>{playback={tape,row,resume};});
  async function preview(file) {
    const input=byId('boardFile');
    input.files=[file];
    await input.onchange();
    assert.equal(byId('boardMsg').textContent,'');
    assert.ok(byId('boardConfirm'));
  }
  return {board,downloads,byId,byClass,preview,playback:()=>playback,data};
}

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
  assert.equal(second.downloads[0].name,name);
  playback.resume();
  await second.byId('boardExport').click();
  const archive=second.downloads[1].file;
  assert.deepEqual(Portable.read(await archive.text()),Portable.read(await file.text()));
  await second.preview(archive);
  assert.equal(second.byId('boardConfirm').textContent,'查看本机榜');
  assert.ok(!second.data.has('apex.friends.name'));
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
});
