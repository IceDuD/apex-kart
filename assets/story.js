// Native sticky reels own positioning. Animate only the two panels that share
// the viewport. Keyboard, wheel, inertia and touch all use the same scrollY.
(() => {
'use strict';
const root = document.documentElement;
const main = document.querySelector('main');
const header = document.querySelector('body > header');
const menu = header.querySelector('.chapters');
const links = Array.from(header.querySelectorAll('nav a'));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer:coarse)');
const race = document.querySelector('#race');
const car = document.querySelector('#model3d');
const chapters = Array.from(main.children, node => ({
  node,
  pin: node.querySelector('.pin'),
  reel: node.querySelector('.reel'),
  copy: Array.from(node.querySelectorAll('.beat')),
  hint: node.querySelector('#iosHint'),
  visual: node.querySelector('.visual'),
  scenery: node.querySelector('.scenery'),
  trace: node.querySelector('.circuitMap path,#pbSegments'),
  previous: null
}));
for (const c of chapters) {
  c.node.style.setProperty('--tone', c.node.dataset.tone);
}

function closeMenu() {
  header.classList.remove('navMenu');
  menu.setAttribute('aria-expanded', 'false');
}
menu.addEventListener('click', e => {
  e.stopPropagation(); // The Home Screen grip normally closes on any toolbar button.
  const open = header.classList.toggle('navMenu');
  menu.setAttribute('aria-expanded', String(open));
  if (open && !e.detail) links[0].focus({preventScroll:true});
});
document.addEventListener('click', closeMenu);
document.addEventListener('keydown', e => {
  if(e.key !== 'Escape' || !header.classList.contains('navMenu')) return;
  closeMenu();
  if (!root.classList.contains('appNav')) menu.focus({preventScroll:true});
});
header.addEventListener('focusout', e => {
  if(e.relatedTarget && !header.contains(e.relatedTarget)) closeMenu();
});

let queued=0, dirty=true, active=-1, height=1, position=null, measuredWidth=0, resizeTimer=0;
const clamp = x => Math.max(0,Math.min(1,x));
function fade(from,to,x){
  const t=clamp((x-from)/(to-from));
  return t*t*(3-2*t);
}
function request(){
  if(!queued)queued=requestAnimationFrame(draw);
}
function remeasure(){clearTimeout(resizeTimer);dirty=true;request()}
// The collapsing browser bars can resize every pin on every frame. The
// chapter spacing is in svh, so only a new width needs immediate anchoring.
function resize(){
  if(!coarse.matches || innerWidth!==measuredWidth)return remeasure();
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(remeasure,140);
}
function measure(){
  const old=chapters[1].top, y=window.scrollY;
  measuredWidth=innerWidth;
  height=parseFloat(getComputedStyle(chapters[0].pin).minHeight)||root.clientHeight;
  for(const c of chapters){
    c.top=c.node.getBoundingClientRect().top+y;
    c.extra=Math.max(0,c.pin.getBoundingClientRect().height-height);
    if(c.alpha)c.previous=null;
  }
  for(const [i,c] of chapters.entries()){
    const next=chapters[i+1];
    c.travel=next?Math.max(1,next.top-c.top-c.extra):0;
    // Leave real reading space for descriptions taller than the viewport.
    if(coarse.matches && c.extra>1)c.node.style.setProperty('--read-area','calc(100dvh + '+c.extra+'px)');
    else c.node.style.removeProperty('--read-area');
  }
  syncMotion();
  // A rotation changes the distance between anchors. Retain the same frame,
  // including the reading position inside an open, taller-than-screen panel.
  if(position && Math.abs(chapters[1].top-old)>2){
    const c=chapters[position.i];
    const target=c.top+Math.min(position.read,c.extra)+position.t*c.travel;
    window.scrollTo({top:target,behavior:'instant'});
  }
  dirty=false;
}
function activate(index) {
  if(index===active)return;
  active=index;
  const current=chapters[index].node;
  header.classList.toggle('paper',['karts','ranking','mobile','guide'].includes(current.id));
  for(const a of links) {
    const on=a.hash==='#'+current.id;
    a.classList.toggle('active',on);
    if(on)a.setAttribute('aria-current','location');
    else a.removeAttribute('aria-current');
  }
}
function locate(y){
  let i=0;
  while(i+1<chapters.length && chapters[i+1].top<=y)i++;
  const c=chapters[i], dy=y-c.top;
  return {i,read:Math.min(c.extra,Math.max(0,dy)),t:c.travel?clamp((dy-c.extra)/c.travel):0};
}
// Use the same key poses for compositor scrolling and the rAF fallback.
// A taller chapter has two identical centre poses while the user reads it.
function pose(kind,d){
  const a=Math.abs(d);
  const move='translate3d(0,'+(d*height*(kind==='copy' ? .085 : .07)).toFixed(2)+'px,0)';
  if(kind==='copy')return {transform:move,opacity:1-(d>0?fade(.36,.51,a):fade(.37,.49,a))};
  if(kind==='scenery')return {transform:move+' scale('+(1+.28*a)+')'};
  return {transform:move+' scale('+(1-.19*d)+')',opacity:d>0?1:1-fade(.32,.44,a)};
}
let motionKey='',motions=[];
function syncMotion(){
  const use=coarse.matches && !reduced.matches && typeof ScrollTimeline==='function' &&
    typeof Animation==='function' && 'rangeStart' in Animation.prototype;
  const key=use?[height,...chapters.flatMap(c=>[c.top,c.extra])].join(','):'';
  if(key===motionKey)return;
  motionKey=key;
  for(const motion of motions)motion.cancel();
  motions=[];
  if(!use)return;
  try{
    const timeline=new ScrollTimeline({source:document.scrollingElement,axis:'y'});
    for(const [i,c] of chapters.entries()){
      const before=chapters[i-1]?.travel;
      const points=[[c.top,0]];
      if(before)for(const d of [.36,.40,.435,.47,.51,.60])points.unshift([c.top-d*before,d]);
      if(c.extra)points.push([c.top+c.extra,0]);
      if(c.travel)for(const d of [.32,.35,.37,.4,.43,.46,.49,.60])points.push([c.top+c.extra+d*c.travel,-d]);
      const from=points[0][0],to=points.at(-1)[0];
      // Pixel offsets keep native motion in sync with scrollY even while
      // the bottom toolbar changes the scrollable percentage of the page.
      const rangeStart=from+'px',rangeEnd=to+'px';
      for(const [kind,layers] of [['copy',c.copy],['visual',[c.visual]],['scenery',[c.scenery]]]){
        const frames=points.map(([y,d])=>({offset:clamp((y-from)/(to-from)),...pose(kind,d)}));
        for(const layer of layers){
          if(!layer)continue;
          const motion=layer.animate(frames,{timeline,rangeStart,rangeEnd,duration:'auto'});
          motions.push(motion);
          if(motion.timeline!==timeline)throw Error('Unsupported scroll timeline');
        }
      }
    }
  }catch{
    for(const motion of motions)motion.cancel();
    motions=[];
  }
}
// Each panel has an opaque backdrop. Fade in only the upper one so the
// mid-point stays fully illustrated, even when someone stops there.
function paint(c,d,read=0){
  if(c.previous===d && c.read===read)return;
  c.previous=d;c.read=read;
  const incoming=d>0, a=Math.abs(d);
  const alpha=incoming?fade(.405,.555,1-a):+(a<.60);
  const live=incoming?a<=.50:a<.50;
  if(c.live!==live){
    c.live=live;
    c.pin.classList.toggle('offstage',!live);
  }
  if(c.alpha!==alpha){
    c.alpha=alpha;
    c.pin.style.opacity=alpha;
    if(!alpha)c.pin.style.transform='';
  }
  if(!alpha)return;

  // Only oversize panels need a reading offset. The normal path never
  // compensates for scroll with a JavaScript position update.
  if(c.extra || c.pin.style.transform){
    const offset=Math.min(read,c.travel*(1-a));
    c.pin.style.transform=offset?'translate3d(0,'+(-offset)+'px,0)':'';
  }
  if(!motions.length){
    const copy=pose('copy',d);
    for(const item of c.copy)Object.assign(item.style,copy);
    if(c.scenery)Object.assign(c.scenery.style,pose('scenery',d));
    if(c.visual)Object.assign(c.visual.style,pose('visual',d));
  }
  if(c.hint && !c.hint.hidden)c.hint.style.opacity=pose('copy',d).opacity;
  if(c.trace){
    const trace=1-fade(0,.58,a);
    const step=coarse.matches?Math.round(trace*36)/36:trace;
    if(step!==c.step){c.trace.style.setProperty('--trace',step);c.step=step}
  }
  if(c.node.id==='karts' && d>-.44)car?.dispatchEvent(new CustomEvent('showcaseTurn',{detail:d*1.48}));
}
function draw(){
  queued=0;
  if(!race.hidden)return;
  if(dirty)measure();
  const y=Math.max(0,window.scrollY);
  const {i,t,read}=position=locate(y);
  activate(i+(t>=.5?1:0));
  if(reduced.matches)return;
  for(let j=0;j<chapters.length;j++){
    if(j===i)paint(chapters[j],-t,read);
    else if(j===i+1)paint(chapters[j],1-t);
    else paint(chapters[j],j<i?-1:1);
  }
}
function mode(){
  root.classList.toggle('rolling',!reduced.matches);
  for(const c of chapters){
    if(coarse.matches && !c.stop){
      c.stop=document.createElement('span');
      c.stop.className='chapterStop';
      c.stop.setAttribute('aria-hidden','true');
      c.node.append(c.stop);
    }
    c.live=c.alpha=c.previous=c.step=null;
    c.pin.classList.remove('offstage');
    c.pin.style.opacity=c.pin.style.transform='';
    for(const layer of [...c.copy,c.hint,c.scenery,c.visual]){
      if(layer)layer.style.opacity=layer.style.transform='';
    }
    c.trace?.style.removeProperty('--trace');
  }
  car?.dispatchEvent(new CustomEvent('showcaseTurn',{detail:0}));
  dirty=true;
  draw();
}
mode();
reduced.addEventListener('change',mode);
coarse.addEventListener('change',mode);
// A shared first-win link should open on the scorecard. Avoid a long
// smooth scroll through the preceding reels while fonts and images settle.
if(window.location?.hash==='#ranking'){
  const ranking=chapters.find(c=>c.node.id==='ranking');
  window.addEventListener('pageshow',event=>{
    if(!event.persisted&&ranking&&race.hidden&&window.location.hash==='#ranking'&&!document.querySelector('dialog[open]')){
      interrupt();
      window.scrollTo({top:ranking.node.getBoundingClientRect().top+window.scrollY,behavior:'instant'});
      request()
    }
  },{once:true});
}
window.addEventListener('pageshow',remeasure);
window.addEventListener('resize',()=>{closeMenu();resize()});
main.addEventListener('toggle',remeasure,true);

// A wheel notch is small compared with a chapter. Wait for the entire
// burst, then finish ONE transition from its starting anchor. A trackpad
// can still skip chapters, reverse direction or interrupt a running glide.
// Native touch snapping follows the finger and stops at the next chapter.
let touching=false, settleTimer=0, lastY=window.scrollY, direction=0, settling=null;
let wheelStart=null;
function settle(){
  clearTimeout(settleTimer);
  const start=wheelStart;
  wheelStart=null;
  if(settling){settling=null;direction=0;return}
  if(touching || !direction || dirty || reduced.matches || !race.hidden ||
     document.hidden || document.querySelector('dialog[open]'))return;
  const y=window.scrollY, {i,t}=locate(y);
  if(t===0 || !chapters[i+1])return;
  const low=chapters[i].top+chapters[i].extra, high=chapters[i+1].top;
  let forward=direction>0;
  if(start!==null){
    const fromEdge=Math.abs(start-(forward?low:high))<3;
    const threshold=fromEdge?Math.min(48,(high-low)*.2):(high-low)*.34;
    forward=forward?y-low>=threshold:high-y<threshold;
  }else if(forward?t<.88:t>.12)return;
  const top=forward?high:low;
  if(Math.abs(top-y)<2)return;
  settling={start,sign:Math.sign(top-y)};
  window.scrollTo({top,behavior:'smooth'});
}
function interrupt(){
  clearTimeout(settleTimer);
  direction=0;
  wheelStart=null;
  if(settling){
    settling=null;
    window.scrollTo({top:window.scrollY,behavior:'instant'});
  }
}
function afterScroll(){
  clearTimeout(settleTimer);
  if(coarse.matches && wheelStart===null)return;
  if(!touching)settleTimer=setTimeout(settle,wheelStart===null?210:155);
}
const passive={passive:true};
window.addEventListener('scroll',()=>{
  const y=window.scrollY;
  if(y!==lastY)direction=Math.sign(y-lastY);
  lastY=y;
  request();
  afterScroll();
},passive);
// Some browsers report scrollend after every separate wheel tick.
window.addEventListener('scrollend',()=>{if(!coarse.matches && wheelStart===null)settle()},passive);
window.addEventListener('touchstart',()=>{touching=true;interrupt()},passive);
function release(e){
  touching=e.touches.length>0;
  if(!touching && direction)afterScroll();
}
window.addEventListener('touchend',release,passive);
window.addEventListener('touchcancel',release,passive);
window.addEventListener('wheel',e=>{
  if(e.ctrlKey || e.metaKey || e.shiftKey || Math.abs(e.deltaY)<=Math.abs(e.deltaX) ||
     touching || !race.hidden || reduced.matches || document.querySelector('dialog[open]'))return;
  if(settling){
    // A second notch just after the quiet period still belongs to the
    // same gesture. Keep its original anchor unless direction reversed.
    const resume=settling.sign===Math.sign(e.deltaY)?settling.start:null;
    interrupt();
    wheelStart=resume;
  }
  if(wheelStart===null)wheelStart=lastY;
  afterScroll();
},passive);
window.addEventListener('keydown',interrupt);
window.addEventListener('pointerdown',interrupt,passive);
if (window.ResizeObserver) {
  const observer = new ResizeObserver(resize);
  for (const c of chapters) observer.observe(c.pin);
}
function raceChanged() {
  main.inert=!race.hidden;
  if(!root.classList.contains('appNav'))header.inert=!race.hidden;
  if(!race.hidden){interrupt();closeMenu()}
  else remeasure();
}
new MutationObserver(raceChanged).observe(race,{attributes:true,attributeFilter:['hidden']});
raceChanged();
// Preserve native keyboard tab order even when a faded panel is pinned.
main.addEventListener('focusin', e=>{
  if(!race.hidden || document.querySelector('dialog[open]') || !e.target.matches(':focus-visible'))return;
  const section=e.target.closest('main > section');
  if(section && (section!==chapters[active]?.node || (position.t>.16 && position.t<.84)))
    section.scrollIntoView({behavior:'instant',block:'start'});
});
})();
