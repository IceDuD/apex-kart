'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Sim=require('../assets/sim.js');
const RearRadar=require('../assets/rear-radar.js');

function instrument() {
  const arrow={style:{}}, digits={};
  const node={
    hidden:true,dataset:{},
    querySelector:key=>key==='b'?digits:arrow,
    setAttribute(key,label){assert.equal(key,'aria-label');this.label=label}
  };
  const radar=new RearRadar(node,(_,en)=>en);
  return {node,digits,arrow,radar};
}
const car=(progress,offset=0)=>Object.freeze({progress,offset,finish:null,phased:0});

test('rear radar uses course distance and driver-relative sides across lap boundaries',()=>{
  for(let i=0;i<4;i++){
    const track=Sim.forTrack(i),{node,radar,arrow}=instrument();
    const me=car(track.length+4);
    radar.update(0,me,car(track.length-5,-3));
    assert.equal(node.label,'Behind on the left, 9 m');
    assert.match(arrow.style.transform,/translateX\(-/);
    radar.update(500,me,car(track.length-5,3));
    assert.equal(node.label,'Behind on the right, 9 m');
    assert.doesNotMatch(arrow.style.transform,/translateX\(-/);
    radar.update(1000,me,car(4));
    assert.equal(node.label,'Directly behind, '+Math.round(track.length)+' m');
    assert.equal(node.dataset.range,'far');
  }
});

test('no phantom kart at a tie, pass, phase, invalid position, finish or solo session',()=>{
  const {node,radar}=instrument(),a=car(12),b=car(10);
  for(const [me,rival] of [[a,a],[b,a],[a,null],[a,car(NaN)],[a,car(6,NaN)],
    [{...a,phased:2},b],[a,{...b,phased:1}],[{...a,finish:0},b],[a,{...b,finish:4}]]){
    radar.update(10,a,b);assert.equal(node.hidden,false);
    radar.update(20,me,rival);assert.equal(node.hidden,true);
  }
  radar.update(55,a,car(11.9));assert.equal(node.hidden,true);
  radar.update(72,a,car(11.6));assert.equal(node.label,'Directly behind, <1 m');
  radar.update(79,a,car(11.9));assert.equal(node.hidden,false);
  radar.update(90,b,a);assert.equal(node.hidden,true);
});

test('range and digits resist jitter, with a quiet centre and no stale state on restart',()=>{
  const {node,radar}=instrument();
  let now=0;
  const input=(gap,side)=>{radar.update(now+=50,car(gap),car(0,side));return node.dataset.range};
  assert.equal(input(31,0),'far');
  assert.equal(input(30,.3),'closing');
  assert.equal(input(30.51,-.3),'closing');
  assert.equal(node.label,'Directly behind, 30 m');
  assert.equal(input(10,0),'near');
  assert.equal(input(11,0),'near');
  assert.equal(input(13,0),'closing');
  assert.equal(input(34,-4),'far');
  radar.hide();
  input(11,4);
  assert.equal(node.label,'Behind on the right, 11 m');
  assert.equal(node.dataset.range,'closing');
});

test('steering indication is continuous and frame-rate independent',()=>{
  const results=[30,60,120].map(hz=>{
    const {radar,arrow}=instrument();
    radar.update(0,car(40),car(0,0));
    for(let frame=1;frame<=hz/10;frame++){
      radar.update(1000*frame/hz,car(40),car(0,3));
      assert.ok(radar.x>0&&radar.x<3);
    }
    return arrow.style.transform;
  });
  assert.equal(new Set(results).size,1);
});

test('observing both cars on all courses leaves the official simulation unchanged',()=>{
  for(let id=0;id<4;id++){
    const sim=Sim.forTrack(id),a=sim.create(),b=sim.create();
    const devices=[instrument(),instrument()];
    for(let frame=0;frame<1080;frame++){
      const controls=[sim.bot(a,0,2),sim.bot(a,1,1)];
      sim.step(a,controls);sim.step(b,controls);
      for(const [i,{radar}] of devices.entries())radar.update(1000*frame/60,b.cars[i],b.cars[1-i]);
      if(frame%60===0)assert.deepEqual(a,b);
    }
    assert.deepEqual(a,b);
  }
});
