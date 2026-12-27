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

function simulate({standalone=false,app=false,query='',dialogOpen=false,complete=true,offline=false,enabled=true,intro,english=false,navType='navigate',
 userAgent='Safari',platform='MacIntel',maxTouchPoints=5,secure=true,apk=false,storage=new Map()}={}){
 const scope='https://example.test/track/',events={},els={};
 const element=(tag='')=>({
  tag,dataset:{},classList:{add(){},toggle(){}},attributes:{},setAttribute(k,v){this.attributes[k]=v},children:[],
  set textContent(v){this.children=[v]},
  get textContent(){return this.children.map(n=>typeof n==='string'?n:n.textContent).join('')},
  replaceChildren(){this.children=[]},append(...nodes){this.children.push(...nodes)},
  showModal(){this.open=true},close(){this.open=false}
 });
 const $=sel=>els[sel]??=element();
 if(apk)$('html').dataset.androidApp='true';
 $('#race').hidden=true;
 $('#lobby').open=dialogOpen;
 let launches=0,workerChecks=0;
 const messages=[];
 $('#enter').click=()=>{launches++;$('#lobby').open=true};
 $('meta[name="apex-build"]').content='current';
 const worker={build:'current',postMessage(msg,[port]){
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
 },location:new URL(scope+query),URL,MessageChannel,navigator,setTimeout,clearTimeout,
 matchMedia:q=>({matches:app&&q==='(display-mode: standalone)'})};
 ctx.location.reload=()=>events.reload?.();
 vm.runInNewContext(code,ctx);
 events.DOMContentLoaded?.();
 return {events,$,messages,navigator,scrolls,window:ctx.window,get launches(){return launches},get workerChecks(){return workerChecks}}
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
