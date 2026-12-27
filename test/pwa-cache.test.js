'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const page=fs.readFileSync(path.join(root,'index.html'),'utf8');
const mime={html:'text/html; charset=utf-8',css:'text/css',md:'text/markdown',zip:'application/zip',js:'text/javascript',
  webmanifest:'application/manifest+json',png:'image/png',wav:'audio/wav',webp:'image/webp',svg:'image/svg+xml'};

// Simulate the service worker lifecycle without a running server or browser.
function worker(scope,stores=new Map(),failure='',navigator={}){
  const events={},fetched=[];
  let claimed=false,offline=false,activated=false,unread=0;
  const self={navigator,registration:{scope},addEventListener:(name,fn)=>events[name]=fn,
    skipWaiting(){activated=true},
    clients:{claim(){claimed=true}}};
  const caches={
    async has(name){return stores.has(name)},
    async keys(){return [...stores.keys()]},
    async delete(name){return stores.delete(name)},
    async open(name){
      if(!stores.has(name))stores.set(name,new Map());
      const data=stores.get(name);
      return {
        async keys(){return [...data.keys()].map(url=>({url}))},
        async put(url,response){
          if(failure==='quota'&&url.endsWith('grid.webp'))throw Error('quota');
          data.set(url,response)
        }
      }
    },
    async match(url,{cacheName,ignoreVary}){
      const response=stores.get(cacheName)?.get(url);
      if(!ignoreVary&&response?.headers.has('vary'))return;
      return response?.clone()
    }
  };
  async function fetch(input,options){
    const url=typeof input==='string'?input:input.url;
    if(offline)throw Error('network unavailable: '+url);
    assert.equal(options.redirect,'error');
    assert.ok(url.startsWith(scope));
    fetched.push(url);
    const name=url.slice(scope.length).split('?')[0]||'index.html';
    if(failure==='downloads'&&/\.(zip|md)$/.test(name))return new Response('Not found',{status:404});
    const body=fs.readFileSync(path.join(root,name));
    if(failure==='login'&&name==='index.html'||failure==='challenge'&&name==='assets/sim.js'){
      return new Response('<html>Please sign in</html>',{headers:{'content-type':'text/html'}})
    }
    if(failure==='redirect'&&name==='index.html')return Response.redirect('https://login.example/');
    const response=new Response(body,{headers:{'content-type':mime[name.split('.').pop()],vary:'Accept'}});
    if(failure==='bounded'&&name.startsWith('assets/')&&!name.endsWith('.zip')){
      assert.ok(++unread<=4,'connection slots are still held by unread responses');
      const clone=response.clone.bind(response);
      response.clone=()=>{
        const copy=clone(),read=copy.arrayBuffer.bind(copy);
        copy.arrayBuffer=async()=>{const bytes=await read();--unread;return bytes};
        return copy
      }
    }
    return response
  }
  vm.runInNewContext(source,{self,caches,fetch,URL});
  function dispatch(name,request){
    let task;
    events[name]({request,respondWith:p=>task=p,waitUntil:p=>task=p});
    return task
  }
  function request(relative,mode='same-origin',headers={},method='GET'){
    return dispatch('fetch',{url:new URL(relative,scope).href,mode,method,headers:new Headers(headers)})
  }
  async function check(type='CHECK_OFFLINE'){
    let task,result;
    events.message({data:{type},ports:[{postMessage:msg=>result=msg}],waitUntil:p=>task=p});
    await task;
    return result.ready
  }
  return {fetched,stores,dispatch,request,check,disableNetwork(){offline=true},claimed:()=>claimed,activated:()=>activated}
}

test('the offline indicator detects evictions, stale versions and invalid pages without downloading mixed releases',async()=>{
  const scope='https://example.test/game/';
  const sw=worker(scope);
  assert.equal(await sw.check(),false);
  await sw.dispatch('install');
  await sw.dispatch('activate');
  const requests=sw.fetched.length;
  assert.equal(await sw.check(),true);
  const cache=[...sw.stores.values()][0];
  const script=[...cache.keys()].find(url=>url.includes('/assets/sim.js'));
  const response=cache.get(script);
  cache.delete(script);
  cache.set(scope+'assets/sim.js?v=stale',response);
  assert.equal(await sw.check(),false);
  cache.set(script,response);
  sw.disableNetwork();
  assert.equal(await sw.check(),true);
  cache.set(scope,new Response('Not the game'));
  assert.equal(await sw.check(),false);
  sw.stores.clear();
  assert.equal(await sw.check(),false);
  assert.equal(sw.fetched.length,requests)
});

test('a driver can repair a partial cache online before reconnecting offline',async()=>{
  const sw=worker('https://preview.example/');
  await sw.dispatch('install');
  const cache=[...sw.stores.values()][0];
  cache.delete('https://preview.example/assets/alpine.webp');
  assert.equal(await sw.check(),false);
  assert.equal(await sw.check('REPAIR_OFFLINE'),true);
  sw.disableNetwork();
  assert.equal((await sw.request('assets/alpine.webp')).status,200);
  cache.clear();
  assert.equal(await sw.check('REPAIR_OFFLINE'),false)
});

test('an upgrade can take over with old tabs open and missing optional downloads',async()=>{
 const scope='https://icedud.github.io/apex-kart/';
 const old='apex-kart:shell:/apex-kart/:previous';
 const stores=new Map([[old,new Map([[scope,new Response('old page')]])]]);
 const sw=worker(scope,stores,'downloads');
 await sw.dispatch('install');
 assert.equal(sw.activated(),true);
 assert.ok(stores.has(old));
 const build=page.match(/name="apex-build" content="([^"]+)"/)[1];
 assert.equal(sw.fetched[0],scope+'?build='+build);
 await sw.dispatch('activate');
 assert.ok(!stores.has(old));
 sw.disableNetwork();
 assert.equal(await sw.check(),true);
 for(const link of ['?lang=zh','?launch=app','index.html']){
   const html=await (await sw.request(link,'navigate')).text();
   assert.ok(html.includes('assets/driver-board.js'));
   const src=html.match(/src="(assets\/board\.js\?v=\d+)"/)[1];
   assert.match(await (await sw.request(src)).text(),/AI 车手/);
 }
 assert.equal(sw.request('?lang=zh&board=drivers&track=0','navigate'),undefined);
 assert.equal(sw.request('?apex-check=1234','same-origin'),undefined);
});

test('mobile offline installs keep race playback without fetching desktop downloads',async()=>{
  for(const nav of [{userAgent:'iPhone Mobile'},{userAgent:'Android'},{userAgentData:{mobile:true}}]){
    const sw=worker('https://icedud.github.io/apex-kart/',new Map(),'',nav);
    await sw.dispatch('install');
    await sw.dispatch('activate');
    assert.equal(await sw.check(),true);
    assert.ok(!sw.fetched.some(url=>/\.(zip|md)(?:\?|$)/.test(url)));
    assert.ok(sw.fetched.some(url=>url.includes('driver-race.js')));
  }
});

test('offline launch, language switches and every local script, style and circuit work under each deployment scope',async()=>{
  for(const scope of ['https://preview.example/','https://icedud.github.io/apex-kart/','http://localhost:8644/']){
    const sw=worker(scope);
    await sw.dispatch('install');
    assert.equal(sw.claimed(),false);
    await sw.dispatch('activate');
    assert.equal(sw.claimed(),true);
    assert.equal(sw.fetched.length,new Set(sw.fetched).size);
    const build=page.match(/name="apex-build" content="([^"]+)"/)[1];
    for(const file of ['assets/APEX-KART-Driver-Kit.zip','docs/APEX-KART-Driver-v0.2.md','docs/APEX-KART-Driver-v0.2.en.md']){
      assert.ok(sw.fetched.includes(scope+file+'?v='+build));
    }
    assert.ok(!sw.fetched.some(url=>/board-store|server\.js|\/info|\/api\/|login|callback/.test(url)));
    sw.disableNetwork();
    assert.equal(sw.request('?lang=unknown','navigate'),undefined);
    const locales=['zh-Hans','zh-Hant','en','ja','ko','es','pt-BR','auto'];
    for(const route of ['',...locales.map(tag=>'?launch=app&lang='+tag),'?launch=app','index.html?lang=zh&setup=solo','?setup=trial&lang=en']){
      const response=await sw.request(route,'navigate');
      assert.equal(await response.text(),page)
    }
    const urls=[...page.matchAll(/(?:href|src)="(?:\.\/)?(assets\/[^"]+)"/g)].map(m=>m[1]);
    for(const url of new Set([...urls,'assets/canyon.webp','assets/alpine.webp','assets/neon.webp',
      'docs/APEX-KART-Driver-v0.2.md','docs/APEX-KART-Driver-v0.2.en.md','assets/APEX-KART-Driver-Kit.zip','assets/apple-touch-icon.png','assets/icon-192.png','assets/icon-512.png','manifest.webmanifest'])){
      const response=await sw.request(url);
      assert.equal(response?.status,200,url);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(path.join(root,url.split('?')[0])))
    }
    await assert.rejects(sw.request('assets/sim.js?v=invalid'),/network unavailable/)
  }
});

test('only app shell resources are intercepted, never signed links, rooms, APIs or other projects',()=>{
  const sw=worker('https://icedud.github.io/apex-kart/');
  for(const url of ['/?launch=app','/another-project/','?room=123456','?code=secret','?launch=app&state=abc',
    '?setup=secret','callback','info?board=1','api/laps','assets/sim.js?token=secret','assets/server.js',
    'https://cdn.example/peer.js','https://elsewhere.example/apex-kart/assets/sim.js']){
    assert.equal(sw.request(url,'navigate'),undefined,url)
  }
  assert.equal(sw.request('assets/sim.js','same-origin',{authorization:'Bearer test'}),undefined);
  assert.equal(sw.request('assets/grid.webp','same-origin',{range:'bytes=0-1'}),undefined);
  assert.equal(sw.request('assets/app.js','same-origin',{},'POST'),undefined)
});

test('install rejects HTML impostors, redirects and incomplete writes without touching the current game',async()=>{
  const scope='https://example.test/game/';
  for(const [failure,message] of [['login',/Unexpected game page/],['challenge',/Unexpected content type/],
    ['redirect',/Failed to fetch/],['quota',/quota/]]){
    const old=new Map([['apex-kart:shell:/game/:old',new Map()]]);
    const sw=worker(scope,old,failure);
    await assert.rejects(sw.dispatch('install'),message);
    assert.equal(sw.activated(),false);
    assert.equal(sw.claimed(),false);
    assert.deepEqual([...old.keys()],['apex-kart:shell:/game/:old'])
  }
});

test('a new worker retires only its own old shell and only on activation',async()=>{
  const previous='apex-kart:shell:/game/:old';
  const other=['apex-kart:shell:/:old','apex-kart:shell:/game/preview/:old','my-photos'];
  const stores=new Map([previous,...other].map(key=>[key,new Map()]));
  const sw=worker('https://example.test/game/',stores);
  await sw.dispatch('install');
  assert.ok(stores.has(previous));
  await sw.dispatch('activate');
  assert.ok(!stores.has(previous));
  for(const name of other)assert.ok(stores.has(name));
});

test('installation drains responses before a limited connection pool can stall the first win replay',async()=>{
  const sw=worker('https://example.test/apex-kart/',new Map(),'bounded');
  await sw.dispatch('install');
  await sw.dispatch('activate');
  sw.disableNetwork();
  assert.equal(await sw.check(),true);
  const clip=await sw.request('assets/first-win.js?v=1');
  assert.match(await clip.text(),/KartFirstWin/);
});
