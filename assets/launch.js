// Run before the landing page paints. Only an installed Apple app or our APK
// can show this sequence. A web link (even ?launch=app) cannot opt in.
(() => {
 'use strict';
 const root=document.documentElement,layer=document.getElementById('kartLaunch');
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const installed=apple&&(navigator.standalone===true||matchMedia('(display-mode: standalone)').matches);
 if(!layer||(!installed&&root.dataset.androidApp!=='true'))return;
 const params=new URL(location.href).searchParams;
 const nav=performance.getEntriesByType?.('navigation')[0];
 if(['room','board','setup','lang'].some(key=>params.has(key))||
    nav?.type==='reload'||nav?.type==='back_forward'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;

 // Hold the lobby until the lights go out. Keep the curtain in place while
 // HTML is parsing, but never depend on a CSS event to make the page usable.
 window.kartIntro=new Promise(resolve=>{
  let finished=false,requested=false;
  function finish(){
   if(finished)return;
   finished=true;
   clearTimeout(fallback);
   clearTimeout(limit);
   layer.hidden=true;
   root.classList.remove('kartStarting');
   document.removeEventListener('keydown',skip,true);
   document.removeEventListener('visibilitychange',background);
   window.removeEventListener('pagehide',finish);
   resolve()
  }
  function dismiss(){
   if(finished||requested)return;
   requested=true;
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',finish,{once:true});
   else finish()
  }
  function skip(e){
   if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();e.stopImmediatePropagation();dismiss()}
  }
  function background(){if(document.hidden)finish()}
  const fallback=setTimeout(dismiss,2050),limit=setTimeout(finish,4200);
  layer.addEventListener('animationend',e=>{if(e.animationName==='gridDepart')dismiss()});
  layer.addEventListener('click',dismiss,{once:true});
  document.addEventListener('keydown',skip,true);
  document.addEventListener('visibilitychange',background);
  window.addEventListener('pagehide',finish,{once:true});
  root.classList.add('kartStarting');
  layer.hidden=false
 })
})();
