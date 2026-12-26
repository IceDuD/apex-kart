// The landing page plays a local exhibition. It never opens a room, posts a
// time, writes trial records or runs the race result / unlock handlers.
(() => {
'use strict';
const tickRate=60, delay=72;
async function build(sim,Tape,yieldFrame){
 const state=sim.create('online'),replay=new Tape.Replay();
 state.time=0;
 replay.record(state);
 let tick=0;
 while(state.cars.some(c=>c.finish===null)){
  if(tick>=tickRate*180)throw Error('Exhibition timed out');
  const controls=state.cars.map((_,i)=>i===1&&tick<delay?{}:sim.bot(state,i,4));
  sim.step(state,controls,1/tickRate);
  replay.record(state);
  // Yield regularly so the page stays responsive on phones.
  if(++tick%300===0)await yieldFrame()
 }
 replay.finish(state);
 return {state,player:1,duration:replay.duration,sample:time=>replay.sample(time)}
}

function mount(play){
 const $=selector=>document.querySelector(selector),T=window.kartT;
 const buttons=Array.from(document.querySelectorAll('.duelLaps button'));
 const rows=Array.from(document.querySelectorAll('.duelRow'));
 const film=$('.duelFilm'),status=$('#duelStatus'),controls=Array.from(film.querySelectorAll('button'));
 let lap=0,tape;
 // Seed the comparison with the two measured runs. Refresh from the actual
 // local replay once built, including platform-specific rounding differences.
 let times=[[36674,31324,31189,99187],[36607,32102,30162,98872]];
 function compare(n){
  lap=n;
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===lap)));
  const diff=times[0][lap]-times[1][lap];
  rows.forEach((row,i)=>{
   row.querySelector('b').textContent=RaceTiming.time(times[i][lap]/1000);
   row.classList.toggle('duelBest',i===0?diff<0:diff>0)
  });
  const delta=(Math.abs(diff)/1000).toFixed(3);
  $('#duelGap').textContent=diff===0?T('并列','Tie'):
   (diff<0?T('红车快 ','Red by '):T('蓝车快 ','Blue by '))+delta+T(' 秒',' s')
 }
 buttons.forEach((button,i)=>button.onclick=()=>compare(i));
 compare(0);
 async function watch(button){
  if(film.getAttribute('aria-busy')==='true')return;
  const sim=Sim.forTrack(3);
  const available=()=>$('#race').hidden&&!document.querySelector('dialog[open]')&&!document.hidden;
  const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0)).then(()=>{
   if(!available())throw Error('Interrupted')
  });
  film.setAttribute('aria-busy','true');
  controls.forEach(b=>b.disabled=true);
  status.textContent=T('正在准备双车回放…','Preparing replay…');
  try{
   if(!tape){
    await yieldFrame();
    tape=await build(sim,KartTape,yieldFrame);
    times=tape.state.cars.map(c=>[...c.lapTimes,c.finish].map(t=>Math.round(t*1000)));
    compare(lap);
   }
   status.textContent='';
   if(available())play(sim,tape,null,()=>button.focus({preventScroll:true}),
    button.id==='duelFinal'?Math.max(0,tape.duration-12):0)
  }catch{
   status.textContent=available()?T('回放载入失败，请检查浏览器是否支持 WebGL 2。','Replay unavailable. Check WebGL 2 support.'):''
  }finally{
   film.removeAttribute('aria-busy');
   controls.forEach(b=>b.disabled=false)
  }
 }
 controls.forEach(button=>button.onclick=()=>watch(button))
}
if(typeof module!=='undefined'&&module.exports)module.exports={build,mount};
else window.KartDuel={mount};
})();
