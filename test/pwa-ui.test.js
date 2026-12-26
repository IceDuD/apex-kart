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

function simulate({standalone=false,app=false,query='',dialogOpen=false,complete=true,offline=false,enabled=true,
 userAgent='Safari',platform='MacIntel',maxTouchPoints=5,secure=true,apk=false,storage=new Map()}={}){
 const scope='https://example.test/track/',events={},els={};
 const element=()=>({
  dataset:{},classList:{add(){},toggle(){}},setAttribute(){},children:[],
  replaceChildren(){this.children=[]},append(child){this.children.push(child)},
  showModal(){this.open=true},close(){this.open=false}
 });
 const $=sel=>els[sel]??=element();
 if(apk)$('html').dataset.androidApp='true';
 $('#race').hidden=true;
 $('#lobby').open=dialogOpen;
 let launches=0,workerChecks=0;
 $('#enter').click=()=>{launches++;$('#lobby').open=true};
 const worker={postMessage(msg,[port]){
  if(msg.type==='REPAIR_OFFLINE'&&!offline)complete=true;
  port.postMessage({ready:complete})
 }};
 const reg={scope,active:worker,addEventListener(){},async update(){}};
 const navigator={standalone,platform,maxTouchPoints,userAgent,onLine:!offline};
 if(enabled)navigator.serviceWorker={getRegistration:async()=>{workerChecks++;return reg},ready:Promise.resolve(reg)};
 const localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
 const addEventListener=(k,fn)=>events[k]=fn;
 const ctx={localStorage,window:{kartT:z=>z,isSecureContext:secure,addEventListener},document:{
  querySelector:s=>s==='dialog[open]'?(dialogOpen?$('#lobby'):null):$(s),
  addEventListener,documentElement:$('html'),createElement:element
 },location:new URL(scope+query),URL,MessageChannel,navigator,setTimeout,clearTimeout,
 matchMedia:q=>({matches:app&&q==='(display-mode: standalone)'})};
 vm.runInNewContext(code,ctx);
 events.DOMContentLoaded?.();
 return {events,$,launches,get workerChecks(){return workerChecks}}
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
test('standalone opens setup once, respecting invitations, leaderboards and ordinary tab visits',async()=>{
 for(const [options,opens] of [[{},0],[{app:true},1],[{standalone:true},1],[{query:'?launch=app'},1],
   [{standalone:true,query:'?room=123456',dialogOpen:true},0],[{app:true,dialogOpen:true,query:'?board=race&track=0'},0]]){
  assert.equal(simulate(options).launches,opens)
 }
 await settle()
});

test('offline indicator waits for actual assets and online retry repairs an incomplete cache',async()=>{
 const { $ }=simulate({standalone:true,complete:false});
 assert.equal($('html').dataset.appState,'loading');
 await settle();
 assert.equal($('html').dataset.appState,'missing');
 $('#appBadge').onclick();
 await $('#appAction').onclick();
 await settle();
 assert.equal($('html').dataset.appState,'ready');
 assert.equal($('#appCaption').textContent,'可离线游玩')
});

test('the installed lobby opens offline even without worker support and keeps multiplayer labelled',async()=>{
 const normal=simulate({standalone:true,offline:true});
 const denied=simulate({standalone:true,offline:true,enabled:false});
 await settle();
 assert.equal(normal.$('#offlineNotice').hidden,false);
 assert.equal(normal.$('html').dataset.appState,'ready');
 assert.equal(denied.$('html').dataset.appState,'unsupported');
 assert.equal(denied.launches,1)
});

const iphone={platform:'iPhone',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Mobile Safari'};
const ipad={platform:'MacIntel',maxTouchPoints:5,userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari'};
const android={platform:'Linux armv8l',userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome Mobile Safari'};
test('only secure, online iPhone and iPad browser tabs show the Home Screen invitation',()=>{
 for(const id of ['iosHint','iosHow','iosDismiss','iosDone'])assert.ok(html.includes('id="'+id+'"'));
 for(const device of [iphone,ipad,{platform:'iPad',userAgent:'iPad Mobile Safari'}]){
  const {$}=simulate({...device,enabled:false});
  assert.equal($('#iosHint').hidden,false);
  assert.equal($('#appBadge').hidden,false);
  $('#iosHow').onclick();
  assert.equal($('#appPanel').open,true);
  assert.equal($('#iosDone').hidden,false);
  assert.equal($('#appSteps').children.length,3);
  assert.match($('#appSteps').children[0].textContent,/Safari/)
 }
 for(const other of [android,{...ipad,maxTouchPoints:0},{...iphone,secure:false},{...iphone,offline:true}]){
  const {$}=simulate({...other,enabled:false});
  assert.equal($('#iosHint').hidden,true);
  assert.equal($('#appBadge').hidden,true);
  assert.equal($('#iosDone').hidden,true);
  assert.equal($('#appSteps').children.length,0)
 }
});

test('dismissing either iOS prompt stays dismissed across reloads and in other tabs',()=>{
 for(const id of ['#iosDismiss','#iosDone']){
  const storage=new Map(),options={...iphone,enabled:false,storage};
  const {$}=simulate(options);
  if(id==='#iosDone')$('#iosHow').onclick();
  $(id).onclick();
  assert.equal($('#iosHint').hidden,true);
  assert.equal($('#appBadge').hidden,true);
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

test('app launches hide installation steps, retain offline status and remember shared installation evidence',()=>{
 for(const mode of [{standalone:true},{app:true},{query:'?launch=app'}]){
  const storage=new Map(),options={...ipad,storage,enabled:false};
  const {$}=simulate({...options,...mode});
  assert.equal($('#iosHint').hidden,true);
  assert.equal($('#appBadge').hidden,false);
  $('#appBadge').onclick();
  assert.equal($('#appSteps').hidden,true);
  assert.equal($('#iosDone').hidden,true);
  assert.equal(simulate(options).$('#iosHint').hidden,!mode.query)
 }
 const tab=simulate({...iphone,enabled:false});
 tab.events.appinstalled();
 assert.equal(tab.$('#iosHint').hidden,true)
});

test('the Android APK goes to setup without install prompts or service worker downloads',()=>{
 const apk=simulate({...android,apk:true,offline:true});
 assert.equal(apk.launches,1);
 assert.equal(apk.$('#iosHint').hidden,true);
 assert.equal(apk.$('#appBadge').hidden,true);
 assert.equal(apk.$('html').dataset.appState,'ready');
 apk.events.pageshow({persisted:true});
 assert.equal(apk.workerChecks,0)
});
