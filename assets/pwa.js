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
function offerRefresh(worker,data){
 if(!build||!data?.ready||!data.build||worker!==navigator.serviceWorker.controller)return;
 for(const id of ['#homeUpdate','#boardUpdate']){
  const button=$(id);
  button.hidden=data.build===build;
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
  const finish=ok=>{
   clearTimeout(timer);channel.port1.close();
   if(ok)resolve();else reject(Error('Incomplete offline cache'))
  };
  const timer=setTimeout(()=>finish(false),retry?50000:15000);
  channel.port1.onmessage=e=>{
   offerRefresh(worker,e.data);
   finish(e.data?.ready===true)
  };
  worker.postMessage({type:retry?'REPAIR_OFFLINE':'CHECK_OFFLINE'},[channel.port2])
 })
}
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
