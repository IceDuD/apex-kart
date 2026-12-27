'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');

const languages=[
 ['README.md','English'],['README.zh-Hans.md','简体中文'],['README.zh-Hant.md','繁體中文'],
 ['README.ja.md','日本語'],['README.ko.md','한국어'],['README.es.md','Español'],['README.pt-BR.md','Português']
];
const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replaceAll('\r','').trim();
const links=text=>Array.from(text.matchAll(/(?:href|src)="([^"]+)"|\]\(([^)]+)\)/g),m=>(m[1]||m[2]).replaceAll('&amp;','&'));
const game='https://icedud.github.io/apex-kart/',repo='https://github.com/IceDuD/apex-kart/';
const solo=game+'?setup=solo',online=game+'?setup=online',duel=game+'?board=drivers&track=3';
const apk=repo+'raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk';
const kit=repo+'raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip';
const peerLicense='https://github.com/peers/peerjs/blob/master/LICENSE';

for(const [file] of languages)test(file+' covers the same game, downloads and developer resources',()=>{
 const text=read(file),[nav,...lines]=text.split('\n');
 const menu=languages.map(([target,name])=>target===file?'<strong>'+name+'</strong>':'<a href="./'+target+'">'+name+'</a>');
 assert.equal(nav,'<p align="center">'+menu.join(' &nbsp;·&nbsp; ')+'</p>');
 const body=lines.join('\n');
 assert.deepEqual(body.match(/^#+(?= \S)/gm),['##','##','##','###']);
 const [top,ai,play,tech,local]=body.split(/^#{2,3} /m);
 const suffix=file.startsWith('README.zh-')?'.md':'.en.md';
 assert.deepEqual(links(top),[game,'./docs/media/social-preview.jpg',solo,duel,apk,kit,'./docs/media/stack.svg',
  './docs/play-guide'+suffix,'./docs/APEX-KART-Driver-v0.2'+suffix,'./DEPLOY.md']);
 assert.deepEqual(links(ai),[duel,'./assets/duel.webp',kit,'./docs/tyro-AI.kartai.json',duel]);
 assert.deepEqual(ai.match(/^\d\./gm),['1.','2.','3.']);
 assert.match(ai,/`[^\n`]+-[^\n`]+\.kartai\.json`/);
 assert.match(ai,/`revision`/);
 assert.deepEqual(links(play),[online,'./docs/media/duel.gif',online,solo,game+'?setup=trial']);
 assert.match(play,/seven languages|七種語言|七种语言|7言語|7개 언어|siete idiomas|sete idiomas/);
 assert.deepEqual(links(tech),['sim','render','netplay','driver-race','tape'].map(name=>'./assets/'+name+'.js'));
 assert.match(tech,/\b60\s*(?:Hz|步|次)/i);
 for(const term of ['WebGL 2','GLSL','WebRTC','PeerJS'])assert.ok(tech.includes(term),term);
 assert.deepEqual(links(local),[repo+'archive/refs/heads/main.zip','./LICENSE.md',peerLicense,'./CONTRIBUTING.md','./LICENSE.md']);
 assert.match(local,/```sh\nnpm start\nnpm test\n```/);
 for(const term of ['`index.html`','Node.js 22.6','`8633`','HTTP','WebSocket','**Star**','© 2026 IceDuD','PeerJS 1.5.5'])
  assert.ok(local.includes(term),term);
 const images=body.match(/<img\b[^>]+>/g)||[];
 assert.equal(images.length,4);
 for(const image of images)assert.match(image,/\balt="[^"]*[^"\s][^"]*"/);
 for(const target of links(text).filter(url=>url.startsWith('./'))){
  const stat=fs.statSync(path.join(root,target));
  assert.ok(stat.isFile()&&stat.size>0,target);
 }
});

test('README artwork includes a JPEG, SVG, WebP and looping gameplay GIF',()=>{
 const bytes=file=>fs.readFileSync(path.join(root,file));
 assert.equal(bytes('docs/media/social-preview.jpg').toString('hex',0,3),'ffd8ff');
 assert.match(read('docs/media/stack.svg'),/<svg\b/);
 assert.equal(bytes('assets/duel.webp').toString('ascii',8,12),'WEBP');
 const gif=bytes('docs/media/duel.gif');
 assert.equal(gif.toString('ascii',0,6),'GIF89a');
 assert.ok(gif.includes('NETSCAPE2.0\x03\x01\x00\x00'));
});

test('the legacy English link points back to the default README',()=>{
 const legacy=read('README.en.md');
 assert.ok(links(legacy).some(url=>/^(?:\.\/)?README\.md$/.test(url)));
 assert.ok(!legacy.includes('npm start'));
});
