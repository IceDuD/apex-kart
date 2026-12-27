'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const gradle=fs.readFileSync(path.join(__dirname,'build.gradle'),'utf8');
const versionCode=gradle.match(/^\s*versionCode\s+(\d+)\s*$/m)?.[1];
const versionName=gradle.match(/^\s*versionName\s+'(\d+\.\d+\.\d+)'\s*$/m)?.[1];
assert(versionCode&&versionName,'Expected the APK version in build.gradle');
const [out,res]=process.argv.slice(2).map(f=>path.resolve(f));
assert(out&&res&&out!==root&&res!==root);
fs.mkdirSync(path.join(out,'assets'),{recursive:true});
fs.mkdirSync(path.join(res,'drawable-nodpi'),{recursive:true});
fs.copyFileSync(path.join(root,'assets/icon-512.png'),path.join(res,'drawable-nodpi/kart_icon.png'));
const server=fs.readFileSync(path.join(root,'assets/server.js'),'utf8');
const list=server.split('const staticFiles = new Set(')[1].split('...[')[1].split('].map(name')[0];
const names=Array.from(list.matchAll(/'((?:i18n\/)?[a-z0-9.-]+)'/g),m=>m[1]);
for(const file of ['app.js','app-nav.js','sim.js','launch.js','launch-art.js','launch-sound.js','launch-flyby.wav','exhibition.js']){
 assert(names.includes(file),'Missing launch or race resource: '+file);
}
assert(!names.some(s=>s.includes('..')||s.includes('server')||s.includes('board-store')));
const changes={
 'index.html':[['class="language-pending"','class="language-pending" data-android-app="true" data-android-version="'+versionName+'" data-android-code="'+versionCode+'"'],
  [/<link rel="manifest"[^>]*>/,''],['</body>','<script src="native.js"></script>\n</body>']],
 'assets/app.js':[["location.hostname.endsWith('.github.io')","location.hostname==='appassets.androidplatform.net'"],
  ["$('#invite').value=invite.href","$('#invite').value=liveRoom"],
  ["'复制邀请链接','Copy Invite Link'","'复制房间号','Copy room code'"],
  ["'请长按链接复制','Press and hold to copy'","'请分享上方房间号','Share the room code above'"],
  ["if(!coarseInput.matches)return;\n // Fullscreen and orientation", "if(!coarseInput.matches||document.documentElement.dataset.androidApp)return;\n // Fullscreen and orientation"],
  ['好友通过链接加入','好友输入房间号加入'],['share your link','share your room code'],
  ['把邀请链接发给好友','把六位房间号发给好友'],['Send the invite link','Send the room code']],
 // Keep the same versioned room namespace as the web build.
 'assets/board.js':[["location.hostname.endsWith('.github.io')","location.hostname==='appassets.androidplatform.net'"]]
};
for(const file of ['index.html',...names.map(s=>'assets/'+s)]){
 const from=path.join(root,file),to=path.join(out,file);
 fs.mkdirSync(path.dirname(to),{recursive:true});
 if(!changes[file]){fs.copyFileSync(from,to);continue}
 let s=fs.readFileSync(from,'utf8').replace(/\r\n/g,'\n');
 for(const [a,b] of changes[file]){
  const next=s.replace(a,()=>b);
  assert.notEqual(next,s,'Source changed: '+file+' '+a);
  s=next
 }
 if(file==='index.html'){
  s=s.replaceAll('复制邀请链接','复制房间号').replaceAll('Copy Invite Link','Copy room code');
  s=s.replace('aria-label="邀请链接" data-en-label="Invite link"','aria-label="房间号" data-en-label="Room code"')
     .replace('把邀请链接发给好友','把六位房间号发给好友').replace('Send the invite link','Send the room code');
  for(const [,rel] of s.matchAll(/(?:href|src)="assets\/([^"?]+)/g))assert(names.includes(rel),rel)
 }
 if(file.endsWith('.js'))new (require('node:vm').Script)(s,{filename:file});
 fs.writeFileSync(to,s);
}
fs.copyFileSync(path.join(__dirname,'native.js'),path.join(out,'native.js'));
console.log('Packed '+names.length+' web assets, app shell and Android controls.');
