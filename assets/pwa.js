// Keep the public landing page and app launch separate. Room, language and
// leaderboard links have already registered their handlers before this script.
(() => {
'use strict';
const $=s=>document.querySelector(s), T=window.kartT;
const root=document.documentElement;
const installed=()=>navigator.standalone===true||
 ['standalone','fullscreen','minimal-ui'].some(mode=>matchMedia('(display-mode: '+mode+')').matches);
const androidApp=root.dataset.androidApp==='true';
const standalone=androidApp||installed();
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||
 (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const launch=new URL(location.href).searchParams.get('launch')==='app';
const entry=$('#appBadge'),dialog=$('#appPanel'),action=$('#appAction');
const secure=window.isSecureContext&&/^https?:$/.test(location.protocol);
const supported=secure&&'serviceWorker' in navigator;
const hint=$('#iosHint'),done=$('#iosDone');
const hideKey='apex.iosHint.dismissed';
let running=standalone||launch,registration,cache='loading',attempt=0,muted=false;
try{muted=localStorage.getItem(hideKey)==='1'}catch{}
const eligible=()=>secure&&apple&&!running&&!androidApp&&!muted&&!installed();
function dismiss(){
 muted=true;hint.hidden=true;
 try{localStorage.setItem(hideKey,'1')}catch{}
 if(dialog.open)dialog.close();
 describe()
}
$('#iosDismiss').onclick=done.onclick=dismiss;
$('#iosHow').onclick=()=>{describe();dialog.showModal()};
if(standalone&&apple){
 // Some engines share storage. iOS may instead isolate the home-screen app.
 try{localStorage.setItem(hideKey,'1')}catch{}
}
window.addEventListener('storage',e=>{if(e.key===hideKey&&e.newValue==='1'){muted=true;describe()}});

if(standalone||launch){
 root.classList.add('appLaunch');
 document.querySelector('meta[name="theme-color"]').content='#0c1328';
 document.addEventListener('DOMContentLoaded',()=>{
  if(!$('#lobby').open&&!document.querySelector('dialog[open]')&&$('#race').hidden)$('#enter').click()
 },{once:true})
}

function describe(){
 const offline=navigator.onLine===false;
 const updating=!!registration?.waiting&&!!registration.active;
 const states={
  loading:[T('正在准备离线赛道','Preparing tracks'),T('首次启动请保持联网，直到四条赛道都准备好。','Stay online until all four tracks are ready.')],
  ready:[T('可离线游玩','Offline ready'),T('四条赛道均可进行人机对战和单人计时。双人联机需要网络。','Race AI and Time Trial on all four tracks offline. Multiplayer needs a connection.')],
  missing:[T('离线资源未就绪','Tracks not saved'),T('请联网后重试，并确认设备有足够的可用空间。','Reconnect and try again. Check that there is space on this device.')],
  unsupported:[T('当前仅支持在线游玩','Online play only'),T('请使用支持离线存储的浏览器打开安全网址。','Open the HTTPS version in a browser with offline storage.')]
 };
 const [state,detail]=states[cache];
 const showSteps=eligible()&&!offline;
 hint.hidden=!showSteps;
 done.hidden=!showSteps;
 entry.hidden=androidApp||!secure||(!showSteps&&!running);
 root.dataset.appState=cache;
 $('#appCaption').textContent=updating?T('有新版本','Update available'):
  !showSteps?(cache==='loading'?T('准备离线','Saving tracks'):state):
   T('添加到主屏幕','Add to Home Screen');
 $('#appTitle').textContent=!showSteps?T('离线游玩','Offline play'):T('添加到主屏幕','Add to Home Screen');
 $('#appIntro').textContent=!showSteps?T('从主屏幕打开，直接进入发车大厅。','Launch straight into Race Setup from your Home Screen.'):
  T('轻点桌面图标，横屏直达发车大厅。','Go straight to Race Setup in landscape from your Home Screen.');
 const steps=$('#appSteps');
 steps.replaceChildren();
 steps.hidden=!showSteps;
 if(showSteps){
  const lines=[
   T('在 Safari 中轻点「分享」，选择「添加到主屏幕」。','In Safari, tap Share, then Add to Home Screen.'),
   T('如有「作为网页 App 打开」，保持开启并轻点「添加」。','Keep Open as Web App on if shown, then tap Add.'),
  ];
  lines.push(T('从新图标启动，首次联网等到「可离线游玩」。','Launch the icon online once and wait for “Offline ready”.'));
  for(const line of lines){const li=document.createElement('li');li.textContent=line;steps.append(li)}
 }
 $('#appState').textContent=updating?T('新版已下载','Update downloaded'):state;
 $('#appDetail').textContent=updating?T('关闭所有 APEX KART 窗口后重新打开，即可切换到新版。','Close all APEX KART windows and reopen to play the update.'):detail;
 action.textContent=cache==='missing'&&!offline?T('重新下载','Retry download'):T('知道了','Got it')
}
entry.onclick=()=>{describe();dialog.showModal()};
action.onclick=async()=>{
 if(cache==='missing'&&navigator.onLine!==false){prepare(true)}
 else dialog.close()
};
window.addEventListener('appinstalled',()=>{running=true;dismiss()});

// Confirm the actual cache on every launch. A home-screen app may have a
// different storage container from the Safari tab it was installed from.
function check(worker,retry){
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  const finish=ok=>{
   clearTimeout(timer);channel.port1.close();
   if(ok)resolve();else reject(Error('Incomplete offline cache'))
  };
  const timer=setTimeout(()=>finish(false),retry?50000:15000);
  channel.port1.onmessage=e=>finish(e.data?.ready===true);
  worker.postMessage({type:retry?'REPAIR_OFFLINE':'CHECK_OFFLINE'},[channel.port2])
 })
}
function watch(reg){
 function follow(){
  const worker=reg.installing;
  if(!worker)return;
  worker.addEventListener('statechange',()=>{
   if(worker.state==='installed'||worker.state==='activated')describe();
   if(worker.state==='redundant'&&!reg.active){cache='missing';describe()}
  })
 }
 follow();reg.addEventListener('updatefound',follow)
}
async function prepare(retry=false){
 if(androidApp){cache='ready';describe();return}
 if(!supported){cache='unsupported';describe();return}
 const id=++attempt;
 cache='loading';describe();
 const sw=navigator.serviceWorker;
 const scope=new URL('./',location.href).href;
 let timer;
 try{
  // Use an already installed worker when there is no network. Never take
  // readiness from another game sharing a github.io origin.
  const existing=await sw.getRegistration(scope);
  const local=existing?.scope===scope?existing:null;
  const reg=local?.active?local:await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
  if(id!==attempt)return;
  registration=reg;
  watch(reg);
  if(local?.active&&navigator.onLine!==false)reg.update().catch(()=>{});
  const ready=await Promise.race([sw.ready,new Promise((_,reject)=>{timer=setTimeout(reject,50000)})]);
  if(ready.scope!==scope||!ready.active)throw Error('Wrong worker scope');
  await check(ready.active,retry);
  if(id===attempt)cache='ready'
 }catch{if(id===attempt)cache='missing'}
 finally{clearTimeout(timer);if(id===attempt)describe()}
}
function connectivity(){
 const down=navigator.onLine===false;
 root.classList.toggle('appOffline',down);
 $('#multi').setAttribute('aria-label',down?T('双人联机，需联网','Multiplayer, connection required'):T('双人联机','Multiplayer'));
 $('#offlineNotice').hidden=!down;
 if(!down&&cache==='missing')prepare(true);else describe()
}
window.addEventListener('offline',connectivity);
window.addEventListener('online',connectivity);
window.addEventListener('pageshow',e=>{if(e.persisted)prepare()});
connectivity();
prepare()
})();
