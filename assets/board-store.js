'use strict';
// One persistent store per room host. The index contains no replay frames or
// reusable login tokens. Client times are self-reported, not verified races.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash, randomBytes, randomUUID} = require('node:crypto');
const Sim = require('./sim.js');
const Tape = require('./tape.js');

class RequestError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
function reject(status, code = 'invalid') { throw new RequestError(status, code); }
const digest = token => createHash('sha256').update(token).digest('hex');
const fold = name => name.toUpperCase().toLowerCase();
function nickname(raw) {
  const name = typeof raw === 'string' ? raw.normalize('NFKC').trim() : '';
  if (!/^[\p{L}\p{Nd}_-]{2,16}$/u.test(name)) reject(400,'name');
  return name;
}
const trackOK = track => Number.isInteger(track) && track >= 0 && track < 4;
const modeOK = mode => mode === 'race' || mode === 'trial';
const active = row => row.rules === Sim.rules;

function lapData(body) {
  const {rules,track,mode,source,timeMs,ghost} = body;
  if (rules !== Sim.rules) reject(409,'rules');
  if (!trackOK(track) || !modeOK(mode) ||
      !(mode === 'trial' ? source === 'trial' : source === 'solo' || source === 'online')) reject(400);
  const sim = Sim.forTrack(track);
  // Match the duration envelope checked by the ghost reader, even if the
  // driver submits the time alone (100 m/s upper bound, at most 24 hours).
  if (!Number.isInteger(timeMs) || timeMs < Math.round(sim.length / 100 * 1000) || timeMs > 86400000)
    reject(400);
  let text = null;
  if (ghost != null) {
    let lap;
    try { lap = Tape.readBoardGhost(sim,ghost); } catch { reject(400,'ghost'); }
    if (!lap || lap.mode !== mode || Math.round(lap.duration * 1000) !== timeMs ||
        typeof lap.text !== 'string' || lap.text.length > Tape.ghostFileLimit) reject(400,'ghost');
    text = lap.text;
  }
  return {rules,track,mode,source,timeMs,text};
}

// Keep the public shape explicit. Equal milliseconds share a place.
function ranked(laps,track,mode) {
  let previous, rank;
  return laps.filter(row => active(row) && row.track === track && row.mode === mode)
    .sort((a,b) => a.timeMs - b.timeMs)
    .map(({id,name,timeMs,source,bytes},i) => {
      if (timeMs !== previous) rank = i + 1;
      previous = timeMs;
      return {id,name,timeMs,source,hasGhost:bytes > 0,rank,track,mode};
    });
}

async function replaceFile(file, data) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temp,data,{flag:'wx',mode:0o600,flush:true});
    await fs.rename(temp,file);
  } catch (err) {
    await fs.unlink(temp).catch(()=>{});
    throw err;
  }
}

function createStore(directory, root) {
  const dir = path.resolve(directory || path.join(os.homedir(),'.apex-kart'));
  const file = path.join(dir,'board-v1.json');
  const replay = id => path.join(dir,'lap-' + id + '.json');
  let cache, opening;
  function load() {
    return cache || (opening ??= initialise().finally(()=>{opening=null;}));
  }
  async function initialise() {
    // Refuse a misconfigured storage path inside a checkout or static site.
    const check = p => {
      const rel = path.relative(root,p);
      if (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..'+path.sep)) reject(503,'unavailable');
    };
    check(dir);
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    check(await fs.realpath(dir));
    try {
      const data = JSON.parse(await fs.readFile(file,'utf8'));
      if (typeof data.boardId !== 'string' || !Array.isArray(data.players) || !Array.isArray(data.laps))
        reject(503,'unavailable');
      cache = data;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      await commit({boardId:randomUUID(),players:[],laps:[]});
    }
    return cache;
  }
  async function commit(next) {
    await replaceFile(file,JSON.stringify(next));
    cache = next;
  }
  // Serialise updates through the same queue even when two requests arrive
  // in one tick. Read-only requests see only committed snapshots.
  let pending = Promise.resolve();
  function update(action) {
    const task = pending.then(load).then(action);
    pending = task.catch(()=>{});
    return task;
  }
  async function register(name) {
    return update(async data => {
      if (data.players.some(p => fold(p.name) === fold(name))) reject(409,'taken');
      if (data.players.length >= 2048) reject(429,'limit');
      const token = randomBytes(32).toString('base64url');
      await commit({...data,players:[...data.players,{name,key:digest(token)}]});
      return {name,token};
    });
  }
  async function publish(key,body) {
    return update(async data => {
      const player = data.players.find(p => p.key === key);
      if (!player) reject(401,'auth');
      const {name} = player;
      const {text,...lap} = lapData(body);
      const {track,mode,timeMs} = lap;
      const previous = data.laps.find(r => active(r) && r.name === name && r.track === track && r.mode === mode);
      const personal = laps => ranked(laps,track,mode).find(r => r.name === name);
      const attach = previous && previous.timeMs === timeMs && !previous.bytes && !!text;
      if (previous && previous.timeMs <= timeMs && !attach)
        return {status:'slower',record:personal(data.laps)};
      const row = {...lap,name,id:attach ? previous.id : randomUUID(),bytes:text ? Buffer.byteLength(text) : 0};
      const laps = data.laps.filter(r => r !== previous);
      laps.push(row);
      if (text && laps.reduce((total,r) => total + r.bytes,0) > 256*1024*1024) reject(429,'limit');
      // Publish a new replay before making its index entry visible. A faster
      // time gets a fresh id so old links never play the wrong lap.
      if (text) await replaceFile(replay(row.id),text);
      try { await commit({...data,laps}); }
      catch (err) {
        if (text) await fs.unlink(replay(row.id)).catch(()=>{});
        throw err;
      }
      if (previous?.bytes) await fs.unlink(replay(previous.id)).catch(()=>{});
      return {status:attach?'attached':'improved',record:personal(laps)};
    });
  }
  async function read(route, params) {
    const {players,laps} = await load();
    if (route === '/api/board') {
      const id = params.get('track'), mode = params.get('mode');
      const limit = Number(params.get('limit') ?? 50), offset = Number(params.get('offset') ?? 0);
      if (!/^[0-3]$/.test(id) || !modeOK(mode) || !Number.isInteger(limit) || limit < 1 ||
          limit > 100 || !Number.isSafeInteger(offset) || offset < 0) reject(400);
      const rows = ranked(laps,Number(id),mode);
      return {rows:rows.slice(offset,offset+limit),total:rows.length,leaderMs:rows[0]?.timeMs??null};
    }
    if (route === '/api/player') {
      const wanted = fold(nickname(params.get('name')));
      const player = players.find(p => fold(p.name) === wanted);
      if (!player) reject(404,'missing');
      const name = player.name;
      const records = laps.filter(r => active(r) && r.name === name)
        .map(r => ranked(laps,r.track,r.mode).find(row => row.id === r.id))
        .sort((a,b) => a.track-b.track || a.mode.localeCompare(b.mode));
      return {name,records};
    }
    const id = params.get('id');
    const row = laps.find(r => active(r) && r.id === id && r.bytes > 0);
    if (!row) reject(404,'missing');
    try { return {ghost:await fs.readFile(replay(row.id),'utf8')}; }
    catch (err) {
      if (err.code === 'ENOENT') reject(404,'missing');
      throw err;
    }
  }
  return {register,publish,read,id:async () => (await load()).boardId};
}

async function parseBody(req, max) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) reject(415);
  if (Number(req.headers['content-length']) > max) reject(413,'limit');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > max) reject(413,'limit');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { reject(400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) reject(400);
  return body;
}

module.exports = function createBoard({directory, root, allowedOrigin}) {
  const store = createStore(directory,root);
  const clients = new Map();
  function quota(ip, type) {
    const now = Date.now();
    let count = clients.get(ip);
    if (!count || count.until <= now) {
      if (clients.size >= 4096) {
        for (const [key,value] of clients) if (value.until <= now) clients.delete(key);
        if (clients.size >= 4096) reject(429,'limit');
      }
      count = {until:now+60000,register:12,publish:60,read:360};
      clients.set(ip,count);
    }
    if (--count[type] < 0) reject(429,'limit');
  }
  async function leaderboard(req,res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    try {
      const route = req.url.split('?')[0], post = req.method === 'POST';
      if ((post && !req.headers.origin) || (req.headers.origin && !allowedOrigin(req.headers)) ||
          (req.headers['sec-fetch-site'] && !['none','same-origin'].includes(req.headers['sec-fetch-site'])))
        reject(403,'auth');
      const ip = req.socket.remoteAddress;
      let result;
      if (post && route === '/api/register') {
        quota(ip,'register');
        const body = await parseBody(req,1024);
        result = await store.register(nickname(body.name));
      } else if (post && route === '/api/lap') {
        quota(ip,'publish');
        const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || '');
        if (!bearer) reject(401,'auth');
        result = await store.publish(digest(bearer[1]),await parseBody(req,Tape.ghostFileLimit+4096));
      } else if (req.method === 'GET' && ['/api/board','/api/player','/api/replay'].includes(route)) {
        quota(ip,'read');
        result = await store.read(route,new URL(req.url,'http://localhost').searchParams);
      } else reject(404,'missing');
      res.end(JSON.stringify(result));
    } catch (err) {
      req.resume();
      const known = err instanceof RequestError;
      res.writeHead(known ? err.status : 503);
      res.end(JSON.stringify({error:known ? err.message : 'unavailable'}));
    }
  }
  leaderboard.id = store.id;
  return leaderboard;
};
