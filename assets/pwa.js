// Room, language and leaderboard links have already registered their handlers.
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
const url=new URL(location.href),launch=url.searchParams.get('launch')==='app';
const dialog=$('#appPanel'),action=$('#appAction');
const secure=window.isSecureContext&&/^https?:$/.test(location.protocol);
const supported=secure&&'serviceWorker' in navigator;
const hint=$('#iosHint'),done=$('#iosDone');
const hideKey='apex.iosHint.dismissed';
let running=standalone||launch,attempt=0,muted=false;
try{muted=localStorage.getItem(hideKey)==='1'}catch{}
const eligible=()=>secure&&apple&&!running&&!androidApp&&!muted&&!installed();
function dismiss(){
 muted=true;
 try{localStorage.setItem(hideKey,'1')}catch{}
 updateHint()
}
$('#iosDismiss').onclick=done.onclick=dismiss;
$('#iosHow').onclick=()=>{if(!hint.hidden)dialog.showModal()};
action.onclick=()=>dialog.close();
if(standalone&&apple){
 // Some engines share storage. iOS may instead isolate the home-screen app.
 try{localStorage.setItem(hideKey,'1')}catch{}
}
window.addEventListener('storage',e=>{if(e.key===hideKey&&e.newValue==='1'){muted=true;updateHint()}});

if(standalone||launch){
 root.classList.add('appLaunch');
 document.querySelector('meta[name="theme-color"]').content='#0c1328';
}
// Only a fresh installed launch lands on the hero. Never reopen setup or
// move the page if the user has already navigated while the intro was up.
const nav=window.performance?.getEntriesByType?.('navigation')[0];
if(standalone&&!url.hash&&!['room','board','track','setup','lang'].some(key=>url.searchParams.has(key))&&
   nav?.type!=='reload'&&nav?.type!=='back_forward'){
 document.addEventListener('DOMContentLoaded',()=>{
  const startY=window.scrollY;
  const showHome=()=>{
   if(document.hidden||location.href!==url.href||window.scrollY!==startY||
      document.querySelector('dialog[open]')||!$('#race').hidden)return;
   window.scrollTo({left:0,top:0,behavior:'instant'})
  };
  const intro=window.kartIntro;
  if(intro?.then)intro.then(showHome,showHome);
  else showHome()
 },{once:true})
}

function installStep(text,path,label){
 const li=document.createElement('li'),line=document.createElement('span');
 line.textContent=text;
 if(path){
  const name=document.createElement('strong'),ns='http://www.w3.org/2000/svg';
  const icon=document.createElementNS(ns,'svg'),shape=document.createElementNS(ns,'path');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.setAttribute('aria-hidden','true');
  shape.setAttribute('d',path);
  icon.append(shape);name.append(icon,label);line.append(name)
 }
 li.append(line);
 return li
}

function updateHint(){
 const showSteps=eligible()&&navigator.onLine!==false;
 hint.hidden=!showSteps;
 done.hidden=!showSteps;
 if(!showSteps&&dialog.open)dialog.close();
 const steps=$('#appSteps');
 steps.replaceChildren();
 if(showSteps){
  $('#appTitle').textContent=T('添加到主屏幕','Add to Home Screen');
  $('#appIntro').textContent=T('轻点主屏幕图标，全屏开启 APEX KART。','Tap the Home Screen icon to open APEX KART in full screen.');
  action.textContent=T('知道了','Got it');
  steps.append(
   installStep(T('在 Safari 中轻点','In Safari, tap '),
    'M8 9H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2M12 15V2m-4 4 4-4 4 4',T('分享','Share')),
   installStep(T('选择','Choose '),
    'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM12 7.5v9M7.5 12h9',T('添加到主屏幕','Add to Home Screen')),
   installStep(T('如有「作为网页 App 打开」，保持开启，再点「添加」。','Keep Open as Web App on if shown, then tap Add.'))
  )
 }
}
window.addEventListener('appinstalled',()=>{running=true;dismiss()});

// A new controller can serve the next visit without restarting this session.
// Only offer a refresh after confirming a complete, different release.
const build=$('meta[name="apex-build"]')?.content;
let availableShell;
// Date + sequence, including the older YYYYMMDD-drivers-N release tags.
function newerWeb(next,base=build){
 const parts=s=>/^(\d{8})(?:[.-](?:[a-z]+-)?(\d+))?$/i.exec(s);
 const a=parts(next),b=parts(base);
 if(a&&b)return a[1]===b[1]?Number(a[2]||0)>Number(b[2]||0):a[1]>b[1];
 return next!==base
}
function offerRefresh(worker,data){
 if(!build||!data?.ready||!data.build||worker!==navigator.serviceWorker.controller)return;
 const newer=newerWeb(data.build);
 availableShell=newer?{worker,version:data.build}:null;
 $('#dockCheck').dataset.new=String(newer);
 for(const id of ['#homeUpdate','#boardUpdate']){
  const button=$(id);
  button.hidden=!newer;
  button.onclick=()=>{if($('#race').hidden&&!button.hidden)location.reload()}
 }
}
if(supported&&!androidApp)navigator.serviceWorker.addEventListener('controllerchange',()=>{
 const worker=navigator.serviceWorker.controller;
 if(worker)check(worker,false).catch(()=>{})
});

// Confirm the actual cache on every launch. A home-screen app may have a
// different storage container from the Safari tab it was installed from.
function check(worker,retry){
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  const finish=(ok,version)=>{
   clearTimeout(timer);channel.port1.close();
   if(ok)resolve(version);else reject(Error('Incomplete offline cache'))
  };
  const timer=setTimeout(()=>finish(false),retry?50000:15000);
  channel.port1.onmessage=e=>{
   offerRefresh(worker,e.data);
   finish(e.data?.ready===true,e.data?.build)
  };
  worker.postMessage({type:retry?'REPAIR_OFFLINE':'CHECK_OFFLINE'},[channel.port2])
 })
}
// Probe the same deployment as this installation. Never consider a cached
// navigation, a sign-in page, or the absence of a network to be "up to date".
async function webRelease(){
 const target=new URL('./',location.href);
 target.searchParams.set('apex-check',Date.now());
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const response=await fetch(target.href,{signal:ctrl.signal,cache:'no-store',
   mode:'same-origin',credentials:'same-origin',redirect:'error'});
  if(!response.ok||response.redirected)throw Error('Update unavailable');
  const page=await response.text();
  const next=page.match(/<meta name="apex-build" content="([\w.-]{1,64})">/)?.[1];
  if(!build||!next||!page.includes('id="race"')||!page.includes('id="lobby"'))throw Error('Unexpected page');
  // A CDN edge can briefly return older HTML than the worker already verified.
  if(availableShell&&availableShell.worker===navigator.serviceWorker?.controller&&
    (!newerWeb(next)||newerWeb(availableShell.version,next)))return availableShell.version;
  return next
 }finally{clearTimeout(timer)}
}
async function updateWeb(next,live){
 if(!supported){
  // No worker to upgrade. Request a fresh copy and preserve language and links.
  const fresh=new URL(location.href);
  fresh.searchParams.set('build',next);
  if(live())location.replace(fresh.href);
  return
 }
 const sw=navigator.serviceWorker,scope=new URL('./',location.href).href;
 const current=await sw.getRegistration(scope);
 const reg=current?.scope===scope?current:await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
 if(!live())return;
 if(reg.scope!==scope)throw Error('Wrong worker scope');
 // The automatic check may already have installed this release.
 async function useReady(repair){
  const worker=reg.active;
  if(!worker||sw.controller!==worker)return false;
  const version=await check(worker,repair).catch(()=>null);
  if(!live())return true;
  if(version!==next||worker!==sw.controller||worker!==reg.active)return false;
  location.reload();
  return true
 }
 if(await useReady(false)||!live())return;
 await reg.update();
 // The update promise can resolve before skipWaiting, cache population and claim.
 while(live()&&(reg.installing||reg.waiting||reg.active?.state==='activating'))
  await new Promise(resolve=>setTimeout(resolve,200));
 if(live()&&!await useReady(true))throw Error('Release not ready')
}
function mountDock(){
 const dock=$('#appDock'),button=$('#dockCheck'),panel=$('#releasePanel'),action=$('#releaseAction');
 dock.hidden=!(androidApp||apple&&standalone);
 if(dock.hidden)return;
 const idle=()=>!dock.hidden&&$('#race').hidden&&!root.classList.contains('kartStarting')&&!$('dialog[open]');
 $('#dockPlay').onclick=()=>{if(idle())$('#enter').click()};
 $('#dockDismiss').onclick=()=>{
  if(!idle())return;
  // Keep this choice in the current page only. A fresh launch restores the dock.
  dock.hidden=true;
  const tip=$('#dockTip');
  tip.textContent=T('滑到介绍页底部，也能进入游戏哦。','You can also start the game at the bottom of this page.');
  const clear=()=>{tip.textContent=''};
  const timer=setTimeout(clear,3200);
  window.addEventListener('pagehide',()=>{clearTimeout(timer);clear()},{once:true})
 };
 const version=androidApp?root.dataset.androidVersion:build;
 const local=T('当前版本 ','Current version ')+version;
 const close=()=>panel.close();
 let job=0;
 panel.onclose=()=>{if(!panel.open)job++};
 function show(title,text,label,handler){
  $('#releaseTitle').textContent=title;
  $('#releaseText').textContent=text;
  action.textContent=label;
  action.disabled=!handler;
  action.onclick=handler||null
 }
 function run(apply){
  if(!panel.open||!$('#race').hidden)return;
  const id=++job,live=()=>id===job&&panel.open&&$('#race').hidden;
  const retry=T('重新检查','Check again');
  const fail=()=>{
   if(!live())return;
   job++;
   show(apply?T('更新未完成','Update incomplete'):T('暂时无法检查更新','Could not check for updates'),
    T('请检查网络连接，稍后再试。当前版本仍可使用。','Check your connection and try again. You can keep playing this version.'),retry,()=>run())
  };
  if(navigator.onLine===false){fail();return}
  const pending=apply?T('正在更新…','Updating…'):T('正在检查更新…','Checking for updates…');
  show(pending,local,T('请稍候','Please wait'));
  const timer=setTimeout(fail,apply?55000:15000);
  async function perform(){
   if(apply){
    if(!androidApp)return updateWeb(apply,live);
    // Hand off synchronously within the tap so WebView retains user activation.
    if(!await window.apexAndroidUpdate.download())throw Error('No browser');
    if(live())show(T('已打开下载页','Download opened'),
     T('下载完成后，打开 APK 覆盖安装。请保留原应用，以便保留成绩和键位。','Open the downloaded APK to update in place. Keep the original app installed to retain records and controls.'),
     T('知道了','Got it'),close);
    return
   }
   const remote=androidApp?await window.apexAndroidUpdate.check():await webRelease();
   if(!live())return;
   const next=androidApp?remote.versionName:remote;
   const newer=androidApp?remote.versionCode>Number(root.dataset.androidCode):newerWeb(next);
   button.dataset.new=String(newer);
   if(!newer){
    show(T('已是最新版本','Up to date'),local,T('知道了','Got it'),close);
    return
   }
   show(T('发现新版本','Update available'),local+'  →  '+next,
    androidApp?T('下载新版 APK','Download APK'):T('立即更新','Update now'),()=>run(next))
  }
  return perform().catch(fail).finally(()=>clearTimeout(timer))
 }
 button.onclick=()=>{
  if(!idle())return;
  panel.showModal();
  return run()
 }
}
mountDock();
async function prepare(){
 if(androidApp){root.dataset.appState='ready';return}
 if(!supported){root.dataset.appState='unsupported';return}
 const id=++attempt;
 root.dataset.appState='loading';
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
  if(local?.active&&navigator.onLine!==false)reg.update().catch(()=>{});
  const ready=await Promise.race([sw.ready,new Promise((_,reject)=>{timer=setTimeout(reject,50000)})]);
  if(ready.scope!==scope||!ready.active)throw Error('Wrong worker scope');
  // Repair a missing asset once, silently. A failed repair can retry on reconnect.
  try{await check(ready.active,false)}
  catch(error){
   if(id!==attempt||navigator.onLine===false)throw error;
   await check(ready.active,true)
  }
  if(id===attempt)root.dataset.appState='ready'
 }catch{if(id===attempt)root.dataset.appState='missing'}
 finally{clearTimeout(timer)}
}
function connectivity(){
 const down=navigator.onLine===false;
 root.classList.toggle('appOffline',down);
 $('#multi').setAttribute('aria-label',down?T('双人联机，需联网','Multiplayer, connection required'):T('双人联机','Multiplayer'));
 $('#offlineNotice').hidden=!down;
 updateHint();
 if(!down&&root.dataset.appState==='missing')prepare()
}
window.addEventListener('offline',connectivity);
window.addEventListener('online',connectivity);
window.addEventListener('pageshow',e=>{if(e.persisted)prepare()});
connectivity();
prepare()
})();
