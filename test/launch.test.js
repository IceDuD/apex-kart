'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const script=read('assets/launch.js');
function launch({ua='iPhone',desktopPad=false,standalone=false,display=false,apk=false,
 reduced=false,search='',nav='navigate',loading=false}={}){
 const hooks={},timers=new Map(),classes=new Set();
 const root={dataset:{androidApp:String(apk)},classList:classes};
 classes.remove=classes.delete;
 const listen={addEventListener(k,fn){hooks[k]=fn},removeEventListener(k){delete hooks[k]}};
 const layer={hidden:true,...listen};
 const document={...listen,documentElement:root,getElementById:id=>id==='kartLaunch'?layer:null,
  readyState:loading?'loading':'interactive'};
 const window={...listen};
 vm.runInNewContext(script,{document,window,URL,location:new URL('https://kart.test/'+search),
  navigator:{userAgent:ua,standalone,platform:desktopPad?'MacIntel':'',maxTouchPoints:desktopPad?5:0},
  matchMedia:q=>({matches:q.includes('reduced')?reduced:display}),
  performance:{getEntriesByType:()=>[{type:nav}]},
  setTimeout:(fn,ms)=>{timers.set(ms,fn);return ms},clearTimeout:id=>timers.delete(id)});
 return {layer,classes,timers,hooks,done:window.kartIntro,document}
}
test('intro plays only for a native APK or a standalone Apple cold start',async()=>{
 for(const options of [{standalone:true},{ua:'Macintosh',desktopPad:true,display:true},
  {ua:'Android',apk:true,search:'?launch=app'}]){
  const x=launch(options);
  assert.equal(x.layer.hidden,false);assert.ok(x.classes.has('kartStarting'));
  x.hooks.animationend({animationName:'gridArrival'});assert.equal(x.layer.hidden,false);
  x.hooks.animationend({animationName:'gridDepart'});await x.done;
  assert.equal(x.layer.hidden,true);assert.equal(x.classes.size,0);assert.equal(x.timers.size,0)
 }
 for(const options of [{},{search:'?launch=app'},{ua:'Android',display:true},
  {standalone:true,search:'?room=123456'},{apk:true,search:'?setup=solo'},
  {standalone:true,search:'?board=race'},{apk:true,search:'?lang=en'},
  {standalone:true,reduced:true},{apk:true,nav:'reload'},{apk:true,nav:'back_forward'}]){
  const x=launch(options);
  assert.equal(x.layer.hidden,true);assert.equal(x.done,undefined);assert.equal(x.timers.size,0)
 }
});

test('a tap skips the intro, missing animation events and a suspended view cannot trap the user',async()=>{
 for(const fn of [x=>x.hooks.click(),x=>x.timers.get(2050)(),x=>x.hooks.pagehide(),
  x=>{x.document.hidden=true;x.hooks.visibilitychange()}]){
  const x=launch({apk:true});fn(x);await x.done;
  assert.equal(x.layer.hidden,true);assert.equal(x.classes.size,0)
 }
 const parsing=launch({standalone:true,loading:true});
 parsing.hooks.click();assert.equal(parsing.layer.hidden,false);
 parsing.hooks.DOMContentLoaded();await parsing.done;
 assert.equal(parsing.layer.hidden,true);
 const stalled=launch({apk:true,loading:true});
 stalled.timers.get(4200)();await stalled.done;assert.equal(stalled.layer.hidden,true)
});

test('the launch curtain runs before the landing page and the lobby has a single layout action',()=>{
 const html=read('index.html'),css=read('assets/board.css');
 assert.ok(html.indexOf('id="kartLaunch"')<html.indexOf('assets/launch.js'));
 assert.ok(html.indexOf('assets/launch.js')<html.indexOf('<header>'));
 assert.ok(html.indexOf('assets/launch.js')<html.indexOf('assets/pwa.js'));
 assert.match(read('assets/launch.css'),/@keyframes gridDepart/);
 const lobby=html.split('<dialog id="lobby">')[1].split('</dialog>')[0];
 assert.equal((lobby.match(/data-bind/g)||[]).length,1);
 assert.match(lobby,/id="lobbyLayout"[^>]+data-bind/);
 assert.doesNotMatch(html,/appBadge|appCaption|appDownload/);
 assert.match(css,/#lobby #openBoard,#lobby \.setupActions #lobbyLayout\{[^}]*top:var\(--lobby-edge\)[^}]*height:var\(--lobby-round\)/);
 assert.match(css,/right:calc\(var\(--lobby-edge\) \+ var\(--lobby-round\) \+ var\(--lobby-gap\)\)/)
});
