// Run before the landing page paints. Only an installed Apple app or our APK
// can show this sequence. A web link (even ?launch=app) cannot opt in.
(() => {
 'use strict';
 const root=document.documentElement,layer=document.getElementById('kartLaunch');
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const installed=apple&&(navigator.standalone===true||
  ['standalone','fullscreen','minimal-ui'].some(mode=>matchMedia('(display-mode: '+mode+')').matches));
 if(!layer||(!installed&&root.dataset.androidApp!=='true'))return;
 const url=new URL(location.href);
 const nav=performance.getEntriesByType?.('navigation')[0];
 if(document.hidden||url.hash||['room','board','track','setup','lang'].some(key=>url.searchParams.has(key))||
    nav?.type==='reload'||nav?.type==='back_forward'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const canvas=document.getElementById('launchFilm'),button=document.getElementById('launchAudio');
 if(!canvas||!window.drawKartIntro)return;
 const duration=12.4;
 const clipAt=7.84;

 // An iPhone may keep the first resume() pending until a tap. A later attempt
 // wins, and starts at the current film time even if synthesis took a while.
 function ignition(elapsed){
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!button)return;
  if(!Context||!window.kartIgnitionSound){button.hidden=true;return}
  const key='apex.introMuted';
  let ctx,buffer,voice,pass,clip,ticket=0,muted=false,language=navigator.language;
  try{
   muted=localStorage.getItem(key)==='1';
   language=localStorage.getItem('apex.lang')||language
  }catch{}
  function reflect(){
   button.querySelector('use').setAttribute('href',voice?'#sound':'#silent');
   button.setAttribute('aria-pressed',String(!!voice));
   button.setAttribute('aria-label',/^zh/i.test(language)?
    (voice?'关闭开屏音效':'开启开屏音效'):(voice?'Mute intro':'Unmute intro'))
  }
  // Start the intro immediately. Schedule the recording on the same audio
  // clock even if decoding completes late or the viewer unmutes mid-pass.
  async function playPass(attempt,origin){
   if(!window.fetch)return;
   try{
    clip??=window.fetch('assets/launch-flyby.wav')
     .then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()})
     .then(bytes=>ctx.decodeAudioData(bytes));
    const audio=await clip;
    if(ticket!==attempt||!voice||elapsed()>=duration)return;
    const when=origin+clipAt,now=ctx.currentTime,offset=Math.max(0,now-when);
    if(offset>=audio.duration)return;
    const track=ctx.createBufferSource();
    track.buffer=audio;
    track.connect(ctx.destination);
    track.start(Math.max(now,when),offset);
    pass=track
   }catch{clip=null}
  }
  function silence(){
   ticket++;
   if(pass){
    try{pass.stop();pass.disconnect()}catch{}
    pass=null
   }
   if(voice){
    try{voice.stop();voice.disconnect()}catch{}
    voice=null
   }
  }
  async function play(){
   const attempt=++ticket;
   try{
    if(!ctx)ctx=new Context();
    if(ctx.state!=='running')await ctx.resume();
    if(ticket!==attempt||ctx.state!=='running'||elapsed()>=duration)return;
    if(!buffer){
     const [left,right]=window.kartIgnitionSound();
     buffer=ctx.createBuffer(2,left.length,32000);
     buffer.getChannelData(0).set(left);
     buffer.getChannelData(1).set(right)
    }
    const offset=elapsed();
    if(offset>=duration)return;
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    source.connect(ctx.destination);
    const origin=ctx.currentTime-offset;
    source.start(0,offset);
    voice=source;
    playPass(attempt,origin);
    reflect()
   }catch{
    // Autoplay denial or an unavailable audio device must not block the film.
    if(ticket===attempt)reflect()
   }
  }
  function toggle(event){
   event.stopPropagation();
   muted=!!voice;
   try{localStorage.setItem(key,muted?'1':'0')}catch{}
   if(muted){silence();reflect()}else play()
  }
  reflect();
  button.addEventListener('click',toggle);
  if(!muted)play();
  return ()=>{
   button.removeEventListener('click',toggle);
   silence();
   try{ctx?.close()?.catch(()=>{})}catch{}
  }
 }

 // Paint over the homepage as it loads. The page remains usable even if
 // canvas rendering fails or WebKit stops issuing animation frames.
 window.kartIntro=new Promise(resolve=>{
  let finished=false,requested=false,frame,stopSound;
  function stop(){
   if(frame!==undefined)cancelAnimationFrame(frame);
   if(stopSound){stopSound();stopSound=null}
  }
  function finish(){
   if(finished)return;
   finished=true;
   stop();
   clearTimeout(fallback);
   clearTimeout(limit);
   layer.hidden=true;
   root.classList.remove('kartStarting');
   canvas.width=canvas.height=1;
   layer.removeEventListener('click',dismiss);
   document.removeEventListener('DOMContentLoaded',finish);
   document.removeEventListener('keydown',skip,true);
   document.removeEventListener('visibilitychange',background);
   window.removeEventListener('pagehide',finish);
   resolve()
  }
  function dismiss(){
   if(finished||requested)return;
   requested=true;
   stop();
   if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',finish,{once:true});
   else finish()
  }
  function skip(e){
   if(e.target===button&&e.key!=='Escape')return;
   if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();e.stopImmediatePropagation();dismiss()}
  }
  function background(){if(document.hidden)finish()}
  const fallback=setTimeout(dismiss,duration*1000+500),limit=setTimeout(finish,duration*1000+2600);
  layer.addEventListener('click',dismiss);
  document.addEventListener('keydown',skip,true);
  document.addEventListener('visibilitychange',background);
  window.addEventListener('pagehide',finish,{once:true});
  root.classList.add('kartStarting');
  layer.hidden=false;
  try{
   const ctx=canvas.getContext('2d');
   const paths=Array.from(document.querySelectorAll('#logo path'),p=>new Path2D(p.getAttribute('d')));
   if(!ctx||paths.length!==7){finish();return}
   const start=performance.now(),elapsed=()=>(performance.now()-start)/1000;
   function draw(){
    if(requested||finished)return;
    try{
     const t=elapsed();
     if(t>=duration){dismiss();return}
     // CSS rotates the stage in portrait. Its untransformed box is still
     // landscape. Recheck it each frame to follow rotation and Split View.
     const w=layer.clientWidth,h=layer.clientHeight;
     if(w&&h){
      const ratio=Math.min(window.devicePixelRatio||1,1920/w,1080/h);
      const width=Math.round(w*ratio),height=Math.round(h*ratio);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      layer.style.opacity=window.drawKartIntro(ctx,width,height,t,paths)
     }
     frame=requestAnimationFrame(draw)
    }catch{finish()}
   }
   draw();
   if(!finished&&!requested)stopSound=ignition(elapsed)
  }catch{finish()}
 })
})();
