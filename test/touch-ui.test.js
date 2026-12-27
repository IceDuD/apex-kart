'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const L=require('../assets/touch-layout.js');
const source=name=>fs.readFileSync(require.resolve('../'+name),'utf8');
const editor=source('assets/touch.js'),app=source('assets/app.js'),html=source('index.html');
function section(start,end){
 const i=app.indexOf(start), j=app.indexOf(end,i);
 assert.ok(i>=0&&j>i);
 return app.slice(i,j)
}

// Mock only the surface the editor consumes. Drive the actual event handlers.
function element(dataset={}){
 const classes=new Set();
 return {
  dataset,children:[],clientWidth:844,clientHeight:390,offsetHeight:58,
  style:{setProperty(k,v){this[k]=v}},
  classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),
   toggle:(k,yes)=>yes?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},
  append(b){this.children.push(b)},add(){},insertAdjacentHTML(){},
  setAttribute(k,v){this[k]=String(v)},cloneNode:()=>element({...dataset}),
  querySelectorAll(){return this.children},querySelector(){return null},
  getBoundingClientRect:()=>({left:0,top:0,right:390}),
  showModal(){this.open=true},close(){this.open=false;this.onclose()}
 }
}
function page({data=new Map(),rotated=false,english=false,touch=true}={}){
 const live=element(),els={},events={};
 for(const [,key] of html.matchAll(/<button data-key="(\w+)"/g))live.append(element({key}));
 assert.equal(live.children.length,7);
 const $=s=>els[s]??=element();
 const panel=element();
 panel.querySelector=$;
 for(const [name,min,max] of [['Size',75,150],['Angle',-180,180]]){
  Object.assign($('#layout'+name),{min,max,parentElement:{querySelector:()=>element()}})
 }
 const ctx={
  TouchLayout:L,kartT:(zh,en)=>english?en:zh,Option:class{},Event,
  document:{querySelector:()=>live,createElement:k=>k==='dialog'?panel:element(),body:element()},
  localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},
  matchMedia:()=>({matches:touch}),getComputedStyle:()=>({transform:rotated?'matrix(...)':'none'}),
  dispatchEvent:e=>events[e.type]?.(),addEventListener:(k,v)=>events[k]=v
 };
 ctx.window=ctx;
 vm.runInNewContext(editor,ctx);
 const pad=$('.layoutBounds').children[0];
 const find=(key,group=pad)=>group.children.find(b=>b.dataset.key===key);
 return {ctx,$,panel,live,find,api:ctx.TouchControls,data}
}
test('save, reload, cancel and restore the touch layout in both orientations',()=>{
 for(const rotated of [true,false]){
  const {api,$,find,live,data}=page({rotated});
  api.open();
  assert.equal(find('gas').hidden,true);
  $('#layoutAuto').checked=false;$('#layoutAuto').onchange();
  assert.equal(find('gas').hidden,false);
  const b=find('boost');
  const event=(x,y)=>({button:0,pointerId:4,preventDefault(){},clientX:rotated?390-y:x,clientY:rotated?x: y});
  b.onpointerdown(event(parseFloat(b.style['--pad-x']),parseFloat(b.style['--pad-y'])));
  b.onpointermove(event(530,206));b.onpointerup(event(530,206));
  $('#layoutSize').value='120';$('#layoutSize').oninput();
  $('#layoutAngle').value='-35';$('#layoutAngle').oninput();
  $('#layoutSave').onclick();
  assert.equal(api.isOpen(),false);
  assert.equal(find('gas',live).hidden,false);
  const fresh=page({data});
  fresh.api.refresh();
  assert.equal(fresh.api.autoGas(),false);
  const position=fresh.find('boost',fresh.live).style;
  assert.equal(position['--pad-x'],'530.00px');
  assert.equal(position['--pad-y'],'206.00px');
  assert.equal(position['--pad-angle'],'-35deg');
  assert.equal(position['--pad-d'],(390*.164*1.2).toFixed(2)+'px');
  fresh.api.open();
  fresh.$('#layoutReset').onclick();fresh.$('#layoutCancel').onclick();
  assert.equal(fresh.api.autoGas(),false);
  fresh.api.open();fresh.find('boost').onclick();
  fresh.$('#layoutOne').onclick();fresh.$('#layoutSave').onclick();
  assert.equal(position['--pad-angle'],'0deg');
  assert.equal(fresh.api.autoGas(),false);
  fresh.api.open();fresh.$('#layoutReset').onclick();fresh.$('#layoutSave').onclick();
  assert.equal(fresh.api.autoGas(),true)
 }
});

test('the phone demo never sends live input and all three settings links open the correct editor',()=>{
 for(const touch of [true,false]){
  const {ctx,$,api}=page({touch,english:true});
  const links=Array.from(html.matchAll(/<button[^>]* data-bind[ >]/g),()=>element());
  assert.equal(links.length,3);
  const guide=element();
  links[0].querySelector=()=>guide;
  let keyboard=false;
  const tips=['steer','boost','drift','brake','reset'].map(key=>element({for:key}));
  const keys=tips.map(p=>element({pad:p.dataset.for}));
  Object.assign(ctx,{T:ctx.kartT,$,$$:selector=>({
   '[data-bind]':links,'.phoneKeys button':keys,'.phoneTip':tips,
   '.phoneScreen button':$('.phoneScreen').children[0]?.children
  })[selector]||[],coarseInput:ctx.matchMedia(),clearControls(){},
  Bindings:{open(){keyboard=true},label:k=>k}});
  vm.runInNewContext(section('const phoneKeys=','const groups=')+section('const keyLabel=','function clearControls()'),ctx);
  const buttons=$('.phoneScreen').children[0].children;
  assert.equal(buttons.filter(b=>b.classList.contains('lit')).length,2);
  buttons.find(b=>b.dataset.key==='reset').onclick();
  assert.deepEqual(tips.filter(t=>!t.hidden).map(t=>t.dataset.for),['reset']);
  assert.equal(guide.textContent,touch?'Customize touch layout':'Customize Controls');
  for(const b of links){
   keyboard=false;b.onclick();
   assert.equal(Boolean(api.isOpen()),touch);
   assert.equal(keyboard,!touch);
   api.close()
  }
 }
});

test('sliding a steering finger cannot reset or cancel a second finger drifting',()=>{
 const buttons=L.keys.map(key=>({...element({key}),getAttribute:()=>null}));
 const button=key=>buttons.find(b=>b.dataset.key===key);
 const touchKeys=new Set(),listeners={};
 let hit;
 const ctx={touchKeys,taps:new Set(),pointers:new Map(),active:key=>touchKeys.has(key),$:()=>({addEventListener(){}}),
  $$:()=>buttons,coarseInput:{},race:{addEventListener(){}},cover:{hidden:true},paused:false,suspended:false,
  addEventListener:(key,fn)=>listeners[key]=fn,document:{elementFromPoint:()=>({closest:()=>button(hit)})},
  queueTap(){},sendInput(){}};
 vm.runInNewContext(section("const pad=$('#hud .touch');",'function panel('),ctx);
 const event=pointerId=>({button:0,pointerId,preventDefault(){}});
 button('left').onpointerdown(event(1));button('drift').onpointerdown(event(2));
 hit='reset';button('left').onpointermove(event(1));
 assert.deepEqual([...touchKeys],['left','drift']);
 hit='right';button('left').onpointermove(event(1));
 assert.deepEqual([...touchKeys],['right','drift']);
 listeners.pointercancel(event(1));
 assert.deepEqual([...touchKeys],['drift']);
 listeners.pointerup(event(2));
 assert.equal(touchKeys.size,0)
});

test('touch recovery prompts use the on-screen control, keyboard prompts follow remapping',()=>{
 for(const english of [false,true]){
  const ctx={T:(zh,en,args)=>(english?en:zh).replace(/\{(\w+)\}/g,(_,name)=>args[name]),coarseInput:{matches:true},Bindings:{label:()=> 'F'}};
  vm.runInNewContext(section('const keyLabel=', 'function updateKeysUI()'),ctx);
  for(const wrong of [false,true]){
   ctx.coarseInput.matches=true;
   assert.match(ctx.resetPrompt(wrong),english?/Tap Reset/:/轻触回正/);
   ctx.coarseInput.matches=false;
   assert.match(ctx.resetPrompt(wrong),english?/Press F/:/按 F/)
  }
 }
});

test('pointer cancellation withdraws only an unconsumed local tap',()=>{
 const buttons=L.keys.map(key=>({...element({key}),getAttribute:()=>null})),listeners={};
 const ctx={Sim:require('../assets/sim.js'),matchMedia:()=>({matches:true}),
  practice:()=>true,Bindings:{active:(key,keys)=>keys.has(key)},TouchControls:{autoGas:()=>true},
  $:()=>({addEventListener(){}}),$$:()=>buttons,race:{addEventListener(){}},cover:{hidden:true},
  paused:false,addEventListener:(key,fn)=>listeners[key]=fn,document:{hidden:false},sendInput(){}};
 vm.runInNewContext(section('const keys=new Set()', 'const keyLabel=')+
  section("const pad=$('#hud .touch');",'function panel(')+`
  this.poll=()=>{const input={...controls(),boostPresses};boostPresses=0;taps.clear();return input};
  this.pressReset=()=>{keys.add('reset');queueTap(false);keys.clear()};`,ctx);
 const down=(key,pointerId)=>buttons.find(b=>b.dataset.key===key).onpointerdown({button:0,pointerId,preventDefault(){}});
 const cancel=pointerId=>listeners.pointercancel({type:'pointercancel',pointerId});
 const up=pointerId=>listeners.pointerup({type:'pointerup',pointerId});
 down('left',1);down('boost',2);down('reset',3);
 cancel(2);cancel(3);
 const cancelled=ctx.poll();
 assert.equal(cancelled.steer,-1);
 assert.equal(cancelled.reset,false);
 assert.equal(cancelled.boostPresses,0);
 down('boost',2);up(2);down('boost',2);cancel(2);
 down('reset',3);up(3);down('reset',3);cancel(3);
 const quick=ctx.poll();
 assert.equal(quick.boostPresses,1);
 assert.equal(quick.reset,true);
 down('boost',2);down('reset',3);
 const held=ctx.poll();
 assert.equal(held.boostPresses,1);
 assert.equal(held.reset,true);
 cancel(2);cancel(3);up(1);
 assert.equal(ctx.poll().boostPresses,0);
 ctx.pressReset();down('reset',3);cancel(3);
 assert.equal(ctx.poll().reset,true);
 assert.equal(ctx.poll().reset,false);
 ctx.practice=()=>false;
 down('boost',2);down('reset',3);cancel(2);cancel(3);
 const online=ctx.poll();
 assert.equal(online.boostPresses,0);
 assert.equal(online.reset,false)
});
