// The landing page plays a local exhibition. It never opens a room, posts a
// time, writes trial records or runs the race result / unlock handlers.
(() => {
'use strict';
function mount(play){
 const $=selector=>document.querySelector(selector),T=window.kartT;
 const buttons=Array.from(document.querySelectorAll('.duelLaps button'));
 const rows=Array.from(document.querySelectorAll('.duelRow'));
 const film=$('.duelFilm'),status=$('#duelStatus'),controls=Array.from(film.querySelectorAll('button'));
 const recording=globalThis.KartExhibition;
 const featured=globalThis.KartFirstWin,watchFirst=$('#firstWinPlay');
 const featuredStatus=$('#firstWinStatus');
 const cache=new Map();
 const retry=()=>T('回放载入失败，请刷新重试。','Replay unavailable. Reload to retry.');
 if(!recording||(watchFirst&&!featured)){
  [...buttons,...controls,watchFirst].filter(Boolean).forEach(b=>b.disabled=true);
  status.textContent=retry();
  return
 }
 // The small timing index comes from the same film. Decode frames only on play.
 const times=featured?featured.seconds.map(car=>car.map(t=>Math.round(t*1000))):recording.times;
 function compare(lap){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===lap)));
  const diff=featured?Math.round((featured.seconds[0][lap]-featured.seconds[1][lap])*1000):times[0][lap]-times[1][lap];
  rows.forEach((row,i)=>{
   row.querySelector('b').textContent=RaceTiming.time(times[i][lap]/1000);
   row.classList.toggle('duelBest',i===0?diff<0:diff>0)
  });
  const delta=(Math.abs(diff)/1000).toFixed(3);
  $('#duelGap').textContent=diff===0?T('并列','Tie'):
   (diff<0?T('红车快 ','Red by '):T('蓝车快 ','Blue by '))+delta+T(' 秒',' s')
 }
 buttons.forEach((button,i)=>button.onclick=()=>compare(i));
 compare(featured?3:0);
 async function watch(button){
  if(film.getAttribute('aria-busy')==='true')return;
  const first=button===watchFirst,source=first?featured:recording;
  const sim=Sim.forTrack(first?0:3),output=first?featuredStatus:status;
  let tape=cache.get(source);
  const available=()=>$('#race').hidden&&!document.querySelector('dialog[open]')&&!document.hidden;
  film.setAttribute('aria-busy','true');
  controls.forEach(b=>b.disabled=true);
  if(watchFirst)watchFirst.disabled=true;
  output.textContent=T('正在准备双车回放…','Preparing replay…');
  try{
   if(!tape){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(!available()){output.textContent='';return}
    const {state,player,duration,track}=KartTape.readRaceFilm(sim,source.text);
    tape={state,player,duration,sample:time=>track.sample(time)};
    cache.set(source,tape);
   }
   output.textContent='';
   if(available())play(sim,tape,first?{fromPage:true,driverNames:[featured.name,T('觉悟','Awakening')]}:null,()=>button.focus({preventScroll:true}),
    button.id==='duelFinal'?Math.max(0,tape.duration-12):0)
  }catch{
   output.textContent=!available()?'':!tape?retry():T('回放载入失败，请检查浏览器是否支持 WebGL 2。','Replay unavailable. Check WebGL 2 support.')
  }finally{
   film.removeAttribute('aria-busy');
   controls.forEach(b=>b.disabled=false);
   if(watchFirst)watchFirst.disabled=false
  }
 }
 controls.forEach(button=>button.onclick=()=>watch(button));
 if(watchFirst)watchFirst.onclick=()=>watch(watchFirst)
}
if(typeof module!=='undefined'&&module.exports)module.exports={mount};
else window.KartDuel={mount};
})();
