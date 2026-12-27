'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,'..',name),'utf8');
const code=read('assets/pwa.js');
const manifest=JSON.parse(read('manifest.webmanifest'));
const html=read('index.html');

test('install metadata resolves under both the preview origin and a project subpath',()=>{
 for(const base of ['https://icedud.github.io/apex-kart/','https://mobile.example/']){
  const url=new URL('manifest.webmanifest',base);
  for(const field of ['scope','id'])assert.equal(new URL(manifest[field],url).href,base);
  assert.equal(new URL(manifest.start_url,url).href,base+'?launch=app');
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.orientation,'landscape');
  for(const icon of manifest.icons){
   assert.ok(new URL(icon.src,url).href.startsWith(base+'assets/'));
   assert.ok(read(icon.src).length>0)
  }
 }
 assert.match(html,/rel="manifest"[^>]*crossorigin="use-credentials"/);
 assert.match(html,/apple-touch-icon.*180x180/);
 assert.ok(html.indexOf('assets/pwa.js')>html.indexOf('assets/app.js'))
});

function simulate({standalone=false,app=false,query='',dialogOpen=false,complete=true,offline=false,enabled=true,intro,english=false,navType='navigate',setTimer=setTimeout,
 userAgent='Safari',platform='MacIntel',maxTouchPoints=5,secure=true,apk=false,storage=new Map(),fetch,build='current'}={}){
 const scope='https://example.test/track/',events={},els={};
 const element=(tag='')=>({
  tag,dataset:{},classList:{add(){},toggle(){},contains:()=>false},attributes:{},setAttribute(k,v){this.attributes[k]=v},children:[],
  set textContent(v){this.children=[v]},
  get textContent(){return this.children.map(n=>typeof n==='string'?n:n.textContent).join('')},
  replaceChildren(){this.children=[]},append(...nodes){this.children.push(...nodes)},
  showModal(){this.open=true},close(){this.open=false;this.onclose?.()}
 });
 const $=sel=>els[sel]??=element();
 if(apk)Object.assign($('html').dataset,{androidApp:'true',androidVersion:'0.1.4',androidCode:'5'});
 $('#race').hidden=true;
 $('#lobby').open=dialogOpen;
 let launches=0,workerChecks=0;
 const messages=[];
 $('#enter').click=()=>{launches++;$('#lobby').open=true};
 $('meta[name="apex-build"]').content=build;
 const worker={build,postMessage(msg,[port]){
  messages.push(msg.type);
  if(msg.type==='REPAIR_OFFLINE'&&navigator.onLine)complete=true;
  port.postMessage({ready:complete,build:this.build})
 }};
 const reg={scope,active:worker,addEventListener(){},async update(){}};
 const navigator={standalone,platform,maxTouchPoints,userAgent,onLine:!offline};
 if(enabled)navigator.serviceWorker={controller:worker,addEventListener:(k,fn)=>events[k]=fn,
  getRegistration:async()=>{workerChecks++;return reg},ready:Promise.resolve(reg)};
 const localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
 const addEventListener=(k,fn)=>events[k]=fn;
 const scrolls=[];
 const ctx={localStorage,window:{kartIntro:intro,kartT:(z,e)=>english?e:z,isSecureContext:secure,addEventListener,
  performance:{getEntriesByType:()=>[{type:navType}]},scrollY:375,
  scrollTo({top,left,behavior}){scrolls.push({top,left,behavior});this.scrollY=top}
 },document:{
  querySelector:s=>s==='dialog[open]'?Object.values(els).find(el=>el.open)||null:$(s),
  addEventListener,documentElement:$('html'),createElement:element,
  createElementNS:(namespaceURI,tag)=>Object.assign(element(tag),{namespaceURI})
 },location:new URL(scope+query),URL,MessageChannel,navigator,setTimeout:setTimer,clearTimeout,fetch,AbortController,
 matchMedia:q=>({matches:app&&q==='(display-mode: standalone)'})};
 ctx.location.reload=()=>events.reload?.();
 vm.runInNewContext(code,ctx);
 events.DOMContentLoaded?.();
 return {events,$,messages,navigator,reg,location:ctx.location,scrolls,window:ctx.window,get launches(){return launches},get workerChecks(){return workerChecks}}
}
// The two MessageChannel replies may straddle a timer tick under load.
async function settle($){
 const deadline=Date.now()+2000;
 while($('html').dataset.appState==='loading'){
  if(Date.now()>deadline)assert.fail('Worker did not finish preparing the offline cache');
  await new Promise(resolve=>setTimeout(resolve,5))
 }
}
test('a new release offers a refresh, never reloads a running race or interrupts playback',async()=>{
 const {events,$,navigator}=simulate({standalone:true});
 let reloads=0;events.reload=()=>reloads++;
 await settle($);
 assert.equal($('#homeUpdate').hidden,true);
 const sw=navigator.serviceWorker;
 $('#race').hidden=false;
 sw.controller={...sw.controller,build:'next'};
 events.controllerchange();
 const deadline=Date.now()+2000;
 while($('#homeUpdate').hidden&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,5));
 assert.equal($('#boardUpdate').hidden,false);
 assert.equal(reloads,0);
 $('#boardUpdate').onclick();
 assert.equal(reloads,0);
 $('#race').hidden=true;
 $('#homeUpdate').onclick();
 assert.equal(reloads,1);
});

const atTop=[{left:0,top:0,behavior:'instant'}];
test('fresh installed launches show the home hero and never open setup',()=>{
 for(const options of [{standalone:true},{app:true,query:'?launch=app'},{apk:true}]){
  const page=simulate({...options,enabled:false});
  assert.equal(page.launches,0);
  assert.equal(page.$('#lobby').open,false);
  assert.deepEqual(page.scrolls,atTop)
 }
});

test('tabs, deep links and restored sessions keep their own destination',()=>{
 for(const options of [{},{query:'?launch=app'},{app:true,dialogOpen:true},
   ...['?room=123456','?board=race&track=0','?setup=online','?lang=en','#tracks'].map(query=>({standalone:true,query})),
   ...['reload','back_forward'].map(navType=>({standalone:true,navType}))]){
  const page=simulate({...options,enabled:false});
  assert.equal(page.launches,0);
  assert.deepEqual(page.scrolls,[])
 }
});

test('intro completion respects dialogs, active races and manual scrolling',async()=>{
 let finish;
 const intro=new Promise(resolve=>{finish=resolve});
 const launch=()=>simulate({intro,app:true,enabled:false});
 const idle=launch(),dialog=launch(),race=launch(),lobby=launch(),scrolled=launch();
 assert.deepEqual(idle.scrolls,[]);
 dialog.$('#appPanel').showModal();
 race.$('#race').hidden=false;
 lobby.$('#lobby').showModal();
 scrolled.window.scrollY=640;
 finish();await intro;
 assert.deepEqual(idle.scrolls,atTop);
 assert.equal(idle.launches,0);
 for(const page of [dialog,race,lobby,scrolled]){
  assert.equal(page.launches,0);
  assert.deepEqual(page.scrolls,[])
 }
 const failed=simulate({intro:Promise.reject(Error('intro unavailable')),apk:true});
 await Promise.resolve();
 assert.equal(failed.launches,0);
 assert.deepEqual(failed.scrolls,atTop)
});

test('missing assets are repaired silently on launch, without opening a dialog',async()=>{
 const {$,messages}=simulate({standalone:true,complete:false});
 assert.equal($('html').dataset.appState,'loading');
 await settle($);
 assert.deepEqual(messages,['CHECK_OFFLINE','REPAIR_OFFLINE']);
 assert.equal($('html').dataset.appState,'ready');
 assert.ok(!$('#appPanel').open);
 assert.equal($('#offlineNotice').hidden,true)
});

test('a cache gap detected offline is repaired automatically after reconnecting',async()=>{
 const {$,messages,navigator,events}=simulate({standalone:true,offline:true,complete:false});
 await settle($);
 assert.deepEqual(messages,['CHECK_OFFLINE']);
 assert.equal($('html').dataset.appState,'missing');
 assert.equal($('#offlineNotice').hidden,false);
 navigator.onLine=true;
 events.online();
 await settle($);
 assert.deepEqual(messages,['CHECK_OFFLINE','CHECK_OFFLINE','REPAIR_OFFLINE']);
 assert.equal($('html').dataset.appState,'ready');
 assert.equal($('#offlineNotice').hidden,true);
 assert.ok(!$('#appPanel').open)
});

test('the installed homepage opens offline even without worker support and keeps multiplayer labelled',async()=>{
 const normal=simulate({standalone:true,offline:true});
 const denied=simulate({standalone:true,offline:true,enabled:false});
 await settle(normal.$);
 assert.equal(normal.$('#offlineNotice').hidden,false);
 assert.equal(normal.$('html').dataset.appState,'ready');
 assert.equal(denied.$('html').dataset.appState,'unsupported');
 assert.equal(denied.launches,0);
 assert.deepEqual(denied.scrolls,atTop)
});

const iphone={platform:'iPhone',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Mobile Safari'};
const ipad={platform:'MacIntel',maxTouchPoints:5,userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari'};
const android={platform:'Linux armv8l',userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome Mobile Safari'};
const release=version=>({ok:true,text:async()=>html.replace(/name="apex-build" content="[^"]+"/,'name="apex-build" content="'+version+'"')});
test('the dock is restricted to the native app and installed Apple devices and respects race/modal/intro state',()=>{
 for(const mode of [iphone,ipad,android,{...iphone,query:'?launch=app'},{...android,app:true},{...ipad,maxTouchPoints:0,app:true}]){
  assert.equal(simulate({...mode,enabled:false}).$('#appDock').hidden,true)
 }
 for(const mode of [{...iphone,standalone:true},{...ipad,app:true},{...android,apk:true}]){
  const page=simulate({...mode,enabled:false}),{$}=page;
  assert.equal($('#appDock').hidden,false);
  $('html').classList.contains=()=>true;$('#dockPlay').onclick();
  $('html').classList.contains=()=>false;
  $('#race').hidden=false;$('#dockPlay').onclick();$('#dockCheck').onclick();
  assert.ok(!$('#releasePanel').open);
  $('#race').hidden=true;$('#appPanel').showModal();$('#dockPlay').onclick();
  assert.equal(page.launches,0);
  $('#appPanel').close();$('#dockPlay').onclick();$('#dockPlay').onclick();
  assert.equal(page.launches,1);
  assert.ok($('#lobby').open)
 }
});
test('the dock can be dismissed for one visit and gives a brief, localized way back to the game',()=>{
 assert.match(html,/id="dockDismiss" aria-label="[^"]+" data-en-label="[^"]+"/);
 assert.match(html,/id="dockTip" role="status" aria-live="polite"/);
 for(const device of [{...iphone,standalone:true},{...ipad,app:true,english:true},{...android,apk:true}]){
  let expire;
  const options={...device,enabled:false,storage:new Map(),setTimer(fn,ms){
   assert.ok(ms>=2000&&ms<=5000);expire=fn
  }};
  const page=simulate(options),{$,events}=page;
  const before=[...options.storage.entries()];
  $('#race').hidden=false;$('#dockDismiss').onclick();$('#race').hidden=true;
  $('#lobby').showModal();$('#dockDismiss').onclick();$('#lobby').close();
  assert.equal($('#appDock').hidden,false);
  $('#dockDismiss').onclick();
  assert.ok($('#appDock').hidden);
  assert.match($('#dockTip').textContent,device.english?/bottom of this page/:/介绍页底部/);
  assert.deepEqual([...options.storage.entries()],before);
  $('#dockPlay').onclick();$('#dockCheck').onclick();
  assert.equal(page.launches,0);assert.ok(!$('#releasePanel').open);
  if(device.apk)events.pagehide();else expire();
  assert.equal($('#dockTip').textContent,'');
  events.pageshow({persisted:true});
  assert.ok($('#appDock').hidden);
  $('#enter').click();assert.equal(page.launches,1);
  assert.equal(simulate(options).$('#appDock').hidden,false)
 }
});
test('manual web check bypasses the shell, rejects offline and invalid pages and retries without a downgrade',async()=>{
 let calls=0;
 const {$,navigator}=simulate({...ipad,standalone:true,offline:true,build:'20261227.3',fetch:async(url,options)=>{
  calls++;assert.match(url,/^https:\/\/example\.test\/track\/\?apex-check=\d+$/);
  assert.equal(options.cache,'no-store');assert.equal(options.mode,'same-origin');
  if(calls===1)return {ok:true,text:async()=>'<html>Login</html>'};
  return release(calls===2?'20261227-drivers-2':'20261227.3')
 }});
 await settle($);
 await $('#dockCheck').onclick();
 assert.equal(calls,0);assert.equal($('#releaseAction').textContent,'重新检查');
 navigator.onLine=true;
 await $('#releaseAction').onclick();
 assert.equal($('#releaseTitle').textContent,'暂时无法检查更新');
 await $('#releaseAction').onclick();
 assert.equal($('#releaseAction').textContent,'知道了');
 $('#releaseAction').onclick();
 await $('#dockCheck').onclick();
 assert.equal(calls,3);assert.equal($('#releaseTitle').textContent,'已是最新版本');
 assert.match($('#releaseText').textContent,/20261227\.3/)
});
test('an iOS update needs confirmation and a complete matching controller, even after a stale response',async()=>{
 let reloads=0,updates=0;
 const {$,events,reg,navigator}=simulate({...iphone,app:true,build:'20261227.3',fetch:async()=>release('20261227.4')});
 events.reload=()=>reloads++;
 await settle($);
 reg.update=async()=>{updates++};
 await $('#dockCheck').onclick();
 assert.equal($('#releaseAction').textContent,'立即更新');
 assert.equal(reloads+updates,0);
 await $('#releaseAction').onclick();
 assert.equal(reloads,0);assert.equal(updates,1);
 assert.equal($('#releaseTitle').textContent,'更新未完成');
 await $('#releaseAction').onclick();
 reg.update=async()=>{
  reg.installing={};
  setTimeout(()=>{
   reg.installing=null;
   navigator.serviceWorker.controller=reg.active={...reg.active,build:'20261227.4'};
   events.controllerchange()
  },10)
 };
 await $('#releaseAction').onclick();
 assert.equal(reloads,1)
});
test('an older CDN page cannot hide a newer release already verified for this installation',async()=>{
 const {$,events,navigator,reg}=simulate({...ipad,app:true,build:'20261227.3',fetch:async()=>release('20261227.3')});
 await settle($);
 navigator.serviceWorker.controller=reg.active={...reg.active,build:'20261227.4'};
 events.controllerchange();
 const deadline=Date.now()+2000;
 while($('#homeUpdate').hidden&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,5));
 await $('#dockCheck').onclick();
 assert.match($('#releaseText').textContent,/20261227\.4/);
 assert.equal($('#releaseAction').textContent,'立即更新')
});
test('closing or starting a race during the upgrade prevents reload, and a ready release does not download twice',async()=>{
 for(const interrupt of ['close','race','none']){
  let reloads=0;
  const {$,events,reg,navigator}=simulate({...ipad,standalone:true,fetch:async()=>release('next')});
  events.reload=()=>reloads++;
  await settle($);
  reg.update=async()=>assert.fail('already active');
  navigator.serviceWorker.controller=reg.active={...reg.active,build:'next'};
  await $('#dockCheck').onclick();
  const pending=$('#releaseAction').onclick();
  if(interrupt==='close')$('#releasePanel').close();
  if(interrupt==='race')$('#race').hidden=false;
  await pending;
  assert.equal(reloads,interrupt==='none'?1:0)
 }
});
test('iOS check ignores earlier dialogs and preserves language without worker support',async()=>{
 let resolve,calls=0,replaced;
 const {$,location}=simulate({...iphone,standalone:true,query:'?lang=en#tracks',english:true,enabled:false,
  fetch:()=>++calls===1?new Promise(r=>{resolve=r}):release('next')});
 location.replace=url=>{replaced=new URL(url)};
 const stale=$('#dockCheck').onclick();
 $('#releasePanel').close();
 await $('#dockCheck').onclick();
 resolve(release('current'));await stale;
 assert.equal($('#releaseAction').textContent,'Update now');
 await $('#releaseAction').onclick();
 assert.equal(replaced.searchParams.get('build'),'next');
 assert.equal(replaced.searchParams.get('lang'),'en');
 assert.equal(replaced.hash,'#tracks')
});
test('APK checks the native release and only hands off a higher version on a second tap',async()=>{
 let downloads=0;
 const {$,window}=simulate({...android,apk:true});
 for(const versionCode of [4,5,6]){
  window.apexAndroidUpdate={check:async()=>({versionCode,versionName:'0.1.'+(versionCode-1)}),
   download:async()=>{downloads++;return true}};
  await $('#dockCheck').onclick();
  assert.equal(downloads,0);
  const action=$('#releaseAction');
  if(versionCode===6){
   assert.equal(action.textContent,'下载新版 APK');
   const pending=action.onclick();
   assert.equal(downloads,1);
   await pending;
   assert.match($('#releaseText').textContent,/覆盖安装/)
  }else assert.equal($('#releaseTitle').textContent,'已是最新版本');
  action.onclick()
 }
});
test('only secure, online iPhone and iPad browser tabs show the Home Screen invitation',()=>{
 for(const id of ['iosHint','iosHow','iosDismiss','iosDone'])assert.ok(html.includes('id="'+id+'"'));
 for(const device of [iphone,ipad,{platform:'iPad',userAgent:'iPad Mobile Safari'}]){
  const {$}=simulate({...device,enabled:false});
  assert.equal($('#iosHint').hidden,false);
  $('#iosHow').onclick();
  assert.equal($('#appPanel').open,true);
  assert.equal($('#iosDone').hidden,false);
  assert.equal($('#appSteps').children.length,3);
  assert.match($('#appSteps').children[0].textContent,/Safari/)
 }
 for(const other of [android,{...ipad,maxTouchPoints:0},{...iphone,secure:false},{...iphone,offline:true}]){
  const {$}=simulate({...other,enabled:false});
  assert.equal($('#iosHint').hidden,true);
  assert.equal($('#iosDone').hidden,true);
  assert.equal($('#appSteps').children.length,0)
 }
});

test('Home Screen instructions pair two distinct SVG icons with localized action names',()=>{
 for(const english of [false,true]){
  const {$}=simulate({...ipad,english,enabled:false});
  $('#iosHow').onclick();
  const [share,add,confirm]=$('#appSteps').children;
  assert.match($('#appIntro').textContent,english?/full screen/:/全屏/);
  assert.match(share.textContent,english?/Share/:/分享/);
  assert.match(add.textContent,english?/Add to Home Screen/:/添加到主屏幕/);
  assert.match(confirm.textContent,english?/Open as Web App/:/作为网页 App 打开/);
  const shapes=[share,add].map(step=>{
   const icon=step.children[0].children[1].children[0];
   assert.equal(icon.namespaceURI,'http://www.w3.org/2000/svg');
   assert.equal(icon.tag,'svg');
   assert.equal(icon.attributes['aria-hidden'],'true');
   assert.equal(icon.children[0].tag,'path');
   return icon.children[0].attributes.d
  });
  assert.notEqual(shapes[0],shapes[1])
 }
});

test('the Home Screen guide closes normally and stays separate from connectivity changes',()=>{
 const {$,events,navigator}=simulate({...iphone,enabled:false});
 $('#iosHow').onclick();
 $('#appAction').onclick();
 assert.equal($('#appPanel').open,false);
 assert.equal($('#iosHint').hidden,false);
 $('#iosHow').onclick();
 navigator.onLine=false;
 events.offline();
 assert.equal($('#appPanel').open,false);
 assert.equal($('#iosHint').hidden,true);
 assert.equal($('#offlineNotice').hidden,false);
 navigator.onLine=true;
 events.online();
 assert.equal($('#iosHint').hidden,false);
 assert.equal($('#appPanel').open,false);
 assert.equal($('#appSteps').children.length,3)
});

test('dismissing either iOS prompt stays dismissed across reloads and in other tabs',()=>{
 for(const id of ['#iosDismiss','#iosDone']){
  const storage=new Map(),options={...iphone,enabled:false,storage};
  const {$}=simulate(options);
  if(id==='#iosDone')$('#iosHow').onclick();
  $(id).onclick();
  assert.equal($('#iosHint').hidden,true);
  assert.ok(!$('#appPanel').open);
  assert.equal(simulate(options).$('#iosHint').hidden,true)
 }
 const other=simulate({...ipad,enabled:false});
 other.events.storage({key:'apex.iosHint.dismissed',newValue:'1'});
 assert.equal(other.$('#iosHint').hidden,true);
 const blocked={get(){throw Error('blocked')},set(){throw Error('blocked')}};
 const current=simulate({...ipad,enabled:false,storage:blocked});
 current.$('#iosDismiss').onclick();
 current.events.online();
 assert.equal(current.$('#iosHint').hidden,true)
});

test('app launches hide installation steps and remember shared installation evidence',()=>{
 for(const mode of [{standalone:true},{app:true},{query:'?launch=app'}]){
  const storage=new Map(),options={...ipad,storage,enabled:false};
  const {$}=simulate({...options,...mode});
  assert.equal($('#iosHint').hidden,true);
  $('#iosHow').onclick();
  assert.ok(!$('#appPanel').open);
  assert.equal($('#appSteps').children.length,0);
  assert.equal($('#iosDone').hidden,true);
  assert.equal(simulate(options).$('#iosHint').hidden,!mode.query)
 }
 const tab=simulate({...iphone,enabled:false});
 tab.events.appinstalled();
 assert.equal(tab.$('#iosHint').hidden,true)
});

test('the Android APK shows the homepage without install prompts or service worker downloads',()=>{
 const apk=simulate({...android,apk:true,offline:true});
 assert.equal(apk.launches,0);
 assert.deepEqual(apk.scrolls,atTop);
 assert.equal(apk.$('#iosHint').hidden,true);
 assert.ok(!apk.$('#appPanel').open);
 assert.equal(apk.$('html').dataset.appState,'ready');
 apk.events.pageshow({persisted:true});
 assert.equal(apk.workerChecks,0)
});
