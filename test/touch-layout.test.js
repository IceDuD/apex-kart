'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../assets/touch-layout.js');

// Safe landscape sizes after browser chrome and hardware insets.
const screens=[[468,239],[568,270],[740,280],[844,390],[932,430],[1024,768],[1194,727],[820,818]];
function checkTargets(pad,w,h){
  const buttons=Object.values(pad);
  for(const [i,b] of buttons.entries()){
    const steering=b.key==='left'||b.key==='right';
    const angle=b.angle*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const rx=steering?(c*b.d+s*b.height)/2:b.d/2;
    const ry=steering?(s*b.d+c*b.height)/2:b.d/2;
    const message=w+'×'+h+' '+b.key;
    assert.ok(b.d>=44 && b.x>=rx && b.x+rx<=w && b.y>=ry && b.y+ry<=h,message);
    for(const other of buttons.slice(i+1)){
      assert.ok(Math.hypot(b.x-other.x,b.y-other.y)>=(b.d+other.d)/2,message+' overlaps '+other.key);
    }
  }
}

test('automatic and manual defaults keep steering away from reset and the central nitro gauge',()=>{
  for(const [w,h] of screens)for(const auto of [true,false]){
    const pad=T.layout(w,h,T.settings(null,auto));
    assert.deepEqual(Object.keys(pad).sort(),T.keys.filter(k=>!auto||k!=='gas').sort());
    checkTargets(pad,w,h);
    assert.ok(pad.left.x<pad.right.x && pad.brake.x<pad.drift.x && pad.boost.y<pad.brake.y);
    assert.ok(pad.reset.y+pad.reset.d/2+20<pad.left.y-pad.left.height/2);
    assert.ok(pad.right.x+pad.right.d/2<w*.35 && pad.brake.x-pad.brake.d/2>w*.65);
  }
});

test('a finger hits the same point on a native and a rotated surface with insets',()=>{
  const landscape={left:42,top:7,right:886},portrait={left:8,top:42,right:398};
  for(const [x,y] of [[0,0],[844,390],[188.25,302.5]]){
    assert.deepEqual(T.point(landscape,false,x+42,y+7),{x,y});
    assert.deepEqual(T.point(portrait,true,398-y,x+42),{x,y});
  }
});

test('edits scale with the safe area, clamp rotated keys at the edge and survive auto throttle',()=>{
  const prefs=T.settings({auto:false,controls:{
    drift:{x:.51,y:.46,angle:-35,scale:125},left:{x:0,y:1,angle:45,scale:150},gas:{x:.8,y:.3}
  }});
  const initial=structuredClone(prefs);
  for(const [w,h] of screens){
    const pad=T.layout(w,h,prefs),base=T.layout(w,h,T.settings());
    checkTargets(pad,w,h);
    assert.equal(pad.drift.x,w*.51);
    assert.equal(pad.drift.y,h*.46);
    assert.equal(pad.drift.angle,-35);
    assert.ok(Math.abs(pad.drift.d/base.drift.d-1.25)<1e-6);
    const automatic=T.settings({...prefs,auto:true});
    assert.equal(T.layout(w,h,automatic).gas,undefined);
    assert.deepEqual(T.layout(w,h,{...automatic,auto:false}).gas,pad.gas);
  }
  assert.deepEqual(prefs,initial);
});

test('a dragged target follows the finger through another button, then snaps apart deterministically',()=>{
  const position={x:.62,y:.58};
  const prefs=T.settings({controls:{boost:position,drift:position}});
  const drag=T.layout(844,390,prefs,'drift');
  assert.equal(drag.drift.x,844*position.x);
  assert.equal(drag.drift.y,390*position.y);
  assert.ok(T.overlap(drag.drift,drag.boost));
  const settled=T.layout(844,390,prefs);
  assert.ok(!T.overlap(settled.drift,settled.boost));
  checkTargets(settled,844,390);
  assert.deepEqual(settled,T.layout(844,390,prefs));
});

test('crowded layouts stay usable after resizing without rewriting saved positions',()=>{
  const prefs=T.settings({auto:false,controls:Object.fromEntries(T.keys.map(k=>[k,{x:.5,y:.5,angle:45,scale:150}]))});
  const before=structuredClone(prefs);
  for(const [w,h] of [...screens,[320,240]])checkTargets(T.layout(w,h,prefs),w,h);
  assert.deepEqual(prefs,before);
});

test('new layout storage falls back to legacy auto throttle and leaves keyboard settings alone',()=>{
  const data=new Map([['apex.autoGas','0'],['apex-kart.controls.v1','untouched']]);
  const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  assert.deepEqual(T.load(store),{auto:false,controls:{}});
  data.set(T.storageKey,'{');
  assert.equal(T.load(store).auto,false);
  const prefs=T.settings({auto:true,controls:{right:{x:.24,y:.8,scale:115,angle:15}}});
  assert.ok(T.save(store,prefs));
  assert.deepEqual(T.load(store),prefs);
  assert.equal(data.get('apex-kart.controls.v1'),'untouched');
  assert.equal(data.get('apex.autoGas'),'0');
});

test('unavailable storage and malformed settings fall back safely',()=>{
  const denied=()=>{throw Error('Storage unavailable')};
  const store={getItem:denied,setItem:denied};
  assert.deepEqual(T.load(store),T.settings());
  assert.equal(T.save(store,T.settings()),false);
  const prefs=T.settings({auto:'0',controls:{
    gas:{x:2,y:-3,scale:0,angle:270},left:{x:.2,y:null,scale:NaN,angle:Infinity},unknown:{x:0,y:1}
  }});
  assert.deepEqual(prefs,{auto:true,controls:{gas:{x:1,y:0,scale:75,angle:180},left:{scale:100,angle:0}}});
});
