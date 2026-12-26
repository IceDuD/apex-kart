'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../android',file),'utf8');

test('Android keeps the WebView full size on both sides of the camera',()=>{
 const source=read('src/KartActivity.java');
 assert.doesNotMatch(source,/\.setPadding\(/);
 assert.match(source,/LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS/);
 assert.match(source,/LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES/);
 assert.match(source,/getSafeInsetTop\(\).*getSafeInsetRight\(\)\s*\+\s*","\s*\+\s*c.getSafeInsetBottom\(\).*getSafeInsetLeft\(\)/);
 assert.match(source,/onPageFinished[\s\S]*?sendInsets\(\)/)
});

test('cutout values follow a 180-degree flip, density changes and a display without a camera',()=>{
 const events={},vars={},sheets=[];
 const document={getElementById:()=>({}),addEventListener(){},createElement:()=>({}),
  head:{append(sheet){sheets.push(sheet.textContent)}},
  documentElement:{style:{setProperty(k,v){vars[k]=v}}}};
 const window={devicePixelRatio:3,addEventListener(k,fn){events[k]=fn}};
 vm.runInNewContext(read('native.js'),{document,window});
 const send=s=>events.message({data:'apex-insets:'+s});
 const expect=(top,right,bottom,left)=>{
  for(const [key,val] of Object.entries({top,right,bottom,left}))
   assert.equal(vars['--apk-'+key],'max('+val+'px,env(safe-area-inset-'+key+',0px))')
 };
 send('0,0,0,90;display:none');
 assert.equal(sheets.length,0);
 send('0,0,0,91');
 expect(0,0,0,31);
 send('0,91,0,0');
 expect(0,31,0,0);
 window.devicePixelRatio=2;
 events.resize();
 expect(0,46,0,0);
 send('72,0,16,0');
 expect(36,0,8,0);
 send('0,0,0,0');
 expect(0,0,0,0);
 assert.equal(sheets.length,1);
 assert.match(sheets[0],/#overview \.heroBar/);
 assert.match(sheets[0],/html #race,html #touchEditor/);
 assert.match(sheets[0],/orientation:portrait[\s\S]*--inset-left:var\(--apk-top\)/);
 assert.doesNotMatch(sheets[0],/padding|#raceSurface|#track/)
});
