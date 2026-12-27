(() => {
'use strict';
const T=window.kartT;
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const on=(s,fn)=>$(s).addEventListener('click',fn);
const hero=$('.hero'),lobby=$('#lobby'),race=$('#race'),cover=$('#cover'),sound=window.KartSound;
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
if(/Android/i.test(navigator.userAgent)&&!document.documentElement.dataset.androidApp){
 $('#androidDownload').hidden=false;
}
let scene=0,touchX,touchY;
function show(n){
 scene=(n+3)%3;
 hero.dataset.scene=scene;$('.pager b').textContent='0'+(scene+1);
 $$('.art img').forEach((e,i)=>e.classList.toggle('live',scene===i));
 $$('.dots button').forEach((e,i)=>e.setAttribute('aria-pressed',scene===i));
}
on('.prev',()=>show(scene-1));on('.next',()=>show(scene+1));
$$('.dots button').forEach((e,i)=>e.onclick=()=>show(i));
hero.addEventListener('touchstart',e=>{
 touchX=e.touches.length===1?e.touches[0].clientX:null;touchY=e.touches[0].clientY
},{passive:true});
hero.addEventListener('touchend',e=>{
 const d=touchX-e.changedTouches[0].clientX;
 if(touchX!=null&&Math.abs(d)>Math.max(52,Math.abs(touchY-e.changedTouches[0].clientY)*1.4))show(scene+Math.sign(d));
 touchX=null
},{passive:true});
// The illustration shares default race controls but never sends inputs.
const phoneKeys=$$('.phoneKeys button');
function explainPad(key){
 phoneKeys.forEach(b=>b.setAttribute('aria-pressed',b.dataset.pad===key));
 $$('.phoneScreen button').forEach(b=>b.classList.toggle('lit',b.dataset.pad===key));
 $$('.phoneTip').forEach(p=>p.hidden=p.dataset.for!==key)
}
phoneKeys.forEach(b=>b.onclick=()=>explainPad(b.dataset.pad));
TouchControls.illustrate($('.phoneScreen'),explainPad);
explainPad('steer');
const groups=$$('.features details');
function updateKeys(i){$$('kbd').forEach(e=>e.classList.toggle('on',+e.dataset.group===i))}
groups.forEach(g=>g.addEventListener('toggle',()=>{
 if(g.open){groups.filter(v=>v!==g).forEach(v=>v.open=false);updateKeys(Number(g.dataset.keys))}
 else if(!groups.some(v=>v.open))updateKeys(-1);
}));updateKeys(0);

const carCanvas=$('#model3d');
const carPin=carCanvas.closest('.pin');
const touchStudio=matchMedia('(pointer:coarse)');
let lastTurnPaint=-Infinity,turnTimer=0;
let studio,studioBox,studioFrame=0,paint=0,rotation=.58,drag=null,velocity=0,inView=false,turn=0;
// An observer can still report the reel's unpinned position after a fast
// jump. The scroll animation knows which layers are actually on screen.
const studioVisible=()=>carPin.style.opacity===''?inView:carPin.style.opacity!=='0';
function prepareStudio(){
 if(studio || (!inView && !studioVisible()) || !race.hidden || !carCanvas.isConnected)return;
 try{studio=new RaceView(carCanvas,true)}
 catch(e){$('.studio').classList.add('flat');$('.studio').innerHTML='<img src="assets/coast.webp" alt="APEX KART" style="width:100%;border-radius:22px">';$('.colors').hidden=true}
}
function paintStudio(){
 if(!race.hidden || !studioVisible())return;
 prepareStudio();
 studio?.showcase(paint,rotation+turn,.27,studioBox)
}
function queueStudio(){
 if(studioFrame)return;
 studioFrame=requestAnimationFrame(()=>{
  studioFrame=0;
  if(!race.hidden || !studioVisible()){velocity=0;return}
  if(!drag && !reduced && Math.abs(velocity)>=.001){
   rotation+=velocity*=.92;queueStudio()
  }
  paintStudio()
 })
}
const appear=new IntersectionObserver(([entry])=>{
 inView=entry.isIntersecting;
 if(!inView)return;
 if(!studio){
  // Warm the mesh while the hero is stationary, never during the intro.
  Promise.resolve(window.kartIntro).then(()=>{
   if(window.requestIdleCallback)requestIdleCallback(prepareStudio,{timeout:900});
   else setTimeout(prepareStudio,150)
  })
 }
 queueStudio()
},{rootMargin:'160px'});
appear.observe(carCanvas);
if(window.ResizeObserver){
 new ResizeObserver(([entry])=>{
  studioBox=entry.contentRect;
  queueStudio()
 }).observe(carCanvas)
}else addEventListener('resize',queueStudio);
carCanvas.addEventListener('showcaseTurn',e=>{
 turn=e.detail;
 // Only limit the auto-turn. Layer motion still follows every scroll frame,
 // and grabbing the kart or choosing a paint colour always responds at once.
 clearTimeout(turnTimer);
 if(touchStudio.matches && !drag && turn!==0){
  const now=performance.now(),remaining=32-(now-lastTurnPaint);
  if(remaining>0){
   turnTimer=setTimeout(queueStudio,remaining+12);
   return
  }
  lastTurnPaint=now
 }
 if(!studioFrame)paintStudio()
});
$$('.colors button').forEach((b,i)=>b.onclick=()=>{
 paint=i;$('#karts').classList.toggle('ocean',!!i);$('#paint').textContent=i?T('02　深海蓝','02　Ocean Blue'):T('01　赤焰红','01　Flame Red');$('.number').textContent=i?'02':'01';
 $$('.colors button').forEach((v,k)=>v.setAttribute('aria-pressed',i===k));
 paintStudio();
});
carCanvas.onpointerdown=e=>{
 if(!e.isPrimary)return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
 velocity=0;carCanvas.setPointerCapture(e.pointerId)
};
carCanvas.onpointermove=e=>{
 if(!drag || drag.id!==e.pointerId)return;
 const dx=drag.x-e.clientX;
 if(!drag.moved){
  if(Math.abs(dx)<5 || Math.abs(dx)<=Math.abs(e.clientY-drag.y))return;
  drag.moved=true
 }
 velocity=dx*.012;rotation+=velocity;drag.x=e.clientX;queueStudio()
};
carCanvas.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 drag=null;
 if(velocity)queueStudio()
};
carCanvas.onpointercancel=carCanvas.onlostpointercapture=e=>{
 // Vertical scrolling cancels a pointer. It must not start a coast.
 if(drag?.id===e.pointerId){drag=null;velocity=0}
};
carCanvas.onkeydown=e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();rotation+=e.key==='ArrowRight'?-.2:.2;paintStudio()}};
const {time:duration,short,gap,best,Clock}=RaceTiming;
const courses=[
 [T('蔚蓝海岸','Azure Coast'),T('入门','Beginner'),'circuit',T('沿着灯塔下的海湾练习走线。','Find your line along the bay beneath the lighthouse.'),T('出弯后再开氮气，冲向终点直道。','Boost out of the last turn onto the home straight.')],
 [T('赤岩峡谷','Redrock Canyon'),T('进阶','Intermediate'),'canyon',T('穿过砂岩拱门，迎接收紧的发卡弯。','A tight hairpin waits beyond the sandstone arch.'),T('提前减速，给出弯留出空间。','Brake early and leave room on the exit.')],
 [T('雪峰环线','Alpine Circuit'),T('困难','Hard'),'alpine',T('翻过雪坡，沿缆车下的长弯下山。','Crest the ridge and sweep downhill through the pines.'),T('出弯时留点空间，为下一个反向弯做准备。','Leave room on the exit to set up the next switchback.')],
 [T('霓虹夜城','Neon City'),T('极限','Extreme'),'neon',T('霓虹灯下，起伏的街道连着急弯。','Rolling streets lead into tight turns under neon lights.'),T('看准弯心，趁车头回正时加速。','Clip the apex and accelerate as you straighten up.')]
];
const ai=[
 [T('新秀','Rookie'),T('会提前收油，适合熟悉路线。','Lifts early. Ideal for learning a circuit.')],
 [T('职业','Pro'),T('更晚刹车，出弯会用氮气加速。','Brakes later and boosts out of turns.')],
 [T('专家','Expert'),T('主动切弯，利用漂移蓄能，直道全速冲刺。','Clips the apex, drifts to charge, then goes flat out.')],
 [T('极限','Extreme'),T('从第一圈就抢占内线，全力出弯。','Attacks the inside line from lap one.')],
 [T('觉悟','Awakening'),T('针对每条赛道调整走线和氮气时机。','Tunes its line and nitro timing for each track.')]
];
const aiName=()=>T('{level} AI','{level} AI',{level:ai[level][0]});
const {EXTREME,AWAKENING,awakened,recordExtremeWin}=RaceTiming;
const demoSplits=[[8.619,8.202,8.591],[11.368,12.617,11.479],[13.201,12.507,14.764],[13.301,12.046,12.815]];
const getPref=(k,d,max=3)=>{try{const v=localStorage.getItem('apex.'+k);return v!==null&&/^[0-9]$/.test(v)&&+v<=max?+v:d}catch{return d}};
function keep(k,v){try{localStorage.setItem('apex.'+k,v);return true}catch{return false}}
let Sim=window.Sim.forTrack(getPref('map',0)),level=getPref('level',2,AWAKENING),modeChoice='solo',chronos;
let trialTape=null,replayTape=null,raceOver=false,watchingAI=false;
let pursuit=null,drill=null,drillRecords=[];
let showGhost=getPref('showGhost',0)===1;
// Imported laps live only in this tab and are never eligible for records.
const guests=new Map();
function ghostOptions(){
 const own=trialTape?trialTape.duration:KartTape.best(Sim);
 const guest=trialTape?trialTape.guest:guests.get(Sim.id),lap=guest?.duration??own;
 const note=guest?T('导入的影子　','Imported ghost　')+duration(lap)+T(' · 仅本页',' · This tab only')
  :lap?T('影子圈速　','Ghost lap　')+duration(lap)+(trialTape?.temporary?T(' · 仅本页',' · This tab only'):'')
  :T('首个有效圈会录在本机，下圈起可追。','Your first valid lap becomes a local ghost for the next lap.');
 $('#ghostSave').disabled=!own;
 $('#ghostOpen').hidden=!!guest;
 $('#ghostClear').hidden=!guest;
 $('#ghostClear').textContent=own?T('切回我的影子','Use my ghost'):T('移除导入','Remove ghost');
 $('#ghostMessage').textContent='';
 const label=guest?T('显示导入的影子','Show imported ghost'):T('显示最佳圈影子','Show best lap ghost');
 $('#ghostToggle').setAttribute('aria-label',label);
 $('#ghostToggle').closest('label').querySelector('b').textContent=label;
 $('#ghostNote').textContent=note;
 $('#pauseGhostSource').textContent=guest&&pursuit?pursuit.target.name:guest?T('导入','Imported'):lap?T('本机最佳','Personal best'):'';
 $('#pauseGhostSource').hidden=!lap;
 $('#pauseGhostTime').textContent=lap?duration(lap):T('等待首个有效圈','No valid lap yet');
 $('#pauseGhostNote').classList.toggle('empty',!lap);
 $('#ghostToggle').checked=$('#ghostInRace').checked=showGhost;
 $('#ghostTime').hidden=!showGhost||!trialTape||!lap;
 $('#ghostTime').textContent=lap?(guest?(pursuit?'':T('导入  ','Guest  ')):T('影子  ','Ghost  '))+duration(lap):'';
 if(pursuit){
  $('.modeName').textContent=pursuit.target.race||guest?pursuit.target.name:T('单人计时','Time Trial');
  if(pursuit.target.race){
   $('#ghostTime').hidden=false;
   $('#ghostTime').textContent=duration(pursuit.target.duration)
  }
 }
 if(trialTape)$('#ghostSavePause').hidden=!own;
}
for(const toggle of [$('#ghostToggle'),$('#ghostInRace')]){
 toggle.onchange=()=>{showGhost=toggle.checked;keep('showGhost',+showGhost);ghostOptions()}
}
function exportGhost(){KartBoard.exportTrial(Sim)}
on('#ghostSave',exportGhost);on('#ghostSavePause',exportGhost);
on('#ghostOpen',()=>$('#ghostFile').click());
on('#ghostClear',()=>{guests.delete(Sim.id);ghostOptions()});
$('#ghostFile').onchange=async e=>{
 const file=e.target.files[0],sim=Sim;
 if(!file)return;
 e.target.value='';
 try{
  if(file.size>KartTape.ghostFileLimit)throw Error('size');
  const ghost=KartTape.readGhost(sim,await file.text());
  if(sim!==Sim||!lobby.open)return;
  guests.set(sim.id,ghost);showGhost=true;keep('showGhost',1);ghostOptions()
 }catch(err){
  if(sim===Sim)$('#ghostMessage').textContent=err.message==='track'
   ?T('赛道不匹配，请确认赛道及其版本与影子文件一致。','Select the matching circuit and track version.')
   :T('文件无效，请选择游戏导出的影子文件。','Select a valid ghost file exported by the game.')
 }
};
const dots=$$('#map circle'),segs=$$('#sectorStrip i');
const cutCue=document.createElement('div');
cutCue.id='cutCue';cutCue.hidden=true;
cutCue.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 13 10 8 18 13V17L10 12 2 17Z" opacity=".6"/><path d="M2 6 10 1 18 6V10L10 5 2 10Z"/></svg>'+T('加速带','Boost strip');
$('.score').append(cutCue);
const layouts=courses.map((_,id)=>{
 const sim=window.Sim.forTrack(id);
 const point=p=>[104-p.x,-p.z].join(',');
 const line='M'+sim.track.filter((_,k)=>k%3===0).map(point).join('L')+'Z';
 if(!sim.shortcut)return {box:'-186 -194 372 388',line};
 // Leave room for both driver dots at the outer edges of the circuit.
 const {minX,maxX,minZ,maxZ}=sim.bounds;
 const w=Math.ceil(Math.max(186,104-minX+42,maxX-104+42));
 const h=Math.ceil(Math.max(194,42-minZ,42+maxZ));
 return {box:[-w,-h,2*w,2*h].join(' '),line}
});
function paintMap(svg,id){
 const {box,line}=layouts[id],road=svg.querySelector('path');
 svg.setAttribute('viewBox',box);road.setAttribute('d',line);
}
courses.forEach(([name],id)=>{
 for(const cls of ['.switcher','.routePicker']){
  const el=document.createElement('button');
  el.dataset.id=id;el.innerHTML='<svg aria-hidden="true"><path/></svg><span>'+name+'</span>';
  paintMap(el.firstElementChild,id);
  el.onclick=()=>chooseMap(id,true);$(cls).append(el)
 }
});
function showcaseTimes(){
 ghostOptions();
 const id=Sim.id,record=best(id),splits=record?.splits||demoSplits[id],sample=!record;
 const sum=a=>a.reduce((p,v)=>p+v,0);
 $('#timingTitle').textContent=courses[id][0];
 $('#sample').textContent=sample?T('示例圈速','Example lap'):T('本机最佳圈','Personal best');
 $('#pbLap').textContent=duration(record?.lap??sum(splits));
 $('.legend').innerHTML=sample?T('<span>全场最快</span><span>个人最佳</span><span>未提升</span>','<span>Session best</span><span>Personal best</span><span>No improvement</span>'):T('<span>最佳分段</span><span>仍可提升</span>','<span>Best sector</span><span>Time to gain</span>');
 $('#pbSegments').innerHTML=splits.map((t,i)=>{
  const tone=sample?['purple','green','yellow'][i]:Math.round(t*1000)<=Math.round(record.optimal[i]*1000)?'purple':'yellow';
  const detail=sample?'':T('<small>最佳 ','<small>Best ')+short(record.optimal[i])+'</small>';
  return '<div class="'+tone+'"><b>S'+(i+1)+'</b><span>'+short(t)+'</span>'+detail+'</div>'
 }).join('');
 $('#optimalTime').textContent=duration(record?sum(record.optimal):sum(splits)-.427);
 $('#trialBest').textContent=record?T('本机最快圈　','Best lap　')+duration(record.lap):T('暂无纪录，跑出你的第一个有效圈。','Set your first valid lap time.')
}
function chooseMap(n,save=false){
 Sim=window.Sim.forTrack(n);if(save)keep('map',Sim.id);
 const [name,grade,image,story,tip]=courses[Sim.id];
 $$('.switcher button,.routePicker button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.id===Sim.id));
 const photo=$('.vista img');
 const src=new URL(image+'.webp',document.querySelector('link[rel=stylesheet]').href).href;
 if(photo.src!==src&&!reduced)photo.animate([{opacity:.45,scale:1.035},{opacity:1,scale:1}],{duration:500,easing:'ease-out'});
 photo.src=src;photo.alt=T('{name}赛道实景','{name} circuit',{name});$('#lobbyImage').src=src;
 $('#trackTitle').textContent=name;$('#trackStory').innerHTML=story+'<br>'+tip;
 $('#grade').textContent=grade;$('#distance').textContent=Math.round(Sim.length);
 $('#lobbyName').textContent=name;$('#lobbyMeta').textContent=grade+' · '+(Sim.length/1000).toLocaleString(window.kartLang,{minimumFractionDigits:3,maximumFractionDigits:3})+'\u00a0km';
 cutCue.hidden=true;
 for(const map of [$('#map'),$('.circuitMap')]){
  paintMap(map,Sim.id);
  map.setAttribute('aria-label',T('赛道平面图','Track layout'));
  map.querySelector('circle').setAttribute('cx',104)
 }
 updateLock();showcaseTimes()
}
const lockHint=document.createElement('small');
lockHint.id='unlockHint';
lockHint.setAttribute('aria-live','polite');
$('#levelDescription').after(lockHint);
ai.forEach(([name],i)=>{
 const b=document.createElement('button');b.textContent=name;b.dataset.level=i;
 if(i===AWAKENING){
  b.className='awakening';
  b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2"/><rect x="2.5" y="7" width="11" height="8" rx="2"/><path d="M8 10v2"/></svg>');
 }
 b.onclick=()=>{if(!phase)chooseLevel(i,true)};
 $('.levels').append(b)
});
function updateLock(){
 const button=$('.levels .awakening'),unlocked=awakened(Sim.id);
 button.disabled=!unlocked;
 lockHint.hidden=unlocked;
 if(unlocked)button.removeAttribute('aria-describedby');
 else{
  const name=courses[Sim.id][0];
  lockHint.textContent=T('在{name}战胜极限 AI，解锁本图觉悟。','Beat Extreme on {name} to unlock Awakening here.',{name});
  button.setAttribute('aria-describedby',lockHint.id);
  if(level===AWAKENING)chooseLevel(EXTREME,modeChoice==='solo')
 }
}
function chooseLevel(i,save=false){
 if(i===AWAKENING&&!awakened(Sim.id))return;
 level=i;
 if(save)keep('level',i);
 $$('.levels button').forEach((b,k)=>b.setAttribute('aria-pressed',k===level));
 $('#levelDescription').textContent=T('AI 强度 · ','AI · ')+ai[i][1];
 $('#solo').textContent=T('开始比赛 · 3 圈','Start Race · 3 Laps')
}
function setMode(m){
 modeChoice=m;
 $$('.modes button').forEach(b=>b.setAttribute('aria-pressed',m===b.dataset.mode));
 $$('[data-show]').forEach(p=>p.hidden=p.dataset.show!==m);
 $('#info').textContent=''
}
$$('.modes button').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
chooseMap(Sim.id);chooseLevel(level);setMode('solo');
addEventListener('storage',e=>{
 if(!phase&&(e.key===null||e.key.startsWith('apex.awakening.')))updateLock()
});
const keys=new Set(),touchKeys=new Set(),taps=new Set(),pointers=new Map();
const coarseInput=matchMedia('(pointer:coarse)');
let suspended=false;
// Buffer distinct presses between animation frames without repeating a held key.
let boostPresses=0;
function queueTap(wasBoosting,pointerId){
 if(!practice())return;
 // Numeric IDs expire with the next physics tick. Until then a system
 // cancellation may withdraw that finger's press, but not a completed tap.
 if(pointerId===undefined){
  if(Bindings.active('reset',keys))taps.add('reset')
 }else if(pointers.get(pointerId)?.dataset.key==='reset')taps.add(pointerId);
 if(!wasBoosting&&active('boost')&&boostPresses<Sim.boostCapacity){
  boostPresses++;
  if(pointerId!==undefined)taps.add(pointerId)
 }
}
const active=k=>taps.has(k)||touchKeys.has(k)||Bindings.active(k,keys);
function controls(){
 const brake=active('brake'),reset=active('reset');
 const auto=coarseInput.matches&&TouchControls.autoGas()&&!paused&&!suspended&&!document.hidden&&cover.hidden;
 const gas=coarseInput.matches?(active('gas')||auto)&&!brake:active('gas');
 return {gas,brake,steer:+active('right')-active('left'),drift:active('drift'),boost:active('boost'),reset}
}
const keyLabel=k=>Bindings.label(k);
function resetPrompt(wrong){
 if(coarseInput.matches)return wrong?T('方向错误 · 轻触回正','Wrong way · Tap Reset'):T('轻触回正，回到赛道','Tap Reset to return to the track');
 const key=keyLabel('reset');
 return wrong?T('方向错误 · 按 {key} 回正','Wrong way · Press {key} to reset',{key}):T('按 {key} 回到赛道','Press {key} to return to the track',{key})
}
function updateKeysUI(){
 for(const button of $$('[data-bind]')){
  const caption=button.querySelector('span')||button;
  const guide=caption!==button;
  caption.textContent=coarseInput.matches?(guide?T('自定义触控布局','Customize touch layout'):T('触控布局','Touch layout'))
    :(guide?T('自定义键位','Customize Controls'):T('键位设置','Controls'))
 }
 const [w,a,s,d,shift,space,r]=['gas','left','brake','right','drift','boost','reset'].map(keyLabel);
 $$('.keyset kbd').forEach((e,i)=>{e.textContent=[w,a,s,d,shift,space,r][i];e.classList.toggle('longKey',e.textContent.length>3)});
 $('#steeringText').textContent=T('按住 {w} 加速，用 {a} / {d} 转向。按住 {s} 刹车，停稳后继续按可倒车。','Hold {w} to accelerate. Steer with {a} / {d}. Hold {s} to brake, then keep holding to reverse.',{w,a,d,s});
 $('#driftText').textContent=T('转向时按住 {shift} 漂移。松开后车尾还会滑一小段，轻压反方向就能收住。满一格按 {space} 加速，攒满两格会自动合成更强、更持久的超级氮气。加速中也能漂移蓄能，按键续喷。','Hold {shift} while turning to drift. The rear slides briefly after you release. Countersteer to straighten up. Press {space} with one full tank to boost, or fill both for a stronger, longer Super Nitro boost. Drift during a boost to recharge and press again to extend it.',{shift,space});
 $('#resetKey').textContent=r;
 if(coarseInput.matches){
  $('#steeringText').textContent=TouchControls.autoGas()
   ?T('发车后自动加速。左手按箭头转向，右手按住刹车减速，停稳后继续按可倒车。','Acceleration is automatic. Use the arrows to steer and hold Brake to slow down. Keep holding to reverse.')
   :T('右手按住油门加速，左手按箭头转向。按住刹车减速，停稳后继续按可倒车。','Hold Gas with your right thumb and steer with your left. Hold Brake to slow down, then keep holding to reverse.');
  $('#driftText').textContent=T('转向时按住漂移。松开后车尾还会滑一小段，轻点反方向就能收住。满一格点氮气加速，攒满两格会自动合成更强、更持久的超级氮气。加速中也能漂移蓄能，再点一次续喷。','Hold Drift as you turn. The rear slides briefly after you release. Tap the opposite arrow to straighten up. Tap Nitro with one full tank to boost, or fill both for a stronger, longer Super Nitro boost. Drift during a boost to recharge and tap again to extend it.');
  $('#resetKey').textContent=T('回正键','Reset')
 }
 $('#hint').textContent=T('{w} 加速　 {s} 刹车　 {a} / {d} 转向　 {shift} 漂移　 {space} 氮气　 {r} 回正','{w} Gas　{s} Brake　{a} / {d} Steer　{shift} Drift　{space} Boost　{r} Reset',{w,s,a,d,shift,space,r})

}
$$('[data-bind]').forEach(b=>b.onclick=()=>{clearControls();(coarseInput.matches?TouchControls:Bindings).open()});
addEventListener('bindingschange',updateKeysUI);updateKeysUI();
coarseInput.addEventListener?.('change',updateKeysUI);

function clearControls(){boostPresses=0;taps.clear();keys.clear();touchKeys.clear();pointers.clear();$$('.touch button').forEach(b=>b.classList.remove('down'))}
let view,phase='',state,player=0,anim=0,last=0,acc=0,muted=false,socket=null,paused=false;
let sync=null,lastPacket=0,lan=[],timeoutId,lastSent=0,liveRoom='',endTimer=0;
const served=location.protocol.startsWith('http');
const direct=served && location.hostname.endsWith('.github.io');
const loopback=/^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
let localRoom=false;
if(served&&!direct)fetch('/info').then(r=>r.json()).then(j=>{
 if(j.game!=='apex-kart-race-v1')return;
 localRoom=!j.public;lan=j.urls||[];
 if(lobby.open)lobbyCopy();
 if(liveRoom&&!player&&!$('#waiting').hidden)showInvitation()
}).catch(()=>{});
function send(msg){if(socket?.readyState===1)socket.send(JSON.stringify(msg))}
function sendInput(neutral=false){
 if(phase!=='online'||(paused&&!neutral)||!sync)return;
 lastSent=performance.now();
 send(sync.input(neutral?{}:controls(),lastSent))
}
addEventListener('keydown',e=>{
 if(race.hidden||Bindings.isOpen()||TouchControls.isOpen()||KartBoard.open)return;
 if(KartReview.active){KartReview.keyboard(e);return}
 if(raceOver){
  if(phase==='sector'&&e.code==='Escape'&&!e.repeat){e.stopPropagation();leaveSector()}
  return
 }
 if(watchingAI){
  if(e.code==='Escape'&&!e.repeat)settleAI();
  return
 }
 if(e.code==='Escape'&&!e.repeat){
  if(practice() && (cover.hidden||paused))pauseSolo();
  else if(phase==='demo'||phase==='tour')stop();
  else if(phase==='online'&&cover.hidden)confirmLeave();
  else if(phase==='online'&&paused)resumeOnline();
  return
 }
 const wasBoosting=active('boost');
 if(cover.hidden&&(practice()||phase==='online')&&Bindings.readEvent(e,keys,true)){
  queueTap(wasBoosting);sendInput()
 }
},true);
addEventListener('keyup',e=>{
 if(!race.hidden&&!Bindings.isOpen()&&!TouchControls.isOpen()&&keys.size&&Bindings.readEvent(e,keys,false))sendInput()
},true);
addEventListener('blur',()=>{suspended=true;clearControls();sendInput(true)});
addEventListener('focus',()=>{suspended=false;sendInput()});
document.addEventListener('visibilitychange',()=>{
 if(KartReview.active||raceOver){suspended=document.hidden;return}
 if(document.hidden){suspended=true;clearControls();sendInput(true);if(practice()&&cover.hidden&&!watchingAI)pauseSolo();if(phase)sound.mute(true)}
 else {suspended=false;if(phase&&!paused)sound.mute(muted);last=performance.now();sendInput()}
});
const pad=$('#hud .touch');
const padButtons=$$('.touch [data-key]');
coarseInput.addEventListener?.('change',()=>{clearControls();sendInput()});
// Scope long-press suppression to the race so invitations remain selectable.
for(const name of ['contextmenu','selectstart','dragstart'])
 race.addEventListener(name,e=>{if(cover.hidden)e.preventDefault()});
pad.addEventListener('touchstart',e=>{
 if(e.target.closest('[data-key]')&&e.cancelable)e.preventDefault()
},{passive:false});
function readPad(pointerId){
 const wasBoosting=active('boost');
 touchKeys.clear();
 for(const button of pointers.values()){
  const key=button.dataset.key;
  if(key==='left'||key==='right')touchKeys.delete(key==='left'?'right':'left');
  touchKeys.add(key)
 }
 for(const b of padButtons)b.classList.toggle('down',touchKeys.has(b.dataset.key));
 if(pointerId!==undefined)queueTap(wasBoosting,pointerId);
 sendInput()
}
function releasePad(e){
 const button=pointers.get(e.pointerId);
 if(!button)return;
 if(taps.delete(e.pointerId)){
  if(e.type==='pointercancel'){
   if(button.dataset.key==='boost')boostPresses--
  }else if(button.dataset.key==='reset')taps.add('reset')
 }
 pointers.delete(e.pointerId);readPad()
}
for(const b of padButtons){
 b.onpointerdown=e=>{
  if(!cover.hidden||paused||e.button!==0||b.getAttribute('aria-disabled')==='true')return;
  e.preventDefault();suspended=false;
  if(b.hasPointerCapture?.(e.pointerId)===false){
   try{b.setPointerCapture(e.pointerId)}catch{}
  }
  pointers.set(e.pointerId,b);readPad(e.pointerId)
 };
 b.onpointermove=e=>{
  const key=pointers.get(e.pointerId)?.dataset.key;
  if(key!=='left'&&key!=='right')return;
  const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('.touch [data-key]');
  if(hit&&hit.dataset.key!==key&&['left','right'].includes(hit.dataset.key)){
   pointers.set(e.pointerId,hit);readPad()
  }
 };
 b.onlostpointercapture=releasePad;
}
addEventListener('pointerup',releasePad,true);
addEventListener('pointercancel',releasePad,true);

function panel(name,message=''){
 for(const id of ['choices','waiting','joining','connecting'])$('#'+id).hidden=id!==name;
 $('#info').textContent=message;
 if(!lobby.open)lobby.showModal()
}
let rematch=null;
function clearRematch(){
 rematch=null;$('#nextTrackRow').hidden=true
}
function disconnect(){
 clearRematch();
 clearTimeout(timeoutId);
 if(socket){const prev=socket;socket=null;prev.onclose=prev.onmessage=prev.onerror=prev.onopen=null;prev.close()}
 liveRoom='';sync=null
}
function lobbyCopy(){
 $('#lobbyText').textContent=direct
  ? T('房主选赛道，好友通过链接加入。请保持页面在前台，只邀请信任的好友。','Pick a track and share your link with a trusted friend. Keep this tab active.')
  : localRoom?T('局域网 · 房主保持启动窗口开启，好友用同一网络打开邀请链接。','LAN · Keep the server running. Friends on the same network can use your invite link.')
  : served?T('房主选择赛道。双方到齐后自动发车，比赛共 3 圈。','The host picks a track. The three-lap race starts when both drivers join.')
  : T('请打开在线版，或双击「启动游戏.cmd」进行局域网联机。','Open the web edition or run 启动游戏.cmd to host a LAN race.');
}
function openLobby(message=''){
 updateLock();
 disconnect();panel('choices',message);showcaseTimes();lobbyCopy()
}
function showInvitation(){
 const pick=$('#lanAddress');
 const urls=loopback&&lan.length?lan:[location.origin];
 pick.hidden=urls.length<2;
 pick.replaceChildren(...urls.map(url=>new Option(new URL(url).host,url)));
 const update=()=>{
  // Only share the room. Keep the guest's language and local preferences.
  const invite=new URL(pick.value);
  invite.pathname=location.pathname;
  invite.search=invite.hash='';
  invite.searchParams.set('room',liveRoom);
  $('#invite').value=invite.href
 };
 pick.onchange=update;update();
 $('#waiting p').textContent=localRoom
  ? T('把链接发给同一网络的好友。房主请保持启动窗口开启。','Share this link with someone on your network. Keep the server running.')
  : T('把邀请链接发给好友。双方到齐后自动发车，请房主将游戏页面保持在前台。','Send the invite link to your friend. Keep the host tab active during the race.');
 $('#info').textContent=loopback&&!lan.length
  ? T('暂未找到局域网地址。当前链接只能在本机使用，请连接 Wi-Fi 后刷新。','Local device only. Connect to Wi-Fi and reload to share on LAN.')
  : !pick.hidden?T('有多个网络，请选择和好友相同的网络地址。','Choose the address on the same network as your friend.'):''
}
on('#enter',()=>openLobby());on('#tryTime',()=>{setMode('trial');openLobby()});
lobby.addEventListener('close',()=>{if(!phase){disconnect();sound.stop()}});
lobby.addEventListener('click',e=>{if(e.target===lobby){const r=lobby.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)lobby.close()}});
$$('.back').forEach(b=>b.onclick=()=>{sound.stop();openLobby()});
on('#join',()=>{panel('joining');$('#code').focus()});
$('#code').oninput=e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,6)};
$('#joinForm').onsubmit=e=>{e.preventDefault();connect($('#code').value)};
on('#create',()=>connect(''));
on('#copy',async()=>{
 try{await navigator.clipboard.writeText($('#invite').value)}
 catch{const text=$('#invite');text.focus();text.select();if(!document.execCommand('copy')){$('#copy').textContent=T('请长按链接复制','Press and hold to copy');return}}
 $('#copy').textContent=T('已复制','Copied');setTimeout(()=>$('#copy').textContent=T('复制邀请链接','Copy Invite Link'),1800)
});
function networkError(message){
 disconnect();
 if(phase==='online'&&raceOver){
  // Results and playback are local, including when a friend closes the tab.
  $('#again').hidden=true;
  $('#raceNotice').textContent=T('房间已关闭。仍可回看本场比赛。','Room closed. Your replay is still available.');
  $('#raceNotice').hidden=false;
  return
 }
 sound.stop();
 if(phase==='online'){
  clearTimeout(endTimer);paused=false;cancelAnimationFrame(anim);sound.stop();
  modal(T('联机已结束','Disconnected'),message,'',null)
 }else if(lobby.open)openLobby(message)
}
function connect(code){
 if(direct&&navigator.onLine===false){
  $('#info').textContent=T('当前离线。联网后即可创建或加入房间。','You’re offline. Reconnect to create or join a room.');
  return
 }
 if(!served){
  const link=document.createElement('a');
  link.href='https://icedud.github.io/apex-kart/?setup=online';
  link.textContent=T('打开在线版，创建或加入房间 ↗','Play multiplayer online ↗');
  link.style.textDecoration='underline';$('#info').replaceChildren(link);return
 }
 disconnect();
 if(!prepare())return;
 // Freeze the choice while connecting. Cancelling this panel detaches all
 // callbacks before the player can start another mode or join a new room.
 const request=code?{type:'join',code,rules:Sim.rules}:{type:'create',track:Sim.id,rules:Sim.rules};
 sound.start();panel('connecting');
 const failed=T('连接失败，请从启动器打开网页，或使用好友的邀请链接。','Could not connect. Open the launcher or use an invite link.');
 try{socket=direct?new KartPeer():new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')}
 catch{return networkError(failed)}
 const ws=socket;
 const fail=message=>{if(ws===socket)networkError(message)};
 timeoutId=setTimeout(()=>fail(direct?T('直连超时，请检查网络并重试。','Connection timed out. Check your network and try again.'):T('连接超时，请确认房间服务已启动。','Timed out. Check that the room server is running.')),direct?30000:7000);
 ws.onopen=()=>{if(ws===socket)send(request)};
 ws.onclose=()=>fail(T('连接已断开，请确认网络和房主的启动窗口。','Disconnected. Check your network and the host server.'));
 ws.onerror=()=>fail(failed);
 ws.onmessage=e=>{
  if(ws!==socket)return;
  const msg=JSON.parse(e.data);
  if(msg.type==='error'){
   // Accept the four pre-localization LAN responses, but never display
   // arbitrary text from a remote endpoint.
   const legacy={
    '游戏版本不一致，请刷新页面后重试。':'RULES_MISMATCH',
    '找不到房间，请核对六位房间号。':'ROOM_NOT_FOUND',
    '房间已满，请加入其他房间。':'ROOM_FULL',
    '请先创建或加入房间。':'ROOM_REQUIRED'
   };
   const code=msg.code??(Object.hasOwn(legacy,msg.message)?legacy[msg.message]:msg.message);
   const errors={
    RULES_MISMATCH:T('游戏版本不一致，请刷新页面后重试。','Game versions differ. Reload the page and try again.'),
    ROOM_NOT_FOUND:T('找不到房间，请核对六位房间号。','Room not found. Check the six-digit code.'),
    ROOM_FULL:T('房间已满，请加入其他房间。','Room full. Try another room.'),
    ROOM_REQUIRED:T('请先创建或加入房间。','Create or join a room first.'),
    WEBRTC_REQUIRED:T('此浏览器不支持 WebRTC，请换用 Chrome 或 Edge。','This browser needs WebRTC. Try Chrome or Edge.'),
    MATCHMAKING_UNAVAILABLE:T('无法连接联机服务，请换个网络重试。','Could not reach matchmaking. Try a different network.'),
    DIRECT_FAILED:T('直连未能建立，请核对房间号，或换个网络再试。','Could not connect. Check the room code or try a different network.')
   };
   return networkError(Object.hasOwn(errors,code)?errors[code]:failed);
  }
  if(msg.type==='left')return networkError(T('另一位车手已退出房间。','The other driver left the room.'));
  if(msg.type==='room'){
   if(!direct && msg.rules!==Sim.rules)return networkError(T('请房主关闭旧启动窗口，重新启动游戏后再创建房间。','Ask the host to close the old server window and relaunch the game before creating a room.'));
   clearTimeout(timeoutId);chooseMap(msg.track??0);player=msg.index;liveRoom=msg.code;
   if(!player){
    panel('waiting');$('#roomCode').textContent=msg.code;
    showInvitation()
   }
  }
  if(msg.type==='start'){
   chooseMap(msg.track??0);setMode('online');start('online',msg.state);
   send({type:'trackOptions'})
  }
  if(msg.type==='state'&&phase==='online'&&sync){
   const now=performance.now();
   if(sync.accept(msg,now)){lastPacket=now;replayTape.record(msg.state)}
  }
  if(msg.type==='end'&&phase==='online'&&!raceOver){
   sync=null;state=msg.state;finish();
   if(Number.isSafeInteger(msg.revision)&&msg.revision>0)
    showRematch({track:Sim.id,revision:msg.revision,ready:[false,false]})
  }
  if(msg.type==='ready'&&phase==='online'&&raceOver)showRematch(msg)
 };
}
const invited=new URLSearchParams(location.search).get('room');
if(served&&/^\d{6}$/.test(invited)){
 setMode('online');panel('joining');$('#code').value=invited;
 const cleanURL=new URL(location.href);cleanURL.searchParams.delete('room');window.history.replaceState(null,'',cleanURL)
}
// The CSS race surface is always landscape. A native lock also lets the
// device place its system UI on the long edge when the browser allows it.
let landscapeSession=0, lockSession=0;
function releaseLock(){
 if(!lockSession)return;
 lockSession=0;
 try{screen.orientation?.unlock?.()}catch{}
}
async function lockRace(session){
 const orientation=screen.orientation;
 if(!orientation?.lock || !coarseInput.matches || !session ||
    race.hidden || session!==landscapeSession || lockSession===session)return;
 lockSession=session;
 try{
  await orientation.lock('landscape');
  if(!lockSession)orientation.unlock?.()
 }catch{
  if(lockSession===session)lockSession=0
 }
}
async function enterLandscape(){
 const session=++landscapeSession;
 if(!coarseInput.matches)return;
 // Fullscreen and orientation lock are independent capabilities on iPad.
 if(!document.fullscreenElement && document.fullscreenEnabled && race.requestFullscreen &&
    navigator.userActivation?.isActive!==false){
  try{await race.requestFullscreen()}catch{}
 }
 if(session!==landscapeSession || race.hidden){
  if(race.hidden && document.fullscreenElement===race)document.exitFullscreen().catch(()=>{});
  return
 }
 lockRace(session)
}
function leaveLandscape(){
 ++landscapeSession;
 releaseLock();
 if(document.fullscreenElement===race)document.exitFullscreen().catch(()=>{})
}
document.addEventListener('fullscreenchange',()=>{
 if(document.fullscreenElement===race)lockRace(landscapeSession);
 else releaseLock()
});
// Cancel old contacts when the device actually changes axes. Don't reset the
// camera, clock or connection, or discard active input when browser bars move.
const portrait=matchMedia('(orientation: portrait)');
portrait.addEventListener?.('change',()=>{
 if(race.hidden||!coarseInput.matches)return;
 clearControls();sendInput()
});
function prepare(){
 try{if(view)view.select(Sim);else view=new RaceView($('#track'),false,Sim);return true}
 catch(e){console.error(e);openLobby(T('无法启动 3D 画面，请用 Chrome 或 Edge 开启图形加速后重试。','WebGL 2 is unavailable. Enable graphics acceleration in Chrome or Edge and try again.'));return false}
}
function start(mode,s){
 TouchControls.close();KartBoard.close();
 if(mode==='solo')updateLock();
 KartReview.stop();raceOver=false;resetResults();
 if(!prepare())return;
 clearTimeout(endTimer);cancelAnimationFrame(anim);phase=mode;paused=false;suspended=document.hidden;clearControls();cover.hidden=true;
 if(lobby.open)lobby.close();
 const entering=race.hidden;
 race.hidden=false;
 if(entering)enterLandscape();
 $('#leave').blur();player=mode==='online'?player:0;
 const cinema=mode==='demo'||mode==='tour';
 $('#hud').hidden=cinema;$('#cinema').hidden=!cinema;
 if(!cinema)TouchControls.refresh();
 state=s||pursuit?.target.grid()||Sim.create(mode==='trial'?'trial':'pve');if(cinema)state.time=0;
 if(pursuit){showGhost=true;pursuit.beatLap=null}
 trialTape=mode==='trial'?new KartTape.Trial(Sim,pursuit?.target??guests.get(Sim.id)):null;
 replayTape=mode==='online'||mode==='solo'?new KartTape.Replay():null;
 replayTape?.record(state);
 chronos=new Clock(Sim.id,mode==='trial',player);
 $('#race').dataset.phase=mode;
 dots[1].style.display=mode==='trial'?'none':'';
 $('.modeName').textContent=mode==='trial'?T('单人计时','Time Trial'):mode==='online'?T('双人竞速','Multiplayer'):aiName();
 $('#shotTitle').textContent=courses[Sim.id][0]+(mode==='tour'?T(' · 赛道漫游',' · Track Tour'):T(' · 实机演示',' · Race Demo'));
 $('.lapTotal').hidden=mode==='trial';$('.place').hidden=mode==='trial'||mode==='chase';
 ghostOptions();
 if(mode==='tour')for(let i=0;i<160;i++)autoDrive();
 lastPacket=performance.now();lastSent=0;acc=0;
 sync=mode==='online'?new KartSync(Sim,player,state,lastPacket):null;
 view.reset();lastHud=-Infinity;sound.start();sound.mute(muted);last=performance.now();
 loop(last)
}
function stop(toLobby=false){
 const back=pursuit?.back;pursuit=null;
 TouchControls.close();KartBoard.close();
 KartReview.stop();trialTape=replayTape=null;raceOver=false;resetResults();
 phase='';disconnect();cancelAnimationFrame(anim);clearTimeout(endTimer);
 leaveLandscape();
 sound.stop();clearControls();race.hidden=true;cover.hidden=true;paintStudio();showcaseTimes();
 if(back)back();else if(toLobby)openLobby()
}
on('#solo',()=>start('solo'));on('#trial',()=>start('trial'));on('.watch',()=>start('demo'));on('.tour',()=>start('tour'));on('#demoPlay',()=>stop(true));
on('#mute',()=>{
 muted=!muted;
 if(KartReview.active)KartReview.mute(muted);else sound.mute(muted);
 $('#mute use').setAttribute('href',muted?'#silent':'#sound');$('#mute').setAttribute('aria-label',muted?T('开启声音','Unmute'):T('关闭声音','Mute'))
});
if(!race.requestFullscreen||document.fullscreenEnabled===false)$('#full').hidden=true;
on('#full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await race.requestFullscreen()}catch{$('#full').hidden=true}});
on('#leave',()=>{if(KartReview.active)$('#replayBack').click();else if(watchingAI)settleAI();else if(phase==='online')confirmLeave();else if(practice())pauseSolo();else stop()});
const practice=()=>phase==='trial'||phase==='solo'||phase==='sector'||phase==='chase';
const challenge=document.createElement('button');
challenge.id='challengeAwakening';challenge.className='action';challenge.hidden=true;
challenge.textContent=T('挑战觉悟','Race Awakening');
challenge.onclick=()=>{
 if(!awakened(Sim.id)||phase!=='solo'||!raceOver||cover.hidden)return;
 chooseLevel(AWAKENING,true);start('solo')
};
$('.finishActions').prepend(challenge);
function modal(title,copy,label,fn){
 rearRadar.hide();
 challenge.hidden=true;
 $('#ghostPause').hidden=!(phase==='trial'&&paused);
 $('#ghostSavePause').hidden=!(trialTape?.duration&&paused);
 $('#watchReplay').hidden=!(raceOver&&replayTape?.duration>0);
 $('#openAnalysis').hidden=!raceOver||phase==='chase';
 const driver=state?.cars[player];
 $('#postLap').hidden=raceOver
  ?phase==='chase'||!Number.isFinite(driver.finish)||driver.lapTimes.length!==Sim.laps
  :phase!=='trial'||!paused||!driver.lapTimes.some((t,i)=>t>0&&!driver.invalidLaps.includes(i+1));
 $('#postLap span').textContent=(!served||direct)?T('保存成绩','Save result'):raceOver?T('上传成绩','Post race'):T('上传圈速','Post lap');
 $('#analysisNotice').hidden=true;
 $('#cover .pad').scrollTop=0;
 $('#raceNotice').hidden=true;
 cover.hidden=false;$('#result').textContent=title;$('#times').textContent=copy;$('#again').hidden=!label;$('#again').disabled=false;
 $('#again').textContent=label;$('#again').onclick=fn;$('#exitGame').onclick=()=>stop(true);clearControls();
 $('#exitGame').textContent=pursuit?T('返回榜单','Back to board'):T('返回大厅','Back to Lobby');
 $('.subactions').hidden=!practice()||!paused;
 $('#lapSheet').innerHTML=chronos?.table()||'';
 $('#restart').onclick=()=>start(phase)
}
function pauseSolo(){
 if(paused){
  if(phase==='sector')$('#drillCard').hidden=true;
  paused=false;cover.hidden=true;last=performance.now();sound.mute(muted);anim=requestAnimationFrame(loop);return
 }
 paused=true;cancelAnimationFrame(anim);sound.mute(true);
 if(phase==='sector')return showSector(false);
 if(phase==='chase')return modal(T('影子挑战','Ghost race'),courses[Sim.id][0]+' · '+T('三圈','3 laps')+'\n'+pursuit.target.name+'   '+duration(pursuit.target.duration),T('继续驾驶','Resume'),pauseSolo);
 const bestLap=chronos.records[3];
 const summary=phase==='trial'?T('本机最佳　','Best lap　')+duration(bestLap)+(Number.isFinite(bestLap)?T('\n理论最快　','\nOptimal lap　')+duration(chronos.records.slice(0,3).reduce((a,b)=>a+b,0)):''):T('个人最快圈　','Best lap　')+duration(chronos.pb);
 modal(phase==='trial'?T('计时暂停','Time trial paused'):T('比赛暂停','Race paused'),courses[Sim.id][0]+'　·　'+(phase==='trial'?T('单人计时','Time Trial'):aiName())+'\n'+summary,T('继续驾驶','Resume'),pauseSolo)
}
function confirmLeave(){
 clearControls();sendInput(true);paused=true;modal(T('退出比赛？','Leave the race?'),T('联机比赛仍在进行，退出会关闭双方的房间。','The race is still running. Leaving closes the room for both drivers.'),T('继续比赛','Resume Race'),resumeOnline)
}
function resumeOnline(){paused=false;cover.hidden=true;sound.mute(muted);sendInput()}
function ahead(c,o){
 if(c.finish!==null||o.finish!==null)return o.finish===null||(c.finish!==null&&(c.finish<o.finish||(c.finish===o.finish&&player===0)));
 return c.progress>o.progress||(c.progress===o.progress&&player===0)
}
// Keep the finished race's Sim, timing and replay intact until a confirmed
// start arrives. Only the proposed course and readiness change here.
const nextTrack=$('#nextTrack');
courses.forEach(([name],i)=>nextTrack.add(new Option(name,i)));
nextTrack.onchange=()=>{
 if(!rematch||player!==0||+nextTrack.value===rematch.track)return;
 nextTrack.disabled=$('#again').disabled=true;
 send({type:'nextTrack',track:+nextTrack.value,revision:rematch.revision})
};
function showRematch({track,revision,ready}){
 const button=$('#again');
 if(!revision&&!rematch){
  button.disabled=ready[player];
  button.textContent=ready[player]?T('等待好友准备…','Waiting for your friend…'):T('好友已就绪，开始再战','Friend ready · Rematch');
  return
 }
 if(!Number.isSafeInteger(revision)||revision<1||!Number.isInteger(track)||!courses[track]||
    (rematch&&(revision<rematch.revision||nextTrack.disabled&&revision===rematch.revision)))return;
 const reconfirm=rematch?.ready&&revision!==rematch.revision;
 rematch={track,revision,ready:ready[player]};
 $('#nextTrackRow').hidden=false;
 nextTrack.disabled=button.disabled=false;
 nextTrack.hidden=player!==0;nextTrack.value=track;
 $('#nextTrackName').hidden=player===0;
 $('#nextTrackName').textContent=courses[track][0];
 button.textContent=rematch.ready?T('已就绪 · 取消','Ready · Cancel')
  :ready[1-player]?T('好友已就绪 · 再战','Friend ready · Race')
  :reconfirm?T('重新准备','Ready again'):T('准备再战','Ready up')
}
function releaseReady(){
 // A friend should not start the next race in the middle of an export or
 // analysis. Also cancel a vote that has been sent but not yet acknowledged.
 if(rematch)send({type:'rematch',revision:rematch.revision,ready:false})
}
function resetResults(){
 rearRadar.hide();
 clearRematch();
 drillRecords=[];
 watchingAI=false;
 $('#aiWatch').hidden=true;
 $('#cover .pad').hidden=false;
 $('#raceAnalysis').hidden=true;
 $('#raceAnalysis').replaceChildren()
}
const opponentName=()=>phase==='solo'?aiName():T('对手','Rival');
on('#openAnalysis',()=>{
 if(!raceOver||cover.hidden||KartReview.active)return;
 releaseReady();
 const panel=$('#raceAnalysis'),results=$('#cover .pad');
 const onBack=()=>{
  panel.hidden=true;results.hidden=false;
  $('#openAnalysis').focus({preventScroll:true})
 };
 // Keep the original results usable even if an older host or stale tab
 // supplies a mismatched script, or a partial snapshot cannot be rendered.
 try{
  const back=window.KartAnalysis.render(panel,{cars:state.cars,player,course:courses[Sim.id][0],opponent:opponentName(),T,duration,onBack,
   onPractice:beginSector,inRoom:()=>phase==='online'&&!!socket});
  if(!back || !panel.contains(back))throw Error('Missing analysis controls');
  $('#analysisNotice').hidden=true;
  results.hidden=true;panel.hidden=false;
  panel.scrollTop=0;back.focus({preventScroll:true})
 }catch(err){
  onBack();$('#analysisNotice').hidden=false;
  console.warn('Race analysis unavailable',err)
 }
});
// Borrow the track, preserving the completed race, film, result and scroll
// position. A practice attempt never updates a lap clock or records a replay.
function beginSector(index,targets){
 if(!raceOver||$('#raceAnalysis').hidden)return;
 if(phase==='online'&&socket){
  disconnect();
  $('#again').hidden=true;
  $('#raceNotice').textContent=T('已离开房间。仍可回看本场比赛。','Room closed. Your replay is still available.');
  $('#raceNotice').hidden=false
 }
 const record=drillRecords[index]??={count:0,best:Infinity};
 drill={index,record,target:targets[index],source:{state,phase,player},scroll:$('#raceAnalysis').scrollTop};
 $('#raceAnalysis').hidden=true;
 $('#drillTrack').textContent=courses[Sim.id][0];
 startSector()
}
function startSector(){
 const {index}=drill;
 clearTimeout(endTimer);cancelAnimationFrame(anim);clearControls();sound.stop();
 state=Sim.createSector(index);player=0;phase='sector';raceOver=paused=false;
 $('#drillCard').hidden=cover.hidden=true;race.dataset.phase=phase;
 $('.modeName').textContent=T('分段练习','Practice')+' · S'+(index+1);
 const {from,to}=state.section,path=[];
 for(let i=0;i<=100;i++){
  const p=Sim.at(from+(to-from)*i/100);
  path.push((104-p.x)+','+(-p.z))
 }
 $('#practiceLine').setAttribute('d','M'+path.join('L'));
 dots[1].style.display='none';
 view.reset();lastHud=-Infinity;sound.start();sound.mute(muted);
 acc=0;last=performance.now();loop(last)
}
function sectorClock(c){
 return c.startTime===null?0:(c.finish??state.time)-c.startTime
}
function showSector(done){
 const {index,record,target}=drill,c=state.cars[0];
 const value=sectorClock(c),millis=Math.round(value*1000);
 const previous=record.best;
 if(done&&!c.invalid){record.count++;record.best=Math.min(previous,millis)}
 const reference=target??(Number.isFinite(previous)?previous:null);
 const diff=reference===null?null:(millis-reference)/1000;
 $('#drillTitle').textContent='S'+(index+1)+' · '+(!done?T('练习暂停','Paused'):c.invalid?T('本次无效','Invalid run')
  :millis<previous&&record.count>1?T('刷新练习最佳','New practice best'):T('练习完成','Sector complete'));
 $('#drillTime').textContent=done&&c.invalid?'—':duration(value);
 const note=$('#drillDelta');
 note.textContent=c.invalid?T('本次使用了回正，重新挑战吧。','Reset used. Try another run.')
  :!done||diff===null?T('飞驰起步 · 仅记录练习成绩','Flying start · Practice only')
  :(target!=null?T('与本场参考相比  ','vs race best  '):T('与练习最佳相比  ','vs best  '))+gap(diff)+T(' 秒',' s');
 note.className=done&&!c.invalid&&diff!=null?(diff<=0?'raAhead':'raBehind'):'';
 $('#drillTarget').textContent=target==null?'—':short(target/1000);
 $('#drillBest').textContent=short(record.best/1000);
 $('#drillCount').textContent=record.count;
 $('#drillResume').hidden=done;
 cover.hidden=$('#drillCard').hidden=false;
 raceOver=done;clearControls();
 if(done)endTimer=setTimeout(()=>sound.stop(),1200);
 $(done?'#drillRetry':'#drillResume').focus({preventScroll:true})
}
function leaveSector(){
 const {source,index,scroll}=drill;
 clearControls();sound.stop();cancelAnimationFrame(anim);
 ({state,phase,player}=source);drill=null;paused=false;raceOver=true;
 $('#drillCard').hidden=true;race.dataset.phase=phase;
 $('.modeName').textContent=phase==='online'?T('双人竞速','Multiplayer'):opponentName();
 dots[1].style.display='';view.reset();updateHud();view.race(state,player,0,0,null);
 const panel=$('#raceAnalysis');
 panel.hidden=false;panel.scrollTop=scroll;
 panel.querySelector('[data-sector="'+index+'"]').focus({preventScroll:true})
}
on('#drillBack',leaveSector);
on('#drillRetry',startSector);
on('#drillResume',pauseSolo);
// Both paths drive the opponent on the same fixed clock. Skipping removes
// rendering time only. It never estimates a sector or shortens the replay.
function soloStep(input){
 Sim.step(state,[input,Sim.bot(state,1,level)]);
 replayTape.record(state)
}
function opponentDone(){
 // Bound a pathological stuck race even when fast-forwarding on a phone.
 return state.cars[1].finish!==null||state.time-state.cars[0].finish>=240
}
function followAI(){
 const rival=state.cars[1];
 if(!watchingAI){
  rearRadar.hide();
  watchingAI=true;clearControls();view.reset();
  $('#hud').hidden=true;$('#aiWatch').hidden=false;
  $('.wonTime strong').textContent=duration(state.cars[0].finish);
  $('.followAI strong').textContent=T('正在观战 · ','Watching · ')+opponentName()
 }
 const metres=Math.max(0,Math.ceil(Sim.length*Sim.laps-rival.progress));
 setText($('.followAI div span'),T('第 {lap} 圈 / {laps}　·　剩余 {metres} 米','Lap {lap} / {laps}　·　{metres} m left',{lap:rival.lap,laps:Sim.laps,metres}))
}
function settleAI(){
 if(!watchingAI||raceOver||phase!=='solo')return;
 cancelAnimationFrame(anim);
 while(!opponentDone())soloStep({});
 finish()
}
on('#settleAI',settleAI);
function finish(){
 if(raceOver)return;
 watchingAI=false;$('#aiWatch').hidden=true;$('#hud').hidden=false;
 cancelAnimationFrame(anim);paused=false;raceOver=true;replayTape.finish(state);updateHud();
 const c=state.cars[player],o=state.cars[1-player],win=ahead(c,o);
 KartBoard.keepRace(Sim,phase,replayTape,player,state,phase==='solo'&&level===AWAKENING&&win);
 const fastest=Number.isFinite(chronos.pb)?T('\n个人最快圈　','\nBest lap　')+duration(chronos.pb):'';
 const vs=opponentName(),other=o.finish===null?T('未完赛','DNF'):duration(o.finish);
 modal(win?T('率先冲线！','You win!'):T('第 2 名','2nd place'),T('你的用时　','Your time　')+(c.finish===null?T('未完赛','DNF'):duration(c.finish))+'\n'+T('{vs}用时　','{vs} time　',{vs})+other+fastest,T('再来一局','Race Again'),()=>{
  if(phase==='online')send({type:'rematch',revision:rematch?.revision,ready:!rematch?.ready});else start('solo')
 });
 const unlock=recordExtremeWin(Sim,phase,level,c,o);
 if(unlock){
  updateLock();
  const prize=document.createElement('span');
  prize.className='unlockBadge';
  prize.textContent=T('觉悟已解锁','Awakening unlocked')+(unlock.saved?'':T(' · 仅本页',' · This tab only'));
  $('#result').append(prize);
  challenge.hidden=false
 }
 endTimer=setTimeout(()=>sound.stop(),1200)
}
on('#watchReplay',()=>{
 if(!raceOver||!replayTape?.duration||KartReview.active)return;
 releaseReady();
 clearTimeout(endTimer);sound.stop();clearControls();
 cover.hidden=true;$('#hud').hidden=true;race.dataset.phase='replay';
 KartReview.start({view,tape:replayTape,player,state,muted,track:courses[Sim.id][2],
  shareGhost:KartBoard.shareRace(Sim,replayTape),back(){
  race.dataset.phase=phase;$('#hud').hidden=false;cover.hidden=false;
  $('#watchReplay').focus({preventScroll:true})
 }})
});
// Board playback borrows the renderer, never the active race or the trial ghost.
function watchLap(sim,tape,row,restore,startAt=0){
 if(phase)throw Error('busy');
 const fromLobby=lobby.open;
 if(view)view.select(sim);else view=new RaceView($('#track'),false,sim);
 phase='board';
 if(fromLobby)lobby.close();
 race.dataset.phase='replay';race.hidden=false;cover.hidden=true;
 $('#cinema').hidden=true;$('#hud').hidden=true;enterLandscape();
 const back=()=>{
  phase='';leaveLandscape();race.hidden=true;$('#hud').hidden=false;
  if(fromLobby)openLobby();
  paintStudio();restore()
 };
 try{
  const result=tape.state??{cars:[{...tape.sample(0).cars[0],finish:tape.duration,lapTimes:[tape.duration]}]};
  KartReview.start({view,tape,player:tape.player??0,state:result,muted,boardRow:row,fromPage:!row||!!row.fromPage,startAt,shareGhost:tape.shareGhost,
   track:courses[sim.id][2],single:tape.state?null:{name:row.name,timeMs:row.timeMs},back})
 }catch(err){KartReview.stop();back();throw err}
}
function raceGhost(sim,tape,row,restore){
 if(phase||socket)throw Error('busy');
 const target=KartTape.rivalTarget(sim,tape,row);
 const fromLobby=lobby.open,previous=Sim.id,oldLevel=level,oldMode=modeChoice;
 // A board entry is local to this challenge. Keep file imports, difficulty
 // preferences and the original lobby selection intact on return.
 setMode('trial');chooseMap(sim.id);
 if(!prepare()){chooseMap(previous);setMode(oldMode);chooseLevel(oldLevel);throw Error('playback')}
 pursuit={target,back(){
  showGhost=getPref('showGhost',0)===1;
  chooseMap(previous);setMode(oldMode);chooseLevel(oldLevel);
  if(fromLobby)openLobby();
  restore()
 }};
 start(target.race?'chase':'trial')
}
function finishChase(){
 raceOver=true;paused=false;
 const t=state.cars[0].finish,target=pursuit.target;
 const d=(Math.round(t*1000)-Math.round(target.duration*1000))/1000;
 modal(d===0?T('平局','Tie'):d<0?T('挑战成功！','Ghost beaten!'):T('挑战结束','Challenge complete'),
  T('你的用时  ','Your time  ')+duration(t)+'\n'+target.name+'  '+duration(target.duration)+'\n'+T('三圈差距  ','Race gap  ')+gap(d)+T(' 秒',' s'),
  T('再次挑战','Retry challenge'),()=>start('chase'));
 endTimer=setTimeout(()=>sound.stop(),1200)
}
KartBoard.init(courses,watchLap,raceGhost);
on('#duelRank',()=>KartBoard.show(Sim,'race'));
window.KartDuel?.mount(watchLap);
on('#openBoard',()=>KartBoard.show(Sim,modeChoice==='trial'?'trial':'race'));
on('#timeBoard',()=>KartBoard.show(Sim,'trial'));
const boardLink=new URLSearchParams(location.search);
if(!invited&&['race','trial','drivers'].includes(boardLink.get('board'))&&/^[0-3]$/.test(boardLink.get('track'))){
 const mode=boardLink.get('board');
 // Consume this invitation once. A refresh should not reopen a dismissed board.
 const cleanURL=new URL(location.href);
 cleanURL.searchParams.delete('board');cleanURL.searchParams.delete('track');
 try{history.replaceState(history.state,'',cleanURL)}catch{}
 chooseMap(Number(boardLink.get('track')));setMode(mode==='trial'?'trial':'solo');
 openLobby();KartBoard.show(Sim,mode)
}
on('#postLap',()=>{
 if(cover.hidden||!(raceOver||phase==='trial'&&paused))return;
 releaseReady();
 KartBoard.post(Sim,phase,state.cars[player],replayTape,trialTape)
});
const setText=(e,t)=>{if(e.textContent!==String(t))e.textContent=t};
const nitroCells=$$('.tank').map(node=>({node,fill:node.firstElementChild,text:node.querySelector('em')}));
const fuelLine=$('.fuelLine'), fuelLabel=$('#fuel'), boostInfo=$('#boostInfo'), boostKey=$('.touch [data-key="boost"]');
const hud=$('#hud'),resetKey=$('.touch [data-key="reset"]'),boostCaption=boostKey.querySelector('span');
const rearRadar=new window.KartRearRadar($('#rearRadar'),T);
const secondsLeft=t=>(Math.ceil(t*10-1e-8)/10).toFixed(1)+' s';
// The HUD only reads the current car's timers. The host/physics engine
// decides when a slipstream opens, breaks or triggers the burst.
const draftCue=document.createElement('div');
draftCue.id='draftCue';draftCue.hidden=true;
draftCue.innerHTML='<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 10h17a3.5 3.5 0 1 0-3.5-3.5M4 6h4a2.5 2.5 0 1 0-2.5-2.5M6 14h8a2.5 2.5 0 1 1-2.5 2.5"/></svg><strong></strong><small></small><div><div></div></div>';
$('.speed').append(draftCue);
const draftLabel=draftCue.querySelector('strong'),draftTime=draftCue.querySelector('small'),draftBar=draftCue.querySelector('div div');
function updateDraft(c){
 const burst=c.slip>0;
 const active=(phase==='solo'||phase==='online')&&!raceOver&&c.finish===null&&!(c.phased>0)&&(burst||c.draft>0);
 if(draftCue.hidden===active)draftCue.hidden=!active;
 if(!active)return;
 draftCue.classList.toggle('burst',burst);
 const progress=burst?c.slip/Sim.slipDuration:c.draft/Sim.draftDuration;
 const ready=!burst&&progress>=.9999;
 draftCue.classList.toggle('ready',ready);
 const hint=ready&&Sim.blockedPass(c,state.cars[1-player])?T('变线超车','Pull out'):T('出弯加速','Exit boost');
 setText(draftLabel,burst?T('尾流加速','Draft boost'):ready?hint:T('尾流','Draft'));
 setText(draftTime,burst||ready?'':Math.floor(progress*100)+'%');
 const bar='scaleX('+Math.min(1,progress).toFixed(3)+')';
 if(draftBar.style.transform!==bar)draftBar.style.transform=bar
}
function updateNitro(c){
 const count=Math.floor(c.charge),burn=c.boost>0,gold=count===Sim.boostCapacity,phased=c.phased>0;
 const charging=!gold&&Math.abs(c.drift)>.15&&Math.abs(Sim.laneOffset(c.progress,c.offset))<5.7&&active('drift')&&!active('brake')&&active('left')!==active('right');
 hud.classList.toggle('gold-ready',gold);
 hud.classList.toggle('gold-firing',c.gold>0);
 if(hud.classList.contains('phased')!==phased){
  hud.classList.toggle('phased',phased);
  // Keep existing touch captures until release, including a held reset.
  for(const button of [boostKey,resetKey])button.setAttribute('aria-disabled',String(phased))
 }
 for(let i=0;i<nitroCells.length;i++){
  const {node,fill,text}=nitroCells[i],fraction=Math.max(0,Math.min(1,c.charge-i));
  node.classList.toggle('ready',fraction>=1);
  const bar='scaleX('+Number(fraction.toFixed(3))+')';
  if(fill.style.transform!==bar)fill.style.transform=bar;
  setText(text,gold&&i===0?T('超级氮气','Super Nitro'):fraction>=1?T('就绪','Ready'):Math.min(99,Math.floor(100*fraction+1e-9))+'%')
 }
 boostKey.classList.toggle('ready',count>0&&!phased);
 const boostName=gold?T('超级氮气','Super Nitro'):T('氮气','Nitro');
 setText(boostCaption,gold?T('超级氮气','Super'):boostName);
 if(boostKey.getAttribute('aria-label')!==boostName)boostKey.setAttribute('aria-label',boostName);
 fuelLine.classList.toggle('firing',burn);
 fuelLine.classList.toggle('harvest',charging&&!phased);
 const reserve=T('氮气 ×','Nitro ×')+count;
 let fuel=reserve,info='';
 if(c.gold>0)fuel=T('超级氮气 ','Super Nitro ')+secondsLeft(c.gold);
 else if(burn)fuel=T('加速 ','Boost ')+secondsLeft(c.boost);
 else if(gold)fuel=phased?T('已储存','Stored'):T('持续 {remaining}','{remaining}',{remaining:secondsLeft(Sim.goldDuration)});
 if(phased)info=T('锁定 ','Locked ')+secondsLeft(c.phased);
 else if(charging)info=T('漂移蓄能','Charging');
 else if(count){
  const action=burn?T('续喷','Extend'):T('释放','Boost');
  info=(coarseInput.matches?T('轻触','Tap'):keyLabel('boost'))+' · '+action
 }else if(c.gold>0&&c.boost>c.gold+.001)info='+'+secondsLeft(c.boost-c.gold);
 else if(burn)info=reserve;
 setText(fuelLabel,fuel);
 setText(boostInfo,info)
}
let lastHud=-Infinity;
function updateSector(c){
 const {from,to}=state.section,run=c.startTime!==null;
 const distance=Math.max(0,Math.ceil((run?to:from)-c.progress));
 const progress=run?Math.max(0,Math.min(1,(c.progress-from)/(to-from))):0;
 setText($('#timer'),duration(sectorClock(c)));
 setText($('#personalBest'),Number.isFinite(drill.record.best)?T('练习最佳  ','Best  ')+short(drill.record.best/1000):'');
 const bar='scaleX('+progress.toFixed(3)+')';
 if($('#drillMeter i').style.transform!==bar)$('#drillMeter i').style.transform=bar;
 setText($('#drillMeter span'),(run?T('剩余 ','To finish · '):T('距计时线 ','Run-up · '))+distance+T(' 米',' m'));
 setText($('#splitStatus'),'')
}
function raceClock(c,t,trial){
 setText($('#lap'),c.lap);
 const elapsed=c.startTime===null?0:t-c.startTime;
 const lapClock=elapsed-c.lapTimes.reduce((a,b)=>a+b,0);
 setText($('#timer'),duration(trial?lapClock:(c.finish??t)));
 const bestLap=trial?chronos.records[3]:chronos.pb;
 setText($('#personalBest'),Number.isFinite(bestLap)?T('最佳  ','Best  ')+duration(bestLap):'');
 const row=chronos.display(c,t);
 for(let j=0;j<3;j++){
  const e=row[j];const cell=segs[j];
  const tone=e?.tone||(row.length===j?'current':'');
  if(cell.className!==tone)cell.className=tone;
  setText(cell,'S'+(j+1)+(e?'  '+short(e.value):''))
 }
 const e=chronos.notice,tag=$('#splitStatus');
 let delta='',tone='';
 if(e&&t-e.at<3.35&&!c.invalid){
  const whole=e.idx===2?chronos.rows[e.lap-1]?.[3]:null;
  tone=whole?.tone||e.tone;
  if(whole)delta=(whole.invalid?T('本圈无效','Invalid lap'):whole.tone==='purple'?T('最快圈','Fastest lap'):T('上一圈','Last lap'))+'  '+duration(whole.value);
  else delta='S'+(e.idx+1)+'  '+(e.tone==='purple'&&trial?T('分段最快','Best sector'):RaceTiming.colors[e.tone]);
  if(!e.invalid&&Number.isFinite((whole||e).delta))delta+='   '+gap((whole||e).delta);
  if(phase==='chase'){
   const difference=pursuit.target.gapAt(e.n,c.splits);
   delta=T('与影子差距  ','Ghost gap  ')+gap(difference);
   tone=difference<=0?'green':'yellow'
  }else if(trial&&pursuit&&whole&&!whole.invalid&&(trialTape.guest||pursuit.beatLap===e.lap)){
   const difference=(Math.round(whole.value*1000)-Math.round(pursuit.target.duration*1000))/1000;
   delta=(difference<0?T('挑战成功  ','Ghost beaten  '):T('与影子差距  ','Ghost gap  '))+gap(difference);
   tone=difference<=0?'green':'yellow'
  }
 }
 if(tag.className!==tone)tag.className=tone;setText(tag,delta)
}
function raceMessage(c,o,t,wrong){
 if(c.finish!==null)return drill||pursuit?'':T('已冲线 · 等待对手','Finished · Waiting for rival');
 if(o?.finish&&phase==='online')return T('剩余 ','Time left · ')+Math.max(0,Math.ceil(20+o.finish-t))+T(' 秒',' s');
 if(c.phased>0)return T('虚化中 · 氮气和回正已锁定','Phased · Nitro and Reset locked');
 if(wrong||c.stuck>1.4)return resetPrompt(wrong);
 if(c.invalid)return drill?T('回正后本次练习无效','Reset · Invalid run'):T('本圈无效 · 下一圈恢复计时','Invalid lap · Timing resumes next lap');
 if(t<-.15){
  if(drill)return T('飞驰起步 · 过线计时','Flying start · Cross to start');
  if(pursuit)return phase==='chase'?T('影子挑战 · 3 圈','Ghost race · 3 laps'):T('影子挑战 · 单圈','Ghost race · 1 lap');
  return player?T('你驾驶 02 蓝车','You drive 02 · Blue'):T('你驾驶 01 红车','You drive 01 · Red')
 }
 return phase==='trial'&&c.startTime===null?T('驶过起点开始计时','Cross the line to start the clock'):''
}
function updateHud(now){
 const c=state.cars[player],o=state.cars[1-player],t=state.time,trial=phase==='trial';
 if(!drill)chronos.update(state);
 // Keep split detection and input at full cadence. Only pace DOM/SVG writes.
 if(view.touchRace&&now!==undefined&&c.finish==null){
  if(now-lastHud<32)return false;
  lastHud=now;
 }
 // Match the host's rank, then use the same visual positions as the renderer.
 const ranked=sync?.snapshot.cars||state.cars;
 const leading=o&&ahead(ranked[player],ranked[1-player]);
 if(o)setText($('#rank'),leading?1:2);
 if(drill)updateSector(c);else raceClock(c,t,trial);
 setText($('#speed'),Math.round(Math.hypot(c.vx,c.vz)*3.6));
 setText($('#count'),t<0?Math.ceil(-t):t<.8?'GO!':'');
 updateNitro(c);
 updateDraft(c);
 $('#hint').hidden=t>6;
 const wrong=Math.cos(c.angle-Sim.at(c.progress).angle)<-.15;
 const onStrip=c.finish==null&&Sim.boostingInLane(c);
 if(cutCue.hidden===onStrip)cutCue.hidden=!onStrip;
 const message=raceMessage(c,o,t,wrong);
 setText($('#alert'),message);
 if(leading&&!message&&!raceOver&&!paused&&t>=0&&
    (phase==='solo'||(phase==='online'&&now-lastPacket<=250))){
  rearRadar.update(now,c,o)
 }else rearRadar.hide();
 // Separate the two dots slightly when the cars run side by side.
 let dx=0,dz=0;
 if(o){
  const [red,blue]=state.cars, len=Math.hypot(red.x-blue.x,red.z-blue.z);
  if(len>0&&len<23){const extra=(23-len)*.5/len;dx=(red.x-blue.x)*extra;dz=(red.z-blue.z)*extra}
 }
 state.cars.forEach((k,i)=>{dots[i].setAttribute('cx',104-k.x+(i?dx:-dx));dots[i].setAttribute('cy',-k.z+(i?dz:-dz))})
}
function autoDrive(){Sim.step(state,[Sim.bot(state,0,2),Sim.bot(state,1,2)])}

// Replay controls on the last accepted state instead of waiting another frame buffer.
function onlineState(now){
 if(now-lastSent>45)sendInput();
 if(sync)state=sync.sample(performance.now())
}
function loop(now){
 if(!phase)return;
 const dt=Math.min(.12,Math.max(0,(now-last)/1000));last=now;
 if(phase==='online'){
  if(now-lastPacket>9000)return networkError(T('网络中断，未收到赛道数据。','Connection lost. No race data received.'));
  onlineState(now);
 }else{
  acc+=dt;
  while(acc>=1/60){
   if(practice()){
    const local=watchingAI?{}:controls();local.boostPresses=boostPresses;
    if(phase==='solo')soloStep(local);else Sim.step(state,[local]);
    if(trialTape?.record(state)){
     if(!trialTape.guest){
      if(pursuit)pursuit.beatLap??=state.cars[0].lapTimes.length;
      else guests.delete(Sim.id)
     }
     ghostOptions()
    }
   }else autoDrive();
   boostPresses=0;taps.clear();acc-=1/60
   if(phase==='solo'&&state.cars[0].finish!==null&&opponentDone())break;
   if((drill||phase==='chase')&&state.cars[0].finish!==null)break;
  }
 }
 let shot=0,paintHud=true;
 if(phase==='demo'||phase==='tour'){
  if(state.cars[0].progress>=Sim.length){state=Sim.create();state.time=0;view.reset()}
  shot=phase==='tour'?4:[1,0,2,0,3,4,0,1][Math.floor(state.time/4.1)%8];
 }else if(phase==='solo'&&state.cars[0].finish!==null&&!opponentDone()){
  followAI();shot=5
 }else paintHud=updateHud(now)!==false;
 const ghost=phase==='chase'?pursuit.target.car(state.time):showGhost&&trialTape?trialTape.sample(state):null;
 if((trialTape||phase==='chase')&&paintHud){
  dots[1].style.display=ghost?'':'none';
  if(ghost){dots[1].setAttribute('cx',104-ghost.x);dots[1].setAttribute('cy',-ghost.z)}
 }
 const focus=watchingAI?1:player;
 if(phase==='online'||practice())view.liveFrame(dt);
 view.race(state,focus,dt,shot,ghost);sound.update(state,focus,dt,player);
 if(drill&&state.cars[0].finish!==null)return showSector(true);
 if(phase==='chase'&&state.cars[0].finish!==null)return finishChase();
 if(phase==='solo'&&state.cars[0].finish!==null&&opponentDone())return finish();
 anim=requestAnimationFrame(loop)
}
})();
