'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{tmpdir}=require('node:os');
const read=file=>fs.readFileSync(path.join(__dirname,'../android',file),'utf8');

test('Android back cancels leaving a room or returns from practice without closing results',()=>{
 const clicks=[];
 const elements={};
 const byId=id=>elements[id]??={hidden:false,click(){clicks.push(id)}};
 let confirming=true;
 const root={
   document:{getElementById:byId,addEventListener(){},querySelectorAll:()=>[],
    querySelector:s=>confirming&&s==='.raLeave button'?byId('cancel'):null},
   window:{addEventListener(){},dispatchEvent(e){clicks.push(e.code)}},
   KeyboardEvent:class{constructor(_,init){Object.assign(this,init)}}
 };
 vm.runInNewContext(read('native.js'),root);
 const back=()=>assert.equal(root.window.apexBack(),true);
 back();
 confirming=false;back();
 byId('raceAnalysis').hidden=true;back();
 assert.deepEqual(clicks,['cancel','analysisBack','Escape']);
 byId('drillCard').hidden=true;back();
 assert.deepEqual(clicks.slice(3),['Escape','exitGame']);
});

test('native file export uses the APK origin, one chunk per acknowledgement and cancellation',async()=>{
 const events={},messages=[],origin='https://appassets.androidplatform.net';
 const listen=(name,fn)=>{events[name]=fn};
 const port={postMessage(m){messages.push(m)}};
 const file=Buffer.alloc(101*1024,37), blob=new Blob([file]);
 let errors=0;
 const root={document:{getElementById:()=>({}),addEventListener:listen},
  window:{addEventListener:listen,kartT:t=>t},location:{origin},alert(){errors++},
  fetch:async()=>({ok:true,blob:async()=>blob}),
  FileReader:class{
   async readAsDataURL(chunk){
    this.result='data:;base64,'+Buffer.from(await chunk.arrayBuffer()).toString('base64');
    this.onload()
   }
  }
 };
 vm.runInNewContext(read('native.js'),root);
 events.message({data:'apex-export',ports:[port]});
 let blocked=0;
 const save=href=>events.click({target:{closest:()=>({href,download:'赛车.json'})},preventDefault(){blocked++}});
 await save('blob:https://example.com/file');
 assert.equal(blocked,0);
 await save('blob:'+origin+'/file');
 assert.deepEqual(messages,['file:'+file.length+':赛车.json']);
 const reply=async data=>{port.onmessage({data});await new Promise(done=>setTimeout(done,12))};
 await reply('cancel');
 await save('blob:'+origin+'/next');
 assert.equal(messages.length,2);
 await reply('next');
 assert.equal(messages.length,3);
 await reply('next');
 await reply('next');
 assert.deepEqual(Buffer.concat(messages.slice(2,4).map(m=>Buffer.from(m.slice(5),'base64'))),file);
 assert.equal(messages[4],'end');
 await reply('done');
 assert.equal(errors,0)
});

test('APK manifest limits permissions, uses hardware rendering and landscape',()=>{
 const manifest=read('AndroidManifest.xml');
 assert.deepEqual(Array.from(manifest.matchAll(/<uses-permission android:name="([^"]+)"/g),m=>m[1]),['android.permission.INTERNET']);
 assert.match(manifest,/hardwareAccelerated="true"/);
 assert.match(manifest,/screenOrientation="sensorLandscape"/);
 assert.match(manifest,/usesCleartextTraffic="false"/)
});

test('Android imports the whole board selection and keeps single-file and export pickers separate',()=>{
 const activity=read('src/KartActivity.java');
 const board=read('../assets/board.js');
 assert.match(board,/input\.id='boardFile';input\.multiple=true/);
 assert.match(activity,/pickerMultiple = params\.getMode\(\) == FileChooserParams\.MODE_OPEN_MULTIPLE;/);
 assert.match(activity,/Intent\.ACTION_OPEN_DOCUMENT[^]*Intent\.EXTRA_ALLOW_MULTIPLE, pickerMultiple/);
 assert.match(activity,/Intent\.EXTRA_MIME_TYPES[^]*"application\/json"/);
 assert.match(activity,/setAllowFileAccess\(false\)/);
 assert.match(activity,/setAllowContentAccess\(false\)/);
 assert.match(activity,/"content"\.equals\(uri\.getScheme\(\)\)/);
 const parser=activity.slice(activity.indexOf('private static Uri[] selectedFiles'),activity.indexOf('private void sendInsets'));
 assert.match(parser,/LinkedHashSet<Uri> files/);
 assert.match(parser,/data\.getClipData\(\)[^]*i < clip\.getItemCount\(\)[^]*clip\.getItemAt\(i\)\.getUri\(\)[^]*!contentUri\(uri\)[^]*files\.add\(uri\)/);
 assert.match(parser,/data\.getData\(\)[^]*!contentUri\(single\)[^]*files\.add\(single\)/);
 assert.match(parser,/files\.isEmpty\(\) \|\| \(!multiple && files\.size\(\) != 1\)\) return null/);
 assert.match(parser,/return files\.toArray\(new Uri\[0\]\)/);
 const result=activity.slice(activity.indexOf('protected void onActivityResult'));
 assert.match(result,/result == RESULT_OK && data != null/);
 assert.match(result,/request == PICK[^]*picker = null;[^]*pickerMultiple = false;[^]*callback\.onReceiveValue\(accepted && [^]*isGame\(Uri\.parse\(current\)\)[^]*selectedFiles\(data, multiple\) : null\)/);
 assert.match(result,/request == SAVE[^]*exports\.picked\(contentUri\(uri\) \? uri : null\)/);
});

test('APK upgrades the previous mobile build and allows the intro to start with sound',()=>{
 const gradle=read('build.gradle'),activity=read('src/KartActivity.java');
 assert.match(gradle,/applicationId\s+'io\.github\.icedud\.apexkart\.mobile'/);
 assert.ok(Number(gradle.match(/versionCode\s+(\d+)/)?.[1])>7,'upgrade from 0.2.0');
 const version=gradle.match(/versionName\s+'([^']+)'/)[1];
 assert.ok(read('README.md').includes('## '+version+' verification'));
 assert.match(gradle,/inputs\.files\(.+'build.gradle'/);
 assert.match(activity,/loadUrl\(ORIGIN\s*\+\s*"\/index\.html\?launch=app"\)/);
 assert.match(activity,/setMediaPlaybackRequiresUserGesture\(false\)/);
 assert.match(activity,/endsWith\("\.wav"\)\)\s*mime\s*=\s*"audio\/wav"/);
 assert.match(activity,/mime\.startsWith\("audio\/"\)\s*\?\s*null\s*:/);
});

test('APK updates use fixed HTTPS endpoints and require a real main-frame gesture to leave the game',()=>{
 const activity=read('src/KartActivity.java');
 assert.ok(activity.includes('https://raw.githubusercontent.com/IceDuD/apex-kart/feature/mobile-controls/downloads/version.json'));
 assert.ok(activity.includes('https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk'));
 assert.match(activity,/new URL\(VERSION_URL\)\.openConnection\(\)/);
 assert.match(activity,/setInstanceFollowRedirects\(false\)/);
 assert.match(activity,/setUseCaches\(false\)/);
 assert.match(activity,/setConnectTimeout\(5000\)/);
 assert.match(activity,/setReadTimeout\(5000\)/);
 assert.match(activity,/body\.size\(\) \+ count > 1024/);
 assert.match(activity,/X-Content-Type-Options", "nosniff"/);
 assert.match(activity,/\/open-apk"\)\.equals\(req\.getUrl\(\)\.toString\(\)\)[^]*\/open-github"\)\.equals\(req\.getUrl\(\)\.toString\(\)\)[^]*req\.isForMainFrame\(\)[^]*"GET"\.equals\(req\.getMethod\(\)\)[^]*req\.hasGesture\(\)[^]*!req\.isRedirect\(\)[^]*isGame\(Uri\.parse\(current\)\)[^]*Intent\.ACTION_VIEW, download \? APK_URL : REPOSITORY_URL/);
 assert.ok(activity.includes('REPOSITORY_URL = Uri.parse("https://github.com/IceDuD/apex-kart");'));
 assert.match(activity,/if \(download\) \{\s*view\.postWebMessage\(new WebMessage\(opened/);
 assert.doesNotMatch(activity,/addJavascriptInterface|ACTION_INSTALL_PACKAGE/);
});

test('only a direct tap on the exact GitHub footer link gets a native browser handoff',async()=>{
 const events={},navigations=[],activation={isActive:true};
 const root={
  document:{getElementById:()=>({}),addEventListener:(name,f)=>{events[name]=f}},
  window:{addEventListener(){},navigator:{userActivation:activation}},
  location:{origin:'https://appassets.androidplatform.net',assign:path=>navigations.push(path)}
 };
 vm.runInNewContext(read('native.js'),root);
 const url='https://github.com/IceDuD/apex-kart';
 async function click({href=url,isTrusted=true,defaultPrevented=false,footer=true}={}){
  let blocked=false;
  const target={closest:s=>footer&&s==='a.githubStar[target="_blank"]'?{href}:null};
  await events.click({target,isTrusted,defaultPrevented,preventDefault(){blocked=true}});
  return blocked
 }
 assert.equal(await click({isTrusted:false}),true);
 assert.equal(await click({defaultPrevented:true}),false);
 assert.equal(await click({footer:false}),false);
 for(const href of [url+'/issues',url+'?next=example',url+'#anything','https://example.com/']){
  assert.equal(await click({href}),false)
 }
 activation.isActive=false;
 assert.equal(await click(),true);
 assert.deepEqual(navigations,[]);
 activation.isActive=true;
 assert.equal(await click(),true);
 assert.deepEqual(navigations,['/open-github']);
});

test('APK version checks reject failures and open only the local download action after user confirmation',async()=>{
 const handlers={},navigations=[],activation={isActive:true};
 let payload={versionCode:5,versionName:'0.1.4'},ok=true;
 const root={AbortController,setTimeout,clearTimeout,
  document:{getElementById:()=>({}),documentElement:{dataset:{androidCode:'5'}},addEventListener(){}},
  window:{addEventListener:(type,fn)=>{handlers[type]=fn},navigator:{userActivation:activation}},
  location:{assign:url=>navigations.push(url)},
  fetch:async(url,opts)=>{
   assert.equal(url,'/update.json');
   assert.equal(opts.cache,'no-store');
   assert.equal(opts.redirect,'error');
   assert.equal(opts.credentials,'omit');
   assert.ok(opts.signal instanceof AbortSignal);
   return {ok,json:async()=>payload}
  }
 };
 vm.runInNewContext(read('native.js'),root);
 const api=root.window.apexAndroidUpdate;
 assert.equal(await api.download(),false);
 assert.deepEqual({...await api.check()},payload);
 assert.equal(await api.download(),false);
 payload={versionCode:6,versionName:'0.1.5',url:'https://example.com/untrusted.apk'};
 assert.deepEqual({...await api.check()},{versionCode:6,versionName:'0.1.5'});
 activation.isActive=false;
 assert.equal(await api.download(),false);
 assert.deepEqual(navigations,[]);
 activation.isActive=true;
 const launch=api.download();
 assert.deepEqual(navigations,['/open-apk']);
 assert.equal(await api.download(),false);
 handlers.message({data:'apex-update:opened',isTrusted:false});
 handlers.message({data:'apex-update:opened',isTrusted:true,source:root.window});
 handlers.message({data:'apex-update:failed',isTrusted:true,source:null});
 assert.equal(await launch,false);
 const retry=api.download();
 handlers.message({data:'apex-update:opened',isTrusted:true,source:null});
 assert.equal(await retry,true);
 ok=false;
 await assert.rejects(api.check(),/Could not check/);
 assert.equal(await api.download(),false);
 ok=true;
 for(payload of [{versionCode:'6',versionName:'0.1.5'},{versionCode:6,versionName:'<bad>'},{}]){
  await assert.rejects(api.check(),/Invalid APK version/);
 }
 assert.deepEqual(navigations,['/open-apk','/open-apk']);
});

test('APK packs the web intro, homepage, race and room protocol alongside the native bridge',t=>{
 const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(tmpdir(),'apex-kart-pack-'));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const out=path.join(temp,'assets'),res=path.join(temp,'res');
 execFileSync(process.execPath,[path.join(root,'android/pack.js'),out,res],{windowsHide:true});
 const packed=file=>fs.readFileSync(path.join(out,file));
 const html=packed('index.html').toString();
 assert.match(html,/<html\b[^>]*data-android-app="true"/);
 const gradle=read('build.gradle');
 assert.equal(html.match(/<html\b[^>]*data-android-version="([^"]+)"/)[1],gradle.match(/versionName\s+'([^']+)'/)[1]);
 assert.equal(html.match(/<html\b[^>]*data-android-code="(\d+)"/)[1],gradle.match(/versionCode\s+(\d+)/)[1]);
 assert.doesNotMatch(html,/rel="manifest"/);
 for(const id of ['appDock','dockCheck','dockPlay','dockDismiss','dockTip','releasePanel'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/assets\/launch-art\.js[^]*assets\/launch-sound\.js[^]*assets\/launch\.js/);
 assert.match(html,/<script src="native\.js"/);
 assert.equal(packed('native.js').toString(),read('native.js'));
 for(const file of ['launch.css','launch-art.js','launch-sound.js','launch.js','launch-flyby.wav',
  'pwa.js','story.css','story.js','exhibition.js','app-nav.js','sim.js','peer.js']){
  // An APK-only prefix in peer.js would make web and Android rooms invisible to each other.
  assert.ok(packed('assets/'+file).equals(fs.readFileSync(path.join(root,'assets',file))),file);
 }
 // The WebView serves a restricted set of paths. A packed file alone is insufficient.
 const paths=Array.from(read('src/KartActivity.java').matchAll(/path\.matches\("([^"]+)"\)/g),m=>new RegExp('^'+m[1]+'$'));
 for(const file of ['locale.js','locale.css','i18n/site.js','i18n/boards.js','i18n/race.js','i18n/controls.js']){
  assert.ok(paths.some(re=>re.test('/assets/'+file)),file);
  assert.ok(packed('assets/'+file).equals(fs.readFileSync(path.join(root,'assets',file))),file);
 }
 const wav=packed('assets/launch-flyby.wav');
 assert.equal(wav.toString('ascii',0,4),'RIFF');
 assert.equal(wav.toString('ascii',8,12),'WAVE');
 assert.ok(wav.length>44);
 const app=packed('assets/app.js').toString();
 assert.ok(app.includes("$('#invite').value=liveRoom"));
 for(const file of ['app.js','board.js'])assert.match(packed('assets/'+file).toString(),/appassets\.androidplatform\.net/);
 for(const file of ['server.js','board-store.js'])assert.equal(fs.existsSync(path.join(out,'assets',file)),false);
});
