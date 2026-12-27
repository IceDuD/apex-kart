'use strict';

// Bump for every release, including changes to unversioned art or scripts.
// Activate only after the complete shell is stored. Never navigate a running tab.
const BUILD='20261228.1';
const root=new URL(self.registration.scope);
const prefix='apex-kart:shell:'+root.pathname+':';
const release=prefix+BUILD;
const downloads=new Set(['docs/APEX-KART-Driver-v0.2.md','docs/APEX-KART-Driver-v0.2.en.md','assets/APEX-KART-Driver-Kit.zip']);
const files=new Set([
  'manifest.webmanifest',
  ...[
    'drivers.js','driver-grid.js','driver-race.js','driver-league.js','driver-board.js','driver-board.css','driver-brands.css',
    'mark.svg','apple-touch-icon.png','icon-192.png','icon-512.png',
    'style.css','story.css','story.js','sprint.webp','sprint-tall.webp','race.css','review.css','board.css','touch.css','pwa.css',
    'locale.js','locale.css','i18n/site.js','i18n/race.js','i18n/boards.js','i18n/controls.js','lang.js','rivals.js','sim.js','karts.js','island.js','road.js','render.js','sound.js',
    'worlds.js','bindings.js','touch-layout.js','touch.js','timing.js','tape.js','review.js','rear-radar.js',
    'match.js','netplay.js','peer.js','portable.js','friends.js','board.js','exhibition.js','first-win.js','duel.js','app.js','pwa.js','app-nav.js','launch.css','launch.js','launch-art.js','launch-sound.js','launch-flyby.wav',
    // The track picker loads additional scenery on demand.
    'alpine.webp','canyon.webp','circuit.webp','coast.webp','dusk.webp','neon.webp','sunset.webp',
    'duel.webp','grid.webp'
  ].map(name=>'assets/'+name)
]);

// The mobile spectator never needs to fetch the desktop development downloads.
if(self.navigator?.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(self.navigator?.userAgent)){
  downloads.clear()
}

function shellPaths(html){
  if(!html.includes('id="race"')||!html.includes('id="lobby"'))throw Error('Unexpected game page');
  if(!html.includes('<meta name="apex-build" content="'+BUILD+'">'))throw Error('Another release is live');
  const paths=new Map();
  // Match the exact version queried by the browser, de-duplicating preloads.
  for(const [,name,version=''] of html.matchAll(/\b(?:src|href)=["'](?:\.\/)?(assets\/(?:i18n\/)?[\w.-]+)(\?v=[\w.-]+)?["']/g)){
    if(!files.has(name))throw Error('Unknown game resource: '+name);
    paths.set(name,name+version);
  }
  for(const name of files){
    if(!paths.has(name)&&/\.(js|css)$/.test(name))throw Error('Incomplete game page: '+name);
  }
  return Array.from(files,name=>paths.get(name)||name)
}

async function readStatic(url){
  // An expired sign-in can return an HTML challenge even for a script.
  const response=await fetch(url,{cache:'no-store',mode:'same-origin',credentials:'same-origin',redirect:'error'});
  const mime=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
  const ext=new URL(url).pathname.split('.').pop();
  const types={js:['text/javascript','application/javascript','application/x-javascript'],
    css:['text/css'],md:['text/markdown','text/plain','application/octet-stream'],zip:['application/zip','application/x-zip-compressed','application/octet-stream'],wav:['audio/wav','audio/x-wav','audio/wave','audio/vnd.wave'],webp:['image/webp'],png:['image/png'],svg:['image/svg+xml']};
  if(response.status!==200||response.redirected||response.type==='opaque')throw Error('Failed to fetch '+url);
  if(ext==='webmanifest'){
    if(!(await response.clone().json()).start_url)throw Error('Invalid game manifest');
  }else if(!(types[ext]||['text/html']).includes(mime)){
    throw Error('Unexpected content type for '+url)
  }
  return response
}

async function install(){
  // The root URL can still be stale on an edge after a Pages deployment.
  const page=await readStatic(new URL('?build='+BUILD,root).href);
  const urls=shellPaths(await page.clone().text()).map(path=>new URL(path,root).href);
  // Drain bodies in small groups. Waiting for every header before reading
  // any body can stall the install when the HTTP connection pool fills up.
  // Keep the originals intact for Cache.put after the whole shell validates.
  const responses=[];
  for(let i=0;i<urls.length;i+=3){
    const batch=await Promise.all(urls.slice(i,i+3).map(async url=>{
      const response=await readStatic(url);
      await response.clone().arrayBuffer();
      return response
    }));
    responses.push(...batch)
  }
  // Keep the old release intact even if an asset fails or storage is full.
  const existing=await caches.has(release);
  const cache=await caches.open(release);
  try{
    await Promise.all(urls.map((url,i)=>cache.put(url,responses[i])));
    // A missing ZIP or an unrecognized Markdown MIME type must not pin the old UI.
    await Promise.allSettled(Array.from(downloads,async file=>{
      const url=new URL(file,root).href;
      // Bypass stale CDN copies while preserving the public offline download URL.
      await cache.put(url,await readStatic(url+'?v='+BUILD))
    }));
    await cache.put(root.href,page)
  }catch(error){
    if(!existing)await caches.delete(release);
    throw error
  }
}
self.addEventListener('install',event=>event.waitUntil(install().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==release).map(k=>caches.delete(k)));
  await self.clients.claim()
})()));

// Each approved resource has one static representation for this release.
// A navigation's Accept headers can differ from those of the prefetch.
const fromRelease=url=>caches.match(url,{cacheName:release,ignoreVary:true});
async function offlineReady(){
  const page=await fromRelease(root.href);
  if(!page)return false;
  const paths=shellPaths(await page.text());
  const cache=await caches.open(release);
  const urls=new Set((await cache.keys()).map(request=>request.url));
  // Check the cached HTML's exact versions. Filling a gap from a newer live
  // deployment could silently mix different versions of the physics and UI.
  return paths.every(path=>urls.has(new URL(path,root).href))
}
let repair;
async function confirmOffline(retry){
  if(await offlineReady().catch(()=>false))return true;
  if(!retry)return false;
  // Read the build marker before restoring. Never fetch files into a cache
  // for a different build, and share one repair across tabs.
  repair??=install().finally(()=>{repair=null});
  await repair;
  return offlineReady()
}
self.addEventListener('message',event=>{
  const port=event.ports?.[0],type=event.data?.type;
  if(!port||!['CHECK_OFFLINE','REPAIR_OFFLINE'].includes(type))return;
  event.waitUntil(confirmOffline(type==='REPAIR_OFFLINE').catch(()=>false).then(ready=>port.postMessage({ready,build:BUILD})))
});

const navigation={launch:['app'],lang:['zh','en','zh-Hans','zh-Hant','ja','ko','es','pt-BR','auto'],setup:['solo','trial','online','join','lan']};
function shellKey(request){
  if(request.method!=='GET'||request.headers.has('range')||request.headers.has('authorization'))return;
  const url=new URL(request.url);
  if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
  const path=url.pathname.slice(root.pathname.length);
  if(request.mode==='navigate'&&(path===''||path==='index.html')){
    // OAuth callbacks, invitation links and unknown routes always go to the network.
    for(const [key,value] of url.searchParams){
      if(!Object.hasOwn(navigation,key)||!navigation[key].includes(value))return
    }
    return root.href
  }
  if((files.has(path)||downloads.has(path))&&(!url.search||/^\?v=[\w.-]+$/.test(url.search)))return url.href
}
self.addEventListener('fetch',event=>{
  const key=shellKey(event.request);
  if(!key)return;
  event.respondWith(fromRelease(key).catch(()=>null)
    .then(cached=>cached||fetch(event.request)))
});
