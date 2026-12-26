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

function simulate({standalone=false,app=false,query='',dialogOpen=false,complete=true,offline=false,enabled=true}={}){
 const scope='https://example.test/track/',events={},els={};
 const element=()=>({
  dataset:{},classList:{add(){},toggle(){}},setAttribute(){},replaceChildren(){},append(){},
  showModal(){this.open=true},close(){this.open=false}
 });
 const $=sel=>els[sel]??=element();
 $('#race').hidden=true;
 $('#lobby').open=dialogOpen;
 let launches=0;
 $('#enter').click=()=>{launches++;$('#lobby').open=true};
 const worker={postMessage(msg,[port]){
  if(msg.type==='REPAIR_OFFLINE'&&!offline)complete=true;
  port.postMessage({ready:complete})
 }};
 const reg={scope,active:worker,addEventListener(){},async update(){}};
 const navigator={standalone,platform:'MacIntel',maxTouchPoints:5,userAgent:'Safari',onLine:!offline};
 if(enabled)navigator.serviceWorker={getRegistration:async()=>reg,ready:Promise.resolve(reg)};
 const addEventListener=(k,fn)=>events[k]=fn;
 const ctx={window:{kartT:z=>z,isSecureContext:true,addEventListener},document:{
  querySelector:s=>s==='dialog[open]'?(dialogOpen?$('#lobby'):null):$(s),
  addEventListener,documentElement:$('html'),createElement:element
 },location:new URL(scope+query),URL,MessageChannel,navigator,setTimeout,clearTimeout,
 matchMedia:q=>({matches:app&&q==='(display-mode: standalone)'})};
 vm.runInNewContext(code,ctx);
 events.DOMContentLoaded?.();
 return {events,$,launches}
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
