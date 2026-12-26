'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../android',file),'utf8');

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
