// Coordinates belong to the safe, landscape-shaped driving surface, even
// when the browser stays in portrait. No DOM or device pixel ratio required.
(() => {
'use strict';
const keys=['left','right','reset','brake','boost','drift','gas'];
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const steering=key=>key==='left'||key==='right';
const storageKey='apex.touch.layout.v1';

function settings(raw,auto=true){
 const controls={};
 for(const key of keys){
  const c=raw?.controls?.[key];
  if(!c||typeof c!=='object')continue;
  const value={scale:Number.isFinite(c.scale)?clamp(c.scale,75,150):100,
   angle:Number.isFinite(c.angle)?clamp(c.angle,-180,180):0};
  if(Number.isFinite(c.x)&&Number.isFinite(c.y)){
   value.x=clamp(c.x,0,1);
   value.y=clamp(c.y,0,1)
  }
  controls[key]=value
 }
 return {auto:typeof raw?.auto==='boolean'?raw.auto:auto,controls}
}
function load(store){
 let auto=true;
 try{
  auto=store.getItem('apex.autoGas')!=='0';
  return settings(JSON.parse(store.getItem(storageKey)),auto)
 }catch{return settings(null,auto)}
}
function save(store,value){
 // One atomic write; don't touch keyboard assignments, races or ghosts.
 try{store.setItem(storageKey,JSON.stringify(settings(value)));return true}
 catch{return false}
}
function point(rect,rotated,x,y){
 return rotated?{x:y-rect.top,y:rect.right-x}:{x:x-rect.left,y:y-rect.top}
}
function defaults(w,h){
 const wheel=clamp(Math.min(w*.122,h*.228),54,120);
 const drift=clamp(Math.min(w*.136,h*.25),62,128);
 const small=clamp(Math.min(w*.088,h*.164),44,86);
 const reset=clamp(Math.min(w*.079,h*.128),44,62);
 const gap=clamp(w*.016,8,20),side=clamp(w*.039,12,58),base=h-clamp(h*.056,10,52);
 const outer=w-side-drift/2,inner=w-side-drift-gap-small/2;
 const row=base-small/2,high=base-drift-gap-small/2;
 const make=(x,y,d)=>({x,y,d});
 return {
  left:make(side+wheel/2,base-wheel*.46,wheel),
  right:make(side+wheel*1.5+gap,base-wheel*.46,wheel),
  reset:make(Math.max(reset/2+7,side*.62+reset/2),h*.48,reset),
  brake:make(inner,row,small),
  boost:make(inner,Math.max(h*.51+small/2,base-drift*.83-gap-small/2),small),
  drift:make(outer,base-drift/2,drift),
  gas:make(outer,high,small)
 }
}
function overlap(a,b){
 // Round touch targets and the rounded shoulders of the steering keys.
 const radius=p=>p.d*(steering(p.key)?.54:.5);
 return Math.hypot(a.x-b.x,a.y-b.y)<radius(a)+radius(b)+2-.01
}
function fit(p,w,h){
 const rad=p.angle*Math.PI/180;
 const c=Math.abs(Math.cos(rad)),s=Math.abs(Math.sin(rad));
 const rx=steering(p.key)?(c*p.d+s*p.height)/2:p.d/2;
 const ry=steering(p.key)?(s*p.d+c*p.height)/2:p.d/2;
 // Keep a strip clear for pause, sound and the editor toolbar.
 return {...p,x:clamp(p.x,rx+3,w-rx-3),y:clamp(p.y,ry+Math.min(56,h*.2),h-ry-3)}
}
function free(p,placed,w,h){
 const available=q=>!placed.some(other=>overlap(q,other));
 if(available(p))return p;
 // Snap to the closest free spot on release. Browser toolbar resizes can
 // bring formerly separated controls together; do not overwrite preferences.
 for(let r=4;r<Math.hypot(w,h);r+=4){
  for(let i=0;i<24;i++){
   const a=i*Math.PI/12;
   const q=fit({...p,x:p.x+r*Math.cos(a),y:p.y+r*Math.sin(a)},w,h);
   if(available(q))return q
  }
 }
 return p
}
function layout(w,h,config,dragging){
 const preset=defaults(w,h),placed=[],result={};
 // Deliberately placed controls win over default positions.
 const ordered=keys.filter(k=>k!=='gas'||!config.auto)
  .sort((a,b)=>Number(config.controls[b]?.x!=null)-Number(config.controls[a]?.x!=null));
 for(const key of ordered){
  const base=preset[key],custom=config.controls[key]||{};
  const d=Math.max(44,base.d*(custom.scale??100)/100);
  const p=fit({key,d,height:steering(key)?d*.92:d,angle:custom.angle??0,
   x:custom.x==null?base.x:custom.x*w,y:custom.y==null?base.y:custom.y*h},w,h);
  const q=key===dragging?p:free(p,placed,w,h);
  if(key!==dragging&&placed.some(other=>overlap(q,other))&&Object.keys(config.controls).length){
   // Tiny split-screen views may not fit seven enlarged keys. Use the
   // default layout temporarily without changing the driver's saved setup.
   return layout(w,h,settings(null,config.auto))
  }
  result[key]=q;
  if(key!==dragging)placed.push(q)
 }
 return result
}
const api={keys,storageKey,load,save,settings,point,layout,overlap};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else window.TouchLayout=api
})();
