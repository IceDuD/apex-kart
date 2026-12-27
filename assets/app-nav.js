// The standalone Home Screen window has no Safari toolbar. Keep the game's
// own header open after a pull, even as iOS bounces the page back to zero.
(() => {
'use strict';
const root=document.documentElement;
const standalone=()=>root.classList.contains('appLaunch')||navigator.standalone===true||
 matchMedia('(display-mode: standalone)').matches;
if(standalone())mount();
else{
 const startup=new MutationObserver(()=>{
  if(standalone()){startup.disconnect();mount()}
 });
 startup.observe(root,{attributes:true,attributeFilter:['class']})
}

function mount(){
 const header=document.querySelector('body > header');
 if(!header||root.classList.contains('appNav'))return;
 const grip=document.createElement('button');
 grip.className='navGrip';
 grip.type='button';
 grip.setAttribute('aria-label',window.kartT('展开顶部导航','Show navigation'));
 header.id=header.id||'appNavigation';
 grip.setAttribute('aria-controls',header.id);
 header.before(grip);
 root.classList.add('appNav');
 const busy=()=>document.querySelector('dialog[open],#race:not([hidden])');
 let start=null;
 function show(open){
  root.classList.toggle('appNavOpen',open);
  header.inert=!open;
  grip.hidden=open;
  grip.setAttribute('aria-expanded',String(open))
 }
 show(false);
 grip.addEventListener('click',e=>{
  if(busy())return;
  show(true);
  if(!e.detail)header.querySelector('a').focus({preventScroll:true})
 });
 document.addEventListener('click',e=>{
  if(e.target!==grip&&(!header.contains(e.target)||e.target.closest('a,button')))show(false)
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&grip.hidden&&!busy()){
   show(false);grip.focus({preventScroll:true})
  }
 });
 // Only follow a single, clearly vertical gesture. Never use scrollY here:
 // it can reverse while the user's finger is already off the screen.
 const passive={passive:true,capture:true};
 document.addEventListener('touchstart',e=>{
  start=null;
  if(e.touches.length!==1||busy()||e.target.closest('input,select,textarea,canvas,dialog,#race,#appDock'))return;
  const p=e.touches[0];
  start={x:p.clientX,y:p.clientY}
 },passive);
 function track(p){
  if(!start||!p)return;
  const dx=Math.abs(p.clientX-start.x),dy=p.clientY-start.y;
  if(dx>14&&dx>Math.abs(dy)){start=null;return}
  if(Math.abs(dy)<Math.max(28,dx*1.35))return;
  start=null;
  if(!busy())show(dy>0)
 }
 document.addEventListener('touchmove',e=>{
  if(e.touches.length!==1)start=null;
  else track(e.touches[0])
 },passive);
 document.addEventListener('touchend',e=>{track(e.changedTouches[0]);start=null},passive);
 document.addEventListener('touchcancel',()=>{start=null},passive)
}
})();
