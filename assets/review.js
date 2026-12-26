// Playback reads its own timeline. The room, timing clock and driving controls
// keep no references to the interpolated poses drawn here.
(() => {
 'use strict';
 const $=id=>document.getElementById(id), T=window.kartT, sound=window.KartSound;
 const panel=$('replayPanel'), play=$('replayPlay'), seek=$('replaySeek');
 const follow=$('replayFocus'), speed=$('replaySpeed'), back=$('replayBack');
 const shots=Array.from(panel.querySelectorAll('[data-shot]'));
 const rates=[1,1.5,2,.25,.5];
 const stamp=t=>RaceTiming.time(t).slice(0,-2);
 let tape,view,result,backToResults,frame,last,at,seat,shot,rate,playing,muted,drag;
 const active=()=>!!tape;
 function volume(){sound.mute(muted||!playing||!!drag||document.hidden)}
 function clock(){
  const value=stamp(at);
  if($('replayNow').textContent!==value){
   $('replayNow').textContent=value;
   seek.setAttribute('aria-valuetext',value+' / '+stamp(tape.duration));
  }
  seek.setAttribute('aria-valuenow',String(Math.round(at*1000)/1000));
  seek.style.setProperty('--watched',100*at/tape.duration+'%');
 }
 function buttons(){
  const current=playing&&!drag;
  play.dataset.playing=String(current);
  play.title=current?T('暂停','Pause'):at>=tape.duration?T('从头回放','Replay from start'):T('播放','Play');
  play.setAttribute('aria-label',play.title);
  speed.textContent=rates[rate]+'×';
  speed.setAttribute('aria-label',T('回放速度 ','Playback speed ')+speed.textContent);
  follow.dataset.seat=seat;
  follow.querySelector('b').textContent=seat?'02':'01';
  follow.title=seat?T('跟随蓝车，点击切换至红车','Following blue. Switch to red'):T('跟随红车，点击切换至蓝车','Following red. Switch to blue');
  follow.setAttribute('aria-label',follow.title);
  for(const btn of shots)btn.setAttribute('aria-pressed',Number(btn.dataset.shot)===shot);
  volume()
 }
 function marks(){
  const node=$('replayLaps');
  node.replaceChildren();
  let total=0;
  for(const lap of result.cars[seat].lapTimes){
   total+=lap;
   if(total>=tape.duration-.2)break;
   const marker=document.createElement('span');
   marker.style.left=100*total/tape.duration+'%';node.append(marker);
  }
 }
 function draw(dt){
  const state=tape.sample(at);
  view.race(state,seat,dt,shot);
  if(playing&&!drag&&!document.hidden)sound.update(state,seat,dt);
  clock()
 }
 function tick(now){
  frame=0;
  if(!active()||!playing||drag||document.hidden)return;
  const dt=Math.max(0,(now-last)/1000)*rates[rate];last=now;
  at=Math.min(at+dt,tape.duration);
  draw(Math.min(dt,.12));
  if(at>=tape.duration){playing=false;buttons()}
  else frame=requestAnimationFrame(tick)
 }
 function schedule(){
  cancelAnimationFrame(frame);last=performance.now();
  if(playing&&!drag&&!document.hidden)frame=requestAnimationFrame(tick)
 }
 function go(time){
  at=Math.max(0,Math.min(time,tape.duration));
  if(!drag&&at===tape.duration)playing=false;
  view.reset();buttons();draw(0);schedule()
 }
 function toggle(){
  if(!active()||drag)return;
  playing=!playing;
  if(playing&&at>=tape.duration){go(0);return}
  buttons();schedule()
 }
 function switchCamera(next){
  if(!active()||drag)return;
  shot=next;view.reset();buttons();draw(0);schedule()
 }
 function scrub(e){
  // A portrait browser rotates the entire surface 90 degrees clockwise.
  const r=seek.getBoundingClientRect();
  const t=r.height>r.width?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;
  go(t*tape.duration)
 }
 seek.onpointerdown=e=>{
  if(!active()||drag||e.button!==0)return;
  e.preventDefault();drag={id:e.pointerId};
  seek.setPointerCapture(e.pointerId);scrub(e)
 };
 seek.onpointermove=e=>{if(drag?.id===e.pointerId)scrub(e)};
 // Prevent momentum scrolling from swallowing the first tap after a fast scrub.
 seek.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 function release(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(e.type==='pointerup')scrub(e);
  drag=null;if(at>=tape.duration)playing=false;
  buttons();schedule()
 }
 seek.onpointerup=seek.onpointercancel=seek.onlostpointercapture=release;
 play.onclick=toggle;
 follow.onclick=()=>{if(active()&&!drag){seat=1-seat;marks();switchCamera(shot)}};
 speed.onclick=()=>{if(active()){rate=(rate+1)%rates.length;buttons()}};
 shots.forEach(btn=>btn.onclick=()=>switchCamera(+btn.dataset.shot));
 function stop(){
  if(!active())return;
  cancelAnimationFrame(frame);
  drag=tape=view=result=backToResults=null;panel.hidden=true;sound.stop()
 }
 back.onclick=()=>{if(active()){const done=backToResults;stop();done()}};
 function keyboard(e){
  if(e.code==='Escape'){e.preventDefault();back.click();return}
  if(drag||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='Space'){
   if(e.target.tagName==='BUTTON'&&e.target!==play)return;
   e.preventDefault();if(!e.repeat)toggle();return
  }
  const moves={ArrowRight:at+5,ArrowLeft:at-5,Home:0,End:tape.duration};
  if(Object.hasOwn(moves,e.code)){e.preventDefault();go(moves[e.code])}
 }
 document.addEventListener('visibilitychange',()=>{
  if(active()){volume();schedule()}
 });
 const redraw=()=>{if(active()&&!playing)draw(0)};
 if(window.ResizeObserver)new ResizeObserver(redraw).observe($('track'));
 else window.addEventListener('resize',redraw);
 function start(args){
  stop();
  tape=args.tape;view=args.view;seat=args.player;result=args.state;muted=args.muted;backToResults=args.back;
  shot=5;at=rate=0;playing=true;panel.hidden=false;
  $('replayEnd').textContent=stamp(tape.duration);
  seek.setAttribute('aria-valuemax',String(Math.round(tape.duration*1000)/1000));
  view.reset();sound.start();marks();buttons();draw(0);schedule();
  play.focus({preventScroll:true})
 }
 window.KartReview={start,stop,keyboard,get active(){return active()},mute(value){muted=value;volume()}};
})();
