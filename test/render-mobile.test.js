'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const exportsForTest={};
const source=fs.readFileSync(require.resolve('../assets/render.js'),'utf8');
vm.runInNewContext(source.replace('window.RaceView=RaceView;',
 'Object.assign(window,{RaceView,Mesh,islandBounds,drawIsland,islandBlockVertices});'),{window:exportsForTest});
const {RaceView,Mesh,islandBounds,drawIsland,islandBlockVertices:block}=exportsForTest;
function fixture(touch=true){
 const view=Object.create(RaceView.prototype);
 const gl=new Proxy({},{get:()=>()=>{}});
 Object.assign(view,{touchRace:touch,tick:0,gl,marks:new Mesh(),fx:{u:{}},sim:{height:()=>0},
  reducedMotion:{matches:true},draw(){},upload(){}});
 view.reset();
 return view
}
test('a stationary physics tick does not add tyre geometry or smoke, regardless of display rate',()=>{
 const counts=[];
 for(const hz of [60,120,144]){
  const view=fixture(),c={x:0,z:0,angle:0,impact:0,drift:1,vx:0,vz:40};
  for(let n=0;n<hz*6;n++){
   c.z=Math.floor(n*60/hz)*40/60;
   view.tick=n/hz;
   view.effects([c],1/hz,null,[],[false],[]);
  }
  counts.push(view.trails.length);
  assert.ok(view.trails.length>210&&view.trails.length<235);
  assert.ok(view.sparks.length<100);
  for(const [,a,,,d] of view.trails)assert.ok(Math.abs(a[2]-d[2])>=1);
  const length=view.trails.length;
  c.x+=10;view.effects([c],1/hz,null,[],[false],[]);
  assert.equal(view.trails.length,length,'reset must not connect two disconnected positions');
  c.drift=0;view.tick+=4;view.effects([c],1/hz,null,[],[false],[]);
  assert.equal(view.trails.length,0)
 }
 assert.ok(Math.max(...counts)-Math.min(...counts)<=2)
});
test('ghost skids keep their colour and stop across lap boundaries and seeks',()=>{
 const view=fixture(),c={x:0,z:0,angle:0,progress:950,drift:1};
 const step=(z,progress)=>{view.tick+=.04;view.ghostSkids({...c,z,progress},{})};
 step(0,950);step(.3,950.3);step(1.4,951.4);
 assert.equal(view.ghostTrails.length,2);
 assert.equal(view.marks.size,120);
 assert.ok(Math.abs(view.marks.data[6]-0x62/255)<.001);
 assert.ok(Math.abs(view.marks.data[7]-0xf4/255)<.001);
 step(3,0);step(21,18);
 assert.equal(view.ghostTrails.length,2);
 view.tick+=5;c.drift=0;step(22,19);
 assert.equal(view.ghostTrails.length,0);
 assert.equal(view.lastGhost,null)
});
test('only sustained slow touch play lowers the budget and replay starts clean',()=>{
 for(const touch of [true,false]){
  const view=fixture(touch),tick=(dt,n)=>{for(let i=0;i<n;i++)view.liveFrame(dt)};
  tick(1/60,90);tick(.12,45);tick(1/30,40);tick(1/60,260);
  assert.equal(view.tier,0);
  tick(1/30,140);assert.equal(view.tier,touch?1:0);
  tick(1/30,180);assert.equal(view.tier,touch?2:0);
  tick(1/120,1000);assert.equal(view.tier,touch?2:0);
  view.reset();
  assert.equal(view.liveBudget,0);assert.equal(view.liveRatio,0)
 }
});
test('clip tests keep straddling triangles, contiguous order and the final partial block',()=>{
 const n=10*block+3,data=new Float32Array(n*10);
 for(let i=0;i<n;i++)data[10*i]=i<block||i>=10*block?0:10;
 data[0]=-10;data[10]=10; // centroid outside, but the edge intersects the view
 const boxes=islandBounds({data,size:data.length}),calls=[];
 const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
 drawIsland({drawArrays(_,start,len){calls.push([start,len])}},{boxes,n},identity);
 assert.deepEqual(calls,[[0,block],[10*block,3]]);
});
