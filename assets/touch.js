// The race, the layout editor and the phone illustration share one geometry.
(() => {
'use strict';
const L=window.TouchLayout,T=window.kartT;
const coarse=matchMedia('(pointer:coarse)');
const live=document.querySelector('#hud .touch');
const buttons=Array.from(live.querySelectorAll('[data-key]'));
const names={left:T('左转','Left'),right:T('右转','Right'),reset:T('回正','Reset'),
 drift:T('漂移','Drift'),boost:T('氮气','Nitro'),brake:T('刹车','Brake'),gas:T('油门','Gas')};
let store;
try{store=window.localStorage}catch{}
let current=L.load(store);
const padCopy=()=>{
 const group=document.createElement('div');
 group.className='kartPad';
 for(const source of buttons){
  const b=source.cloneNode(true);
  b.type='button';
  b.hidden=false;
  b.setAttribute('aria-label',names[b.dataset.key]);
  group.append(b)
 }
 return group
};
function draw(group,layout){
 for(const b of group.querySelectorAll('[data-key]')){
  const p=layout[b.dataset.key];
  b.hidden=!p;
  if(!p)continue;
  for(const k of ['x','y','d','height'])b.style.setProperty('--pad-'+k,p[k].toFixed(2)+'px');
  b.style.setProperty('--pad-angle',p.angle+'deg')
 }
}
function refresh(){
 const w=live.clientWidth,h=live.clientHeight;
 if(!coarse.matches||!w||!h)return;
 draw(live,L.layout(w,h,current))
}
live.classList.add('kartPad');
live.dataset.layout='true';
const panel=document.createElement('dialog');
panel.id='touchEditor';
panel.setAttribute('aria-labelledby','layoutTitle');
panel.innerHTML=`
 <div class="layoutView">
  <div class="layoutBounds">
   <div class="layoutHead">
    <button type="button" id="layoutCancel" autofocus>${T('取消','Cancel')}</button>
    <h3 id="layoutTitle">${T('触控布局','Touch layout')}</h3>
    <label class="layoutAuto">${T('自动油门','Auto gas')}<input type="checkbox" role="switch" id="layoutAuto"></label>
    <button type="button" id="layoutReset">${T('恢复默认','Defaults')}</button>
    <button type="button" id="layoutSave">${T('保存','Save')}</button>
   </div>
   <div class="layoutTools">
    <label class="layoutKey"><select id="layoutKey" aria-label="${T('调整按键','Select control')}"></select>
     <svg width="12" height="8" aria-hidden="true" viewBox="0 0 12 8"><path d="m1 1 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
    </label>
    <div class="layoutAdjust"><label for="layoutSize">${T('大小','Size')}</label><output for="layoutSize"></output>
     <input id="layoutSize" type="range" min="75" max="150" step="5"></div>
    <div class="layoutAdjust"><label for="layoutAngle">${T('旋转','Angle')}</label><output for="layoutAngle"></output>
     <input id="layoutAngle" type="range" min="-180" max="180" step="5"></div>
    <button type="button" id="layoutOne" aria-label="${T('重置所选按键','Reset selected control')}">
     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/></svg>
    </button>
   </div>
   <div class="layoutHint" role="status"></div>
  </div>
  <div class="touchGaugeSample" aria-hidden="true"></div>
  <i class="layoutMark" aria-hidden="true">IceDuD</i>
 </div>`;
const $=selector=>panel.querySelector(selector);
const bounds=$('.layoutBounds'),pad=padCopy(),chooser=$('#layoutKey');
const gas=$('#layoutAuto'),size=$('#layoutSize'),angle=$('#layoutAngle');
const tip=$('.layoutHint'),tools=$('.layoutTools');
const help=T('拖动按键调整位置','Drag a control to move it');
const choices=new Map();
for(const key of L.keys){
 const option=new Option(names[key],key);
 choices.set(key,option);chooser.add(option)
}
bounds.append(pad);
document.body.append(panel);
let selected='drift',draft,drag,preview;
function select(key){
 selected=key;
 chooser.value=key;
 for(const b of pad.children)b.setAttribute('aria-pressed',String(b.dataset.key===key));
 const c=draft.controls[key];
 size.value=c?.scale??100;
 angle.value=c?.angle??0;
 readout()
}
function readout(){
 for(const [input,suffix] of [[size,'%'],[angle,'°']]){
  const value=+input.value;
  input.parentElement.querySelector('output').textContent=value+suffix;
  input.setAttribute('aria-valuetext',value+suffix);
  input.style.setProperty('--fraction',100*(value-input.min)/(input.max-input.min)+'%')
 }
}
function render(){
 if(!panel.open||!pad.clientWidth||!pad.clientHeight)return;
 preview=L.layout(pad.clientWidth,pad.clientHeight,draft,drag?.key);
 draw(pad,preview);
 // The inspector follows the selection to the opposite half of the screen.
 const p=preview[selected];
 if(!drag&&p)tools.classList.toggle('lower',p.y-p.height/2<tools.offsetHeight+63);
}
function setup(){
 gas.checked=draft.auto;
 choices.get('gas').disabled=choices.get('gas').hidden=draft.auto;
 if(draft.auto&&selected==='gas')selected='drift';
 select(selected);render()
}
function done(e){
 if(!drag||e&&drag.id!==e.pointerId)return;
 drag=null;
 panel.classList.remove('moving');
 render()
}
function moveTo(x,y){
 const w=pad.clientWidth,h=pad.clientHeight;
 if(!w||!h)return;
 const entry=draft.controls[selected]??={};
 entry.x=Math.max(0,Math.min(1,x/w));
 entry.y=Math.max(0,Math.min(1,y/h));
 render();
 // Store the displayed edge-constrained position instead of an offscreen point.
 entry.x=preview[selected].x/w;
 entry.y=preview[selected].y/h
}
function localPoint(e){
 return L.point(pad.getBoundingClientRect(),getComputedStyle($('.layoutView')).transform!=='none',e.clientX,e.clientY)
}
for(const b of pad.children){
 const key=b.dataset.key;
 b.onpointerdown=e=>{
  if(e.button!==0||drag||!preview?.[key])return;
  e.preventDefault();
  const p=localPoint(e);
  select(key);
  drag={id:e.pointerId,key,dx:p.x-preview[key].x,dy:p.y-preview[key].y};
  try{b.setPointerCapture(e.pointerId)}catch{}
  panel.classList.add('moving')
 };
 b.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const p=localPoint(e);
  moveTo(p.x-drag.dx,p.y-drag.dy)
 };
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=done;
 b.onclick=()=>{if(!drag){select(key);render()}};
 b.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta)return;
  e.preventDefault();select(key);
  const step=e.shiftKey?10:1;
  moveTo(preview[key].x+delta[0]*step,preview[key].y+delta[1]*step)
 }
}
chooser.onchange=()=>{done();select(chooser.value);render()};
gas.onchange=()=>{done();draft.auto=gas.checked;setup()};
size.oninput=angle.oninput=()=>{
 const c=draft.controls[selected]??={};
 c.scale=+size.value;c.angle=+angle.value;
 readout();render()
};
$('#layoutOne').onclick=()=>{done();delete draft.controls[selected];select(selected);render()};
$('#layoutReset').onclick=()=>{done();draft=L.settings(null);setup()};
$('#layoutCancel').onclick=()=>panel.close();
$('#layoutSave').onclick=()=>{
 done();
 const retained=L.save(store,draft);
 current=L.settings(draft);
 refresh();
 window.dispatchEvent(new Event('bindingschange'));
 if(retained)panel.close();
 else{
  tip.textContent=T('无法写入本机，仅本次有效。','Storage unavailable. This session only.');
  $('#layoutCancel').textContent=T('关闭','Close')
 }
};
panel.onclose=()=>{if(!panel.open){done();draft=null}};
panel.oncontextmenu=e=>e.preventDefault();
function open(){
 if(panel.open)return;
 draft=L.settings(current);
 tip.textContent=help;
 $('#layoutCancel').textContent=T('取消','Cancel');
 selected='drift';
 panel.showModal();setup()
}
function resize(){
 refresh();
 if(panel.open){done();render()}
}
if(window.ResizeObserver){
 const observer=new ResizeObserver(resize);
 observer.observe(live);observer.observe(bounds)
}
window.addEventListener('resize',resize);
coarse.addEventListener?.('change',()=>{
 if(!coarse.matches&&panel.open)panel.close();
 refresh()
});
window.addEventListener('blur',()=>done());
function illustrate(container,pick){
 const group=padCopy();
 group.classList.add('layoutDemo');
 draw(group,L.layout(844,390,L.settings()));
 for(const b of group.children){
  const key=b.dataset.key;
  b.dataset.pad=['left','right'].includes(key)?'steer':key;
  b.tabIndex=-1;
  b.onclick=()=>pick(b.dataset.pad)
 }
 group.insertAdjacentHTML('afterbegin','<div class="sampleNitro" aria-hidden="true"></div><i class="layoutMark" aria-hidden="true">IceDuD</i>');
 container.append(group);
 const rescale=()=>group.style.transform='scale('+container.clientWidth/844+')';
 if(window.ResizeObserver)new ResizeObserver(rescale).observe(container);
 else window.addEventListener('resize',rescale);
 rescale()
}
window.TouchControls={illustrate,open,isOpen:()=>panel.open,close:()=>{if(panel.open)panel.close()},
 autoGas:()=>current.auto,refresh};
})();
