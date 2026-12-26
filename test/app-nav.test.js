'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {runInNewContext}=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../assets/app-nav.js'),'utf8');

function page(mode){
 const classes=new Set(),handlers={};
 const root={classList:{contains:k=>classes.has(k),add:k=>classes.add(k),
  toggle:(k,v)=>v?classes.add(k):classes.delete(k)}};
 let grip,modal=false,observer;
 const target={closest:()=>null};
 const header={before:g=>grip=g,contains:t=>t===header};
 const doc={documentElement:root,querySelector:s=>s==='body > header'?header:modal,
  createElement:()=>({setAttribute(k,v){this[k]=v},addEventListener(k,v){this[k]=v}}),
  addEventListener:(k,v)=>handlers[k]=v};
 runInNewContext(source,{
  document:doc,navigator:{standalone:mode==='ios'},window:{kartT:z=>z},
  matchMedia:()=>({matches:mode==='standalone'}),
  MutationObserver:class{constructor(fn){observer=fn} observe(){} disconnect(){}}
 });
 const point=(x,y)=>({clientX:x,clientY:y});
 function swipe(dx,dy,count=1){
  handlers.touchstart({target,touches:[point(0,0)]});
  handlers.touchmove({touches:Array(count).fill(point(dx,dy))});
  handlers.touchend({changedTouches:[point(dx,dy)]})
 }
 return {swipe,handlers,header,get grip(){return grip},get open(){return classes.has('appNavOpen')},
  launch(){classes.add('appLaunch');observer()},busy(v){modal=v}}
}

test('a browser tab keeps the stock header until standalone launch is detected',()=>{
 const s=page('browser');
 assert.equal(s.grip,undefined);
 assert.equal(s.header.inert,undefined);
 s.launch();
 assert.equal(s.grip.hidden,false);
 assert.equal(s.header.inert,true)
});

test('a vertical pull latches through release, closes on swipe up and allows tapping the grip',()=>{
 for(const mode of ['ios','standalone']){
  const s=page(mode);
  s.swipe(1,11);assert.equal(s.open,false);
  s.swipe(10,52);assert.equal(s.open,true);
  assert.equal(s.header.inert,false);
  assert.equal(s.grip.hidden,true);
  s.swipe(2,-42);assert.equal(s.open,false);
  s.grip.click({detail:1});
  s.handlers.click({target:s.grip});
  assert.equal(s.open,true);
  s.handlers.click({target:{}});
  assert.equal(s.open,false)
 }
});

test('carousel, multiple fingers, race and modal gestures do not summon the header',()=>{
 const s=page('ios');
 s.swipe(107,56);
 s.swipe(-6,81,2);
 assert.equal(s.open,false);
 s.busy(true);
 s.swipe(0,80);
 s.grip.click({detail:1});
 assert.equal(s.open,false);
 s.busy(false);
 s.swipe(1,62);
 assert.equal(s.open,true)
});
