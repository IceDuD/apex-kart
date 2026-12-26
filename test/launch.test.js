'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const script=read('assets/launch.js');
const duration=12.4,endMs=duration*1000;
function launch({ua='iPhone',desktopPad=false,standalone=false,display=false,apk=false,fetch,
 reduced=false,search='',nav='navigate',loading=false,renderFailure=false,storage=new Map(),audio='running'}={}){
 const hooks={},timers=new Map(),classes=new Set(),frames=[],playback=[];
 let now=0,nextFrame,closed=false,stops=0,builds=0,unlock;
 const root={dataset:{androidApp:String(apk)},classList:classes};
 classes.remove=classes.delete;
 const listen={addEventListener(k,fn){hooks[k]=fn},removeEventListener(k){delete hooks[k]}};
 const layer={hidden:true,...listen,style:{},clientWidth:844,clientHeight:390};
 const canvas={getContext:()=>({})};
 const button={setAttribute(k,v){this[k]=v},querySelector:()=>button,
  addEventListener(k,fn){this[k]=fn},removeEventListener(k){delete this[k]}};
 const document={...listen,documentElement:root,getElementById:id=>({kartLaunch:layer,launchFilm:canvas,launchAudio:button})[id],
  querySelectorAll:q=>q==='#logo path'?Array.from({length:7},()=>({getAttribute:()=> 'M1 2'})):[],
  readyState:loading?'loading':'interactive'};
 class Context{
  get currentTime(){return now/1000}
  async decodeAudioData(bytes){
   return {channels:bytes.readUInt16LE(22),rate:bytes.readUInt32LE(24),
    size:bytes.readUInt32LE(40)/4,duration:bytes.readUInt32LE(40)/bytes.readUInt32LE(28)}
  }
  state=audio==='running'?'running':'suspended';
  resume(){
   if(audio==='denied')return Promise.reject(Error('autoplay denied'));
   if(audio==='blocked'){
    audio='tap';
    return new Promise(resolve=>{unlock=resolve})
   }
   this.state='running';
   return Promise.resolve()
  }
  createBuffer(channels,size,rate){
   return {channels,size,rate,getChannelData:()=>new Float32Array(size)}
  }
  createBufferSource(){
   return {connect(){},disconnect(){},start(at,offset){
    const {channels,size,rate}=this.buffer;
    playback.push({at,offset,buffer:{channels,size,rate}})
   },stop(){stops++}}
  }
  close(){closed=true;return Promise.resolve()}
 }
 const window={...listen,devicePixelRatio:3,fetch,
  drawKartIntro(ctx,width,height,t,paths){
   if(renderFailure)throw Error('renderer unavailable');
   frames.push({width,height,t,letters:paths.length});
   return 1-t/duration
  },
  AudioContext:audio==='none'?undefined:Context,
  kartIgnitionSound(){builds++;return [new Float32Array(64),new Float32Array(64)]}
 };
 vm.runInNewContext(script,{document,window,URL,Path2D:class{},location:new URL('https://kart.test/'+search),
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  navigator:{userAgent:ua,language:'zh-CN',standalone,platform:desktopPad?'MacIntel':'',maxTouchPoints:desktopPad?5:0},
  matchMedia:q=>({matches:q.includes('reduced')?reduced:display}),
  performance:{getEntriesByType:()=>[{type:nav}],now:()=>now},
  requestAnimationFrame:fn=>{nextFrame=fn;return 1},cancelAnimationFrame:()=>{nextFrame=null},
  setTimeout:(fn,ms)=>{timers.set(ms,fn);return ms},clearTimeout:id=>timers.delete(id)});
 return {layer,classes,timers,hooks,done:window.kartIntro,document,frames,button,canvas,playback,
  tick(ms){now=ms;nextFrame?.()},unlock:()=>unlock(),get stops(){return stops},get closed(){return closed},
  get builds(){return builds},tapSound(){
   let stopped=false;
   button.click({stopPropagation(){stopped=true}});
   if(!stopped)hooks.click()
  }}
}
test('intro plays only for a native APK or a standalone Apple cold start',async()=>{
 for(const options of [{standalone:true},{ua:'Macintosh',desktopPad:true,display:true},
  {ua:'Android',apk:true,search:'?launch=app'}]){
  const x=launch(options);
  assert.equal(x.layer.hidden,false);assert.ok(x.classes.has('kartStarting'));
  x.tick(endMs-1);assert.equal(x.layer.hidden,false);
  x.tick(endMs);await x.done;
  assert.equal(x.layer.hidden,true);assert.equal(x.classes.size,0);assert.equal(x.timers.size,0)
 }
 for(const options of [{},{search:'?launch=app'},{ua:'Android',display:true},
  {standalone:true,search:'?room=123456'},{apk:true,search:'?setup=solo'},
  {standalone:true,search:'?board=race'},{apk:true,search:'?lang=en'},{apk:true,search:'#tracks'},
  {standalone:true,search:'?track=0'},
  {standalone:true,reduced:true},{apk:true,nav:'reload'},{apk:true,nav:'back_forward'}]){
  const x=launch(options);
  assert.equal(x.layer.hidden,true);assert.equal(x.done,undefined);assert.equal(x.timers.size,0)
 }
});

test('the landscape canvas follows the stage through rotation within a 1920 × 1080 limit',async()=>{
 const x=launch({standalone:true});
 assert.deepEqual(x.frames[0],{width:1920,height:887,t:0,letters:7});
 x.layer.clientWidth=1024;x.layer.clientHeight=768;x.tick(endMs/2);
 assert.deepEqual(x.frames[1],{width:1440,height:1080,t:duration/2,letters:7});
 assert.equal(x.layer.style.opacity,.5);
 x.tick(endMs);await x.done;
 assert.equal(x.canvas.width,1);
 assert.equal(x.canvas.height,1)
});

test('a tap skips the intro, failed rendering and suspended views cannot trap the user',async()=>{
 for(const fn of [x=>x.hooks.click(),x=>x.timers.get(endMs+500)(),x=>x.hooks.pagehide(),
  x=>{x.document.hidden=true;x.hooks.visibilitychange()}]){
  const x=launch({apk:true});fn(x);await x.done;
  assert.equal(x.layer.hidden,true);assert.equal(x.classes.size,0);
  assert.equal(x.closed,true);assert.equal(x.stops,1)
 }
 const failed=launch({apk:true,renderFailure:true});await failed.done;
 assert.equal(failed.layer.hidden,true);assert.equal(failed.builds,0);
 const parsing=launch({standalone:true,loading:true});
 parsing.hooks.click();assert.equal(parsing.layer.hidden,false);
 parsing.hooks.DOMContentLoaded();await parsing.done;
 assert.equal(parsing.layer.hidden,true);
 const stalled=launch({apk:true,loading:true});
 stalled.timers.get(endMs+2600)();await stalled.done;assert.equal(stalled.layer.hidden,true)
});

test('the sound control toggles at film time, saves mute and never dismisses the intro',async()=>{
 const storage=new Map(),x=launch({apk:true,storage});
 assert.equal(x.button.href,'#sound');
 assert.equal(x.button['aria-pressed'],'true');
 assert.equal(x.button['aria-label'],'关闭开屏音效');
 assert.deepEqual(x.playback,[{at:0,offset:0,buffer:{channels:2,size:64,rate:32000}}]);
 x.tick(1400);x.tapSound();assert.equal(x.stops,1);assert.equal(x.layer.hidden,false);
 assert.equal(x.button.href,'#silent');
 assert.equal(x.button['aria-pressed'],'false');
 const muted=launch({apk:true,storage});
 assert.equal(muted.builds,0);assert.equal(muted.button.href,'#silent');
 muted.hooks.click();await muted.done;
 x.tick(2550);x.tapSound();
 assert.equal(x.playback[1].offset,2.55);assert.equal(x.builds,1);
 x.hooks.keydown({target:x.button,key:'Enter'});
 assert.equal(x.layer.hidden,false);
 x.hooks.keydown({target:x.button,key:'Escape',preventDefault(){},stopImmediatePropagation(){}});
 await x.done;
 assert.equal(x.closed,true);assert.equal(x.stops,2)
});

test('a pending autoplay request cannot duplicate audio after a tap or restart it after exit',async()=>{
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const x=launch({standalone:true,audio:'blocked'});
 assert.equal(x.button.href,'#silent');
 assert.equal(x.builds,0);
 x.tick(1600);x.tapSound();await settle();
 assert.equal(x.playback[0].offset,1.6);
 x.unlock();await settle();
 assert.equal(x.playback.length,1);assert.equal(x.button.href,'#sound');
 x.hooks.click();await x.done;
 const late=launch({standalone:true,audio:'blocked'});
 late.tick(endMs);await late.done;
 late.unlock();await settle();
 assert.equal(late.playback.length,0);assert.equal(late.closed,true)
});

test('recorded fly-by uses the same clock after mute, unmute or late decoding',async()=>{
 const bytes=fs.readFileSync(path.join(__dirname,'../assets/launch-flyby.wav'));
 const response={ok:true,arrayBuffer:async()=>bytes};
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const x=launch({standalone:true,fetch:async url=>{
  assert.equal(url,'assets/launch-flyby.wav');return response
 }});
 await settle();
 assert.deepEqual(x.playback[1],{at:7.84,offset:0,buffer:{channels:2,size:145920,rate:32000}});
 x.tick(8450);x.tapSound();assert.equal(x.stops,2);
 x.tick(9100);x.tapSound();await settle();
 assert.ok(Math.abs(x.playback[3].offset-1.26)<.001);
 x.hooks.click();await x.done;assert.equal(x.stops,4);
 for(const skip of [false,true]){
  let release;
  const y=launch({standalone:true,fetch:()=>new Promise(r=>{release=r})});
  y.tick(8700);if(skip)y.hooks.click();
  release(response);await settle();
  if(skip)assert.equal(y.playback.length,1);
  else assert.ok(Math.abs(y.playback[1].offset-.86)<.001);
  y.tick(endMs);await y.done
 }
});

test('denied and unavailable audio leave the film playable',async()=>{
 for(const audio of ['denied','none']){
  const x=launch({standalone:true,audio});await Promise.resolve();
  assert.equal(x.playback.length,0);
  assert.equal(x.layer.hidden,false);
  if(audio==='none')assert.equal(x.button.hidden,true);
  x.tick(endMs);await x.done;
  assert.equal(x.layer.hidden,true)
 }
});

test('the launch curtain runs before the landing page and the lobby has a single layout action',()=>{
 const html=read('index.html'),css=read('assets/board.css');
 assert.ok(html.indexOf('id="kartLaunch"')<html.indexOf('assets/launch.js'));
 assert.ok(html.indexOf('assets/launch.js')<html.indexOf('<header>'));
 assert.ok(html.indexOf('assets/launch.js')<html.indexOf('assets/pwa.js'));
 assert.ok(html.indexOf('id="launchFilm"')>html.indexOf('id="kartLaunch"'));
 assert.ok(html.indexOf('id="launchAudio"')>html.indexOf('id="kartLaunch"'));
 assert.match(read('assets/launch.css'),/rotate\(-?90deg\)/);
 const lobby=html.split('<dialog id="lobby">')[1].split('</dialog>')[0];
 assert.equal((lobby.match(/data-bind/g)||[]).length,1);
 assert.match(lobby,/id="lobbyLayout"[^>]+data-bind/);
 assert.doesNotMatch(html,/appBadge|appCaption|appDownload/);
 assert.match(css,/#lobby #openBoard,#lobby \.setupActions #lobbyLayout\{[^}]*top:var\(--lobby-edge\)[^}]*height:var\(--lobby-round\)/);
 assert.match(css,/right:calc\(var\(--lobby-edge\) \+ var\(--lobby-round\) \+ var\(--lobby-gap\)\)/)
});

test('lights out, centered KART, then the completed icon on phone and tablet',()=>{
 const ctx={};
 vm.runInNewContext(read('assets/launch-art.js'),ctx);
 const paths=[...read('index.html').split('<symbol id="logo"')[1].split('</symbol>')[0].matchAll(/<path\b[^>]*\sd="([^"]+)"/g)];
 assert.equal(paths.length,7);
 for(const [w,h] of [[1920,864],[1440,1080],[1136,640]]){
  let last=1;
  for(const t of [0,1.68,2.48,3.44,4.27,5.71,7.88,8.2,8.85,9.78,10.95,11.5,12.08,duration]){
   let lamps=0,tileCenter,tileSize,counter;
   // Track the actual positions of glyphs after Canvas transforms. Shadows
   // and highlights can paint the same glyph more than once.
   const letters=new Set(),stack=[];
   let matrix=[1,0,0,1,0,0],left,right;
   const project=(x,y)=>[matrix[0]*x+matrix[2]*y+matrix[4],matrix[1]*x+matrix[3]*y+matrix[5]];
   const gradient={addColorStop(){}};
   const drawing=new Proxy({
    createRadialGradient:()=>gradient,createLinearGradient:()=>gradient,
    globalAlpha:1,
    save(){stack.push([matrix,this.globalAlpha])},
    restore(){assert.ok(stack.length);[matrix,this.globalAlpha]=stack.pop()},
    translate(x,y){this.transform(1,0,0,1,x,y)},
    scale(x,y){this.transform(x,0,0,y,0,0)},
    transform(a,b,c,d,e,f){
     const [xx,yx,xy,yy]=matrix;
     matrix=[xx*a+xy*b,yx*a+yy*b,xx*c+xy*d,yx*c+yy*d,...project(e,f)]
    },
    beginPath(){this.points=[]},
    moveTo(a,b){this.points.push([a,b])},lineTo(a,b){this.points.push([a,b])},
    arc(a,b,r){if(b===519&&r===17)lamps++},
    fill(path){
     if(this.globalAlpha<=.001)return;
     if(paths.includes(path)){
      letters.add(paths.indexOf(path));
      if(path===paths[4])left=project(0,104);
      if(path===paths[6])right=project(532,0);
      return
     }
     if(this.points.length===80)tileSize=matrix[0]*864/h;
     if(this.points.length===15){
      tileCenter=project(0,0);
      counter=this.points.slice(-3)
     }
    }
   },{get:(o,k)=>k in o?o[k]:(()=>{})});
   const alpha=ctx.drawKartIntro(drawing,w,h,t,paths);
   assert.equal(stack.length,0);
   assert.ok(alpha>=0&&alpha<=last);
   if(t===4.27)assert.equal(lamps,1);
   if(t===5.71)assert.equal(lamps,3);
   if(t===7.88){assert.equal(lamps,5);assert.equal(alpha,1);assert.equal(letters.size,7)}
   if(t===8.2)assert.equal(lamps,0);
   if(t===8.85){
    assert.deepEqual(letters,new Set([4,0,5,6]));
    assert.equal(counter,undefined);assert.equal(tileSize,undefined);
    assert.ok(Math.abs((left[0]+right[0])/2-w/2)<w*.02,'center the K and T edges');
    assert.ok(Math.abs((left[1]+right[1])/2-h/2)<h*.04,'center KART vertically')
   }
   if(t===9.78){
    assert.ok(counter,'A is changing shape');
    for(const id of [1,2,3])assert.ok(!letters.has(id))
   }
   if(t===10.95||t===11.5){
    assert.equal(letters.size,0);assert.equal(alpha,1);
    assert.ok(tileSize>0&&counter);
    assert.ok(Math.hypot(tileCenter[0]-w/2,tileCenter[1]-h/2)<1);
    assert.ok(Math.abs(counter[0][0]/tileSize-11.5)<.001)
   }
   if(t===12.08)assert.ok(alpha>0&&alpha<1);
   last=alpha
  }
  assert.equal(last,0)
 }
});

test('stereo launch effects match the full film and end quietly',()=>{
 const ctx={atob};
 vm.runInNewContext(read('assets/launch-sound.js'),ctx);
 const [left,right]=ctx.kartIgnitionSound();
 for(const track of [left,right]){
  assert.equal(track.length,32000*duration);
  assert.ok(track.every(sample=>Math.abs(sample)<1));
  assert.ok(Math.abs(track.at(-1))<.0001)
 }
 assert.ok(left.some((sample,i)=>Math.abs(sample-right[i])>.1))
});
