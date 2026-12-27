'use strict';
// Node 22.6+ offline check. No listeners, external network requests or fixture writes.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {duplexPair} = require('node:stream');
const {compileFunction} = require('node:vm');
const {createRequire} = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || path.join(__dirname,'..'));
const dir = path.join(root,'assets');
const source = process.argv[3] ? path.resolve(process.argv[3]) : path.join(dir,'server.js');
const entry = compileFunction(fs.readFileSync(source,'utf8'),['require','__dirname','process','setInterval','console'],{filename:source});
const gameRequire = createRequire(path.join(dir,'server.js'));
// Generate a mock adapter for each run. Never inspect the machine's interfaces.
const {randomInt} = require('node:crypto');
const syntheticLAN = [10, randomInt(1,255), randomInt(1,255), randomInt(1,255)].join('.');
const local = 'localhost';
const domain = 'race.example.test';
const origin = 'https://' + domain;

// Execute the candidate as if it were in the distribution's assets directory.
function boot(env) {
  let host;
  const services = {
    'node:http':{...http,createServer(handler){
      host = http.createServer(handler);
      host.listen = (_port,_host,ready) => ready();
      return host;
    }},
    'node:os':{networkInterfaces:()=>({WLAN:[{family:'IPv4',address:syntheticLAN}]})}
  };
  entry(name=>services[name]||gameRequire(name),dir,{env,argv:[]},()=>({unref(){}}),{log(){}});
  return host;
}
function request(host, url, options = {}) {
  const {ws, origin:from, addr='127.0.0.1', method='GET', headers={}} = options;
  const agent = new http.Agent();
  agent.createConnection = () => {
    const [client,server] = duplexPair();
    for(const socket of [client,server]){
      socket.setTimeout = socket.setNoDelay = socket.setKeepAlive = socket.ref = socket.unref = () => socket;
      socket.remoteAddress = addr;
    }
    process.nextTick(()=>{host.emit('connection',server);client.emit('connect')});
    return client;
  };
  const h = {Host:local, ...headers};
  if (from) h.Origin=from;
  if (ws) Object.assign(h, {Connection:'Upgrade', Upgrade:'websocket',
    'Sec-WebSocket-Version':'13','Sec-WebSocket-Key':'dGhlIHNhbXBsZSBub25jZQ=='});
  return new Promise((resolve,reject)=>{
    const r = http.request({agent,path:url,method,headers:h});
    r.on('upgrade',(res,socket)=>{
      socket.end();
      resolve({status:res.statusCode,headers:res.headers});
    });
    r.on('response',res=>{
      const body=[];
      res.on('data',c=>body.push(c));
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(body)}));
    });
    r.on('error',reject);
    r.end();
  });
}
async function info(host,opts){
  const r=await request(host,'/info',opts);
  assert.equal(r.status,200);
  assert.equal(r.headers['cache-control'],'no-store');
  return JSON.parse(r.body);
}
async function upgrade(host,from,headers,expected){
  const r=await request(host,'/ws',{ws:true,origin:from,headers});
  assert.equal(r.status,expected,'WS '+JSON.stringify({from,headers}));
  if(expected===101)assert.equal(r.headers['sec-websocket-accept'],'s3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
}
const watchdog=setTimeout(()=>{console.error('Timed out');process.exit(1)},10000);
(async()=>{
  const lan=boot({}),pub=boot({PUBLIC_ORIGIN:origin+'/'}),prod=boot({NODE_ENV:'production'});
  assert.throws(()=>boot({PUBLIC_ORIGIN:origin+'/wrong-path'}));
  const files=['index.html','manifest.webmanifest','sw.js','docs/APEX-KART-Driver-v0.2.md','docs/APEX-KART-Driver-v0.2.en.md',...[
    'drivers.js','driver-grid.js','driver-race.js','driver-league.js','driver-board.js','driver-board.css','driver-brands.css','APEX-KART-Driver-Kit.zip',
    'pwa.js','app-nav.js','pwa.css','launch.css','launch.js','launch-art.js','launch-sound.js','launch-flyby.wav','apple-touch-icon.png','icon-192.png','icon-512.png',
    'mark.svg','style.css','story.css','story.js','sprint.webp','sprint-tall.webp','race.css','app.js','locale.js','locale.css','i18n/site.js','i18n/race.js','i18n/boards.js','i18n/controls.js','lang.js','peer.js','match.js','netplay.js','bindings.js','touch-layout.js','touch.js','touch.css','island.js','karts.js','render.js',
    'rivals.js','road.js','sim.js','sound.js','timing.js','worlds.js','alpine.webp','canyon.webp',
    'circuit.webp','coast.webp','dusk.webp','neon.webp','sunset.webp','phone-zh.webp','phone-en.webp','exhibition.js','first-win.js','duel.js','duel.webp','grid.webp',
    'tape.js','review.js','review.css','portable.js','friends.js','board.js','board.css'
  ].map(f=>'assets/'+f)];
  // Verify the actual versioned URLs too, including newly added scripts and
  // styles that an existing server might reject before they reach the page.
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const resources=html.matchAll(/(?:src|href)="(?:\.\/)?((?:assets\/[^"]+\.(?:js|css|png)|manifest\.webmanifest)(?:\?[^"]*)?)"/g);
  for(const [,url] of resources){
    const r=await request(lan,'/'+url);
    assert.equal(r.status,200,'LAN page asset '+url);
    assert.deepEqual(r.body,fs.readFileSync(path.join(root,url.split('?')[0])));
  }
  const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.md':'text/markdown','.zip':'application/zip','.png':'image/png',
    '.wav':'audio/wav','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
  for (const name of files){
    const r=await request(pub,'/'+name);
    assert.equal(r.status,200,name);
    assert.equal(r.headers['content-type'].split(';')[0],mime[path.extname(name)],name);
    assert.equal(r.headers['x-content-type-options'],'nosniff',name);
    assert.equal(r.headers['cache-control'],'no-cache',name);
    assert.deepEqual(r.body,fs.readFileSync(path.join(root,name)));
    if(name.endsWith('.png')){
      const edge=name==='assets/apple-touch-icon.png'?180:Number(name.match(/icon-(\d+)/)[1]);
      assert.equal(r.body.subarray(0,8).toString('hex'),'89504e470d0a1a0a',name);
      assert.equal(r.body.readUInt32BE(16),edge,name);
      assert.equal(r.body.readUInt32BE(20),edge,name);
    }
    if(name==='sw.js'||name==='manifest.webmanifest'){
      assert.ok(r.headers.etag,name);
      const check=await request(pub,'/'+name+'?v=1',{headers:{'If-None-Match':r.headers.etag}});
      assert.equal(check.status,304,name);
      assert.equal(check.body.length,0,name);
    }
  }
  const page=await request(pub,'/?room=123456');
  assert.equal(page.status,200);assert.equal(page.headers['referrer-policy'],'no-referrer');
  assert.equal((await request(pub,'/',{method:'HEAD'})).body.length,0);
  assert.equal((await request(pub,'/',{method:'POST'})).status,405);
  assert.equal((await request(pub,'/assets/coast.webp',{headers:{Range:'bytes=0-30'}})).status,206);
  for(const name of ['/.env','/.git/config','/assets/','/assets/server.js','/assets/%73erver.js','/assets/board-store.js','/board-v1.json',
    '/assets/hidden.js','/assets/settings.json','/package.json','/assets/../index.html','/%','/assets/sim.js.map',
    '/foo/index.html','/assets%5Capp.js','/assets/app.js%00','/assets/sw.js','/assets/../sw.js',
    '/assets/other.png','/test/pwa-cache.test.js','/private.webmanifest']){
    assert.equal((await request(pub,name)).status,404,name);
  }
  console.log('PASS',files.length,'game files, PWA headers, icons, revalidation, invitation, HEAD, range, private paths');
  assert.deepEqual((await info(lan)).urls,['http://'+syntheticLAN+':8633']);
  const proxy={'X-Forwarded-Host':domain,'X-Forwarded-Proto':'https'};
  for (const [host,opts] of [[lan,{addr:'192.0.2.1'}],[lan,{headers:proxy}],
    [lan,{headers:{Host:domain}}],[pub,{}],[pub,{headers:proxy}],[prod,{}]]){
    const i=await info(host,opts);
    assert.deepEqual(i.urls,[]);assert.equal(i.port,undefined);assert.equal(i.public,host!==lan);
  }
  console.log('PASS LAN invitations local only, no public interface addresses');
  await upgrade(lan,'http://'+local,{},101);
  await upgrade(lan,origin,{},403);
  await upgrade(pub,origin,{Host:'upstream.example.test'},101);
  await upgrade(pub,'https://elsewhere.example.test',proxy,403);
  await upgrade(pub,undefined,proxy,403);
  await upgrade(pub,'http://'+domain,{},403);
  await upgrade(prod,origin,{Host:domain},101);
  await upgrade(prod,origin,proxy,403);
  console.log('PASS WebSocket origin checks for LAN, fixed external origin and HTTPS host forwarding');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clearTimeout(watchdog));
