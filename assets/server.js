'use strict';

// HTTP + WebSocket room host. Run with Node 22.6+, no npm packages.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { spawn } = require('node:child_process');
const Sim = require('./sim.js');

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 8633);
const OPEN = process.argv.includes('--open');
const ROOT = fs.realpathSync(path.join(__dirname,'..'));
const GAME = 'apex-kart-race-v1';
const LOCAL = 'http://' + (HOST === '0.0.0.0' ? '127.0.0.1' : HOST) + ':' + PORT;
// A reverse proxy may rewrite Host. Pin the browser-facing origin explicitly
// instead of trusting values supplied in X-Forwarded-* request headers.
const external = process.env.PUBLIC_ORIGIN?.trim();
function publicOrigin(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PUBLIC_ORIGIN must be an HTTP(S) origin without a path, credentials, query or fragment.');
  }
  return url.origin;
}
const PUBLIC_ORIGIN = external ? publicOrigin(external) : '';
const PUBLIC = !!PUBLIC_ORIGIN || process.env.NODE_ENV === 'production';
function allowedOrigin(h) {
  if (PUBLIC_ORIGIN) return h.origin === PUBLIC_ORIGIN;
  if (!h.origin) return !PUBLIC;
  return h.origin === 'https://' + h.host || (!PUBLIC && h.origin === 'http://' + h.host);
}
function localLauncher(req) {
  if (PUBLIC || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return false;
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host || '')) return false;
  return !Object.keys(req.headers).some(name => name === 'forwarded' || name === 'x-real-ip' || name.startsWith('x-forwarded-'));
}
const rooms = new Map();
const peers = new Set();
const leaderboard = require('./board-store.js')({
  directory: process.env.APEX_DATA_DIR, root: ROOT, allowedOrigin
});

// Do not suggest virtual machine adapters or proxy tunnel IPs for invitations.
function invitations() {
  const addresses = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vmware|virtualbox|vbox|vethernet|hyper-v|loopback|wsl|tunnel|wireguard|tailscale|utun/i.test(name)) continue;
    for (const net of list) {
      if (net.internal || net.family !== 'IPv4') continue;
      if (HOST !== '0.0.0.0' && HOST !== net.address) continue;
      if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address)) continue;
      addresses.push('http://' + net.address + ':' + PORT);
    }
  }
  return [...new Set(addresses)];
}
// Only browser resources in the game distribution are public. Extra files in
// the project or assets directory are never implicitly downloadable.
const staticFiles = new Set(['index.html','manifest.webmanifest','sw.js', ...[
  'pwa.js','app-nav.js','pwa.css','launch.css','launch.js','launch-art.js','launch-sound.js','launch-flyby.wav','apple-touch-icon.png','icon-192.png','icon-512.png',
  'mark.svg','style.css','story.css','story.js','sprint.webp','sprint-tall.webp','race.css','app.js','lang.js','peer.js','match.js','netplay.js','bindings.js','touch-layout.js','touch.js','touch.css','island.js',
  'karts.js','render.js','rivals.js','road.js','sim.js','sound.js','timing.js','worlds.js',
  'tape.js','review.js','review.css','portable.js','friends.js','board.js','board.css',
  'alpine.webp','canyon.webp','circuit.webp','coast.webp','dusk.webp','neon.webp','sunset.webp',
  'phone-zh.webp','phone-en.webp','exhibition.js','duel.js','duel.webp','grid.webp'
].map(name => 'assets/' + name)]);
const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.webmanifest':'application/manifest+json; charset=utf-8',
  '.png':'image/png', '.wav':'audio/wav','.webp':'image/webp', '.svg':'image/svg+xml'
};
async function serve(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  // Revalidate the manifest, worker and shell together. Offline copies
  // live in the worker's versioned Cache Storage, not the HTTP cache.
  res.setHeader('Cache-Control','no-cache');
  if (req.url.startsWith('/api/')) return leaderboard(req,res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  const pathname = decodeURIComponent(req.url.split('?')[0]);
  if (pathname === '/info') {
    const local = localLauncher(req);
    const info = {game:GAME,rules:Sim.rules,leaderboard:true,public:PUBLIC,
      urls:local ? invitations() : [],port:local ? PORT : undefined};
    // Only initialise local storage when the leaderboard is actually opened.
    if (req.method === 'GET' && new URL(req.url,'http://localhost').searchParams.get('board') === '1') {
      try { info.boardId = await leaderboard.id(); }
      catch { info.leaderboard = false; info.boardId = null; }
    }
    res.writeHead(200, {'Content-Type':types['.json'], 'Cache-Control':'no-store'});
    return res.end(JSON.stringify(info));
  }
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!pathname.startsWith('/') || !staticFiles.has(name)) return res.writeHead(404).end();
  const mime = types[path.extname(name).toLowerCase()];
  const file = await fs.promises.realpath(path.join(ROOT,name));
  const relative = path.relative(ROOT, file);
  if (path.isAbsolute(relative) || relative.startsWith('..') ||
      relative.split(path.sep).join('/').toLowerCase() !== name.toLowerCase()) return res.writeHead(404).end();
  const stat = await fs.promises.stat(file);
  if (!stat.isFile()) return res.writeHead(404).end();
  const etag = 'W/"' + stat.size + '-' + Math.trunc(stat.mtimeMs) + '"';
  res.setHeader('ETag',etag);
  if (req.headers['if-none-match'] === etag) return res.writeHead(304).end();
  let start = 0, end = stat.size - 1;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (range) {
    start = Number(range[1]);
    if (range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) return res.writeHead(416, {'Content-Range':'bytes */' + stat.size}).end();
    res.setHeader('Content-Range','bytes ' + start + '-' + end + '/' + stat.size);
  }
  res.writeHead(range ? 206 : 200, {'Content-Type':mime, 'Accept-Ranges':'bytes','Content-Length':end-start+1});
  if (req.method === 'HEAD' || stat.size === 0) return res.end();
  const stream = fs.createReadStream(file,{start,end});
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}
const server = http.createServer((req, res) => {
  serve(req,res).catch(() => res.headersSent ? res.destroy() : res.writeHead(404).end());
});
server.maxConnections = 128;

// Small RFC 6455 transport. Only masked text messages (up to 4 KiB) and
// control frames are accepted. No extensions, binary frames, or compression.
function frame(peer, opcode, data) {
  if (peer.closed || !peer.socket.writable) return;
  if (peer.socket.writableLength > 512 * 1024) return peer.socket.destroy();
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const n = payload.length;
  const header = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
  header[0] = 0x80 | opcode;
  header[1] = n < 126 ? n : n < 65536 ? 126 : 127;
  if (n >= 65536) header.writeBigUInt64BE(BigInt(n),2);
  else if (n >= 126) header.writeUInt16BE(n,2);
  peer.socket.write(Buffer.concat([header,payload]));
}
function send(peer, data) {
  frame(peer,1,JSON.stringify(data));
}
function broadcast(room, data) {
  const message = JSON.stringify(data);
  for (const peer of room.players) {
    if (data.type === 'state' && peer.socket.writableLength > 65536) continue;
    frame(peer,1,message);
  }
}
function close(peer, code = 1000) {
  if (peer.closed) return;
  const payload = Buffer.alloc(2);
  payload.writeUInt16BE(code);
  frame(peer,8,payload);
  peer.closed = true;
  peer.socket.end();
  peer.socket.setTimeout(2000, () => peer.socket.destroy());
  peers.delete(peer);
  const room = peer.room;
  if (!room || !rooms.delete(room.code)) return;
  for (const other of room.players) {
    if (other !== peer) {
      send(other, {type:'left'});
      close(other);
    }
  }
}
function fail(peer, message) {
  send(peer,{type:'error',message});
  close(peer,1008);
}
const decoder = new TextDecoder('utf-8',{fatal:true});
function receive(peer, chunk) {
  if (peer.closed) return;
  let data = Buffer.concat([peer.pending, chunk]);
  while (data.length >= 2 && !peer.closed) {
    const fin = !!(data[0] & 128), op = data[0] & 15;
    let n = data[1] & 127, offset = 2;
    if ((data[0] & 0x70) || !(data[1] & 128) || (op >= 8 && (!fin || n > 125))) return close(peer,1002);
    if (n === 127) return close(peer,1009);
    if (n === 126) {
      if (data.length < 4) break;
      n = data.readUInt16BE(2);
      offset = 4;
      if (n < 126) return close(peer,1002);
    }
    if (n > 4096) return close(peer,1009);
    if (data.length < offset + 4 + n) break;
    const now = performance.now();
    if (now - peer.window >= 1000) { peer.window = now; peer.count = 0; }
    if (++peer.count > 320) return close(peer,1008);
    const payload = data.subarray(offset + 4,offset + 4 + n);
    for (let i=0; i<n; i++) payload[i] ^= data[offset + (i % 4)];
    data = data.subarray(offset + 4 + n);
    peer.seen = now;
    if (op === 8) return close(peer);
    if (op === 9) { frame(peer,10,payload); continue; }
    if (op === 10) continue;
    if ((op !== 0 && op !== 1) || (op === 0) !== !!peer.fragments) return close(peer,1002);
    const body = peer.fragments ? Buffer.concat([peer.fragments,payload]) : payload;
    if (body.length > 4096) return close(peer,1009);
    if (!fin) { peer.fragments = body; continue; }
    peer.fragments = null;
    let message;
    try { message = JSON.parse(decoder.decode(body)); }
    catch { return close(peer,1007); }
    if (!message || typeof message.type !== 'string') return close(peer,1008);
    handle(peer,message,now);
  }
  peer.pending = data;
}
server.on('upgrade', (req,socket,head) => {
  socket.on('error',() => socket.destroy());
  const h = req.headers, key = h['sec-websocket-key'];
  if (req.url !== '/ws' || req.method !== 'GET' || !h.host ||
      h.upgrade?.toLowerCase() !== 'websocket' || h['sec-websocket-version'] !== '13' ||
      !/^[a-zA-Z0-9+/]{22}==$/.test(key || '') ||
      !allowedOrigin(h) ||
      peers.size >= 64) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.setNoDelay(true);
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  const now = performance.now();
  const peer = {socket,pending:Buffer.alloc(0),seen:now,joined:now,window:now,count:0};
  peers.add(peer);
  socket.on('data',chunk => receive(peer,chunk));
  socket.on('end',() => close(peer));
  socket.on('close',() => close(peer));
  if (head.length) receive(peer,head);
});

// Clients send controls only. The server owns contacts, clock, and results.
const INPUT_TIMEOUT = 650;
const neutral = () => ({gas:false, brake:false, steer:0, drift:false, boost:false, boostPresses:0, reset:false});
function start(room) {
  room.state = room.sim.create('online');
  room.ready = [false,false];
  room.phase = 'race';
  room.stamp = performance.now();
  room.elapsed = 0;
  room.step = 0;
  for (const p of room.players) {
    p.seq = 0;
    p.input = neutral();
    p.tapReset = false;
    p.boostPresses = 0;
    p.lastInput = room.stamp;
  }
  broadcast(room,{type:'start',track:room.track,state:room.state});
}
function handle(peer, msg, now) {
  let room = peer.room;
  if (!room) {
    if (msg.rules !== Sim.rules) return fail(peer,'游戏版本不一致，请刷新页面后重试。');
    if (msg.type === 'create') {
      let code;
      do { code = String(crypto.randomInt(100000,1000000)); } while (rooms.has(code));
      // A room keeps its own circuit across rounds. Joining clients cannot
      // replace it, and older clients without a track use the first circuit.
      const track = Number.isInteger(msg.track) && msg.track >= 0 && msg.track < 4 ? msg.track : 0;
      room = {code,track,sim:Sim.forTrack(track),players:[],phase:'waiting'};
      rooms.set(code,room);
    } else if (msg.type === 'join') {
      const code = typeof msg.code === 'string' || Number.isInteger(msg.code) ? String(msg.code).trim() : '';
      room = rooms.get(code);
      if (!room) return fail(peer,'找不到房间，请核对六位房间号。');
      if (room.players.length >= 2) return fail(peer,'房间已满，请加入其他房间。');
    } else return fail(peer,'请先创建或加入房间。');
    peer.room = room;
    peer.index = room.players.length;
    room.players.push(peer);
    send(peer,{type:'room',code:room.code,index:peer.index,track:room.track,rules:Sim.rules});
    if (room.players.length === 2) start(room);
    return;
  }
  if (room.phase === 'race' && msg.type === 'input' && msg.input) {
    const i = msg.input;
    if (Number.isSafeInteger(msg.seq) && msg.seq > 0) {
      if (msg.seq <= peer.seq) return;
      peer.seq = msg.seq;
    }
    if (now - peer.lastInput > INPUT_TIMEOUT) {
      peer.boostPresses = 0;
      peer.tapReset = false;
    }
    // Count physical down edges ourselves, including a release and a second
    // press arriving together. Repeated held-key packets don't spend a tank.
    if (i.boost && !peer.input.boost) peer.boostPresses = Math.min(2,peer.boostPresses+1);
    if (i.reset) peer.tapReset = true;
    peer.lastInput = now;
    peer.input = {
      gas:!!i.gas, brake:!!i.brake, drift:!!i.drift,
      steer:Number.isFinite(i.steer) ? Math.max(-1,Math.min(1,i.steer)) : 0,
      boost:!!i.boost, reset:!!i.reset
    };
  } else if (room.phase === 'end' && msg.type === 'rematch') {
    room.ready[peer.index] = true;
    broadcast(room,{type:'ready',ready:room.ready});
    if (room.ready.every(Boolean)) start(room);
  }
}
const DT = 1/60;
setInterval(() => {
  const now = performance.now();
  for (const room of rooms.values()) {
    if (room.phase !== 'race') continue;
    room.elapsed += Math.min(0.25,(now - room.stamp) / 1000);
    room.stamp = now;
    if (room.elapsed < DT) continue;
    // Timeout only neutralizes the simulation. Keep the last received key
    // level for edge detection if a stalled connection resumes mid-press.
    const inputs = room.players.map((p,i) => {
      const result = now - p.lastInput > INPUT_TIMEOUT ?
        {...neutral(),reset:p.input.reset && room.state.cars[i].resetHeld} :
        {...p.input,reset:p.input.reset||p.tapReset,boostPresses:p.boostPresses};
      p.tapReset = false;
      p.boostPresses = 0;
      return result;
    });
    let update = false;
    while (room.elapsed >= DT) {
      room.sim.step(room.state,inputs,DT);
      // A catch-up tick may integrate multiple steps. Consume each edge once.
      for (const input of inputs) input.boostPresses = 0;
      room.elapsed -= DT;
      if (++room.step % 2 === 0) update = true;
    }
    const state = room.state;
    if (state.cars.every(c => c.finish != null) ||
        state.cars.some(c => c.finish != null && state.time - c.finish >= 20)) {
      room.phase = 'end';
      broadcast(room,{type:'end',state});
    } else if (update) broadcast(room,{type:'state',state,ack:room.players.map(p=>p.seq)});
  }
},8).unref();
setInterval(() => {
  const now = performance.now();
  for (const peer of peers) {
    if (now - peer.seen > 25000 || (!peer.room && now - peer.joined > 15000)) close(peer,1001);
    else frame(peer,9,'');
  }
},8000).unref();

function openBrowser() {
  if (!OPEN || process.platform !== 'win32') return;
  const p = spawn(path.join(process.env.SystemRoot || 'C:\\Windows','explorer.exe'),[LOCAL],
    {detached:true,stdio:'ignore',windowsHide:true});
  p.on('error',() => console.log('请手动打开 ' + LOCAL));
  p.unref();
}
server.once('error', err => {
  if (OPEN && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
    const busy = () => {
      console.error('端口 ' + PORT + ' 已被占用。请关闭占用端口的程序，或更换 PORT 后重试。');
      process.exitCode = 1;
    };
    http.get(LOCAL + '/info',{timeout:1500},res => {
      let body = '';
      res.on('data',chunk => { if (body.length < 2048) body += chunk; });
      res.on('end',() => {
        try {
          const info=JSON.parse(body);
          if (info.game === GAME && info.rules === Sim.rules && info.leaderboard) return openBrowser();
          if (info.game === GAME) {
            console.error('旧版比赛服务还在运行，请关闭旧启动窗口，再重新启动游戏。');
            process.exitCode = 1;
            return;
          }
        } catch {}
        busy();
      });
    }).on('timeout',function() { this.destroy(); }).on('error',busy);
  } else {
    console.error('启动失败',err.message);
    process.exitCode = 1;
  }
});
server.listen(PORT,HOST,() => {
  console.log('\n  APEX KART\n');
  if (PUBLIC) {
    console.log('  Online server listening on port ' + PORT);
    if (PUBLIC_ORIGIN) console.log('  Game URL: ' + PUBLIC_ORIGIN);
    return;
  }
  console.log('  本机游玩    ' + LOCAL);
  for (const url of invitations()) console.log('  同网联机    ' + url);
  console.log('\n  游戏期间请保留本窗口。按 Ctrl+C 或关闭窗口停止服务。\n');
  openBrowser();
});
