'use strict';
// One persistent store per room host. The index contains no replay frames or
// reusable login tokens. Client times are self-reported, not verified races.
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {pipeline} = require('node:stream/promises');
const {createHash, randomBytes, randomUUID} = require('node:crypto');
const Sim = require('./sim.js');
const Tape = require('./tape.js');
const {rowLimit,replayLimit,read:readPortable,wonFilm} = require('./portable.js');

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
const group = ({track,mode}) => track + ':' + mode;
// v3 stored a single lap under "race". Keep the old files for rollback, but
// exclude them everywhere, including direct replay links and late attachments.
// A solo time trial is unaffected by the change to two-kart slipstreams.
function active(row) {
  if (row.mode === 'trial')
    return row.rules === Sim.rules || (Sim.rules === 'awakening-v4' && row.rules === 'awakening-v3');
  return row.mode === 'race' && row.rules === Sim.rules &&
    Array.isArray(row.lapsMs) && row.lapsMs.length === Sim.laps;
}

const millis = seconds => Math.round(seconds * 1000);
const sameLaps = (a,b) => a.length === b.length && a.every((time,i) => time === b[i]);

function replayText(sim, record, ghost) {
  const race = record.mode === 'race';
  let film;
  try { film = race ? Tape.readRaceFilm(sim,ghost) : Tape.readBoardGhost(sim,ghost); }
  catch { reject(400,'ghost'); }
  const limit = race ? Tape.raceFileLimit : Tape.ghostFileLimit;
  if (typeof film?.text !== 'string' || Buffer.byteLength(film.text) > limit) reject(400,'ghost');
  if (race) {
    // Playback may continue well after the uploader crossed the line.
    const driver = film.state.cars[film.player];
    if (!wonFilm(film)) delete record.awakeningWin;
    if (!Number.isFinite(driver?.finish) || millis(driver.finish) !== record.timeMs ||
        !sameLaps(record.lapsMs,driver.lapTimes.map(millis))) reject(400,'ghost');
  } else if (film.mode !== 'trial' || millis(film.duration) !== record.timeMs) reject(400,'ghost');
  return film.text;
}

function entryData(body) {
  const {rules,track,mode,source,timeMs,lapsMs,ghost} = body;
  if (rules !== Sim.rules) reject(409,'rules');
  if (!trackOK(track) || !modeOK(mode) ||
      !(mode === 'trial' ? source === 'trial' : source === 'solo' || source === 'online')) reject(400);
  const sim = Sim.forTrack(track);
  // Match the duration envelope checked by the ghost reader, even if the
  // driver submits the time alone (100 m/s upper bound, at most 24 hours).
  const minimum = millis(sim.length / 100);
  const validTime = ms => Number.isInteger(ms) && ms >= minimum && ms <= 86400000;
  if (!validTime(timeMs)) reject(400);
  const record = {rules,track,mode,source,timeMs};
  if (source==='solo' && body.awakeningWin===true) record.awakeningWin=true;
  if (mode === 'race') {
    // Round each lap and the finish independently. Three rounded laps
    // can differ from the rounded finish by a single millisecond.
    if (!Array.isArray(lapsMs) || lapsMs.length !== sim.laps || !lapsMs.every(validTime) ||
        Math.abs(lapsMs.reduce((sum,t)=>sum+t,0)-timeMs) > 1) reject(400);
    record.lapsMs = lapsMs;
  }
  const text=ghost == null ? null : replayText(sim,record,ghost);
  return {...record,text};
}

// Keep the public shape explicit. Equal milliseconds share a place.
function ranked(laps,track,mode) {
  let previous, rank;
  return laps.filter(row => active(row) && row.track === track && row.mode === mode)
    .sort((a,b) => a.timeMs - b.timeMs)
    .map(({id,name,seq,timeMs,source,bytes,lapsMs,awakeningWin},i) => {
      if (timeMs !== previous) rank = i + 1;
      previous = timeMs;
      const result = {id,name,seq,timeMs,source,hasGhost:bytes > 0,rank,track,mode};
      if (awakeningWin) result.awakeningWin=true;
      if (mode === 'race') result.lapsMs = lapsMs;
      return result;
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

function createStore(directory, root, firstWin) {
  const dir = path.resolve(directory || path.join(os.homedir(),'.apex-kart'));
  const file = path.join(dir,'board-v1.json');
  const replay = id => path.join(dir,'lap-' + id + '.json');
  // This virtual entry participates in ranking but owns no account, serial,
  // disk space or archive slot. Only the host can supply the original film.
  const [film] = firstWin ? readPortable(firstWin.text,firstWin.name) : [];
  const first = film && {...film,id:'!0811-first-win',seq:0,rules:Sim.rules,
    bytes:Buffer.byteLength(film.ghost),filmHash:digest(film.ghost)};
  const matchesScore = r => first && r.name === first.name && r.track === first.track &&
    r.mode === first.mode && r.source === first.source && r.timeMs === first.timeMs &&
    sameLaps(r.lapsMs,first.lapsMs);
  const isCopy = r => first && r.filmHash === first.filmHash && active(r) && matchesScore(r);
  function standings(laps,track,mode) {
    if (first && track === first.track && mode === first.mode)
      laps = [first,...laps.filter(r=>!isCopy(r))];
    return ranked(laps,track,mode);
  }
  // Exports hold references to immutable replay files, not their contents.
  // A new PB can replace an entry while a slow download is still in flight.
  const pinned = new Map();
  let downloads = 0;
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
      // Earlier boards have one personal best per group and no serials.
      // Migrate in memory. The next write (even a deletion) persists the
      // high-water marks independently of which results remain on the board.
      const owners = new Map(data.players.map(p => [p.name,p]));
      for (const row of data.laps) {
        if (!active(row)) continue;
        const owner = owners.get(row.name);
        if (!owner) reject(503,'unavailable');
        const seqs = owner.seqs ??= {}, scope = group(row);
        row.seq ??= (seqs[scope] ?? 0) + 1;
        seqs[scope] = Math.max(seqs[scope] ?? 0,row.seq);
        // Older boards stored canonical films without a digest. Do not infer
        // identity from a tied time or a missing file.
        if (!row.filmHash && matchesScore(row) && row.bytes === first.bytes) {
          const text = await fs.readFile(replay(row.id),'utf8').catch(err=>{
            if (err.code !== 'ENOENT') throw err;
          });
          if (text === first.ghost) row.filmHash = first.filmHash;
        }
      }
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
  async function retire(row) {
    if (!row?.bytes) return;
    const pin = pinned.get(row.id);
    if (pin) pin.retired = true;
    else await fs.unlink(replay(row.id)).catch(()=>{});
  }
  async function remove(key,{id}) {
    return update(async data => {
      const player = data.players.find(p => p.key === key);
      if (!player) reject(401,'auth');
      if (typeof id !== 'string' || !id) reject(400);
      if (id === first?.id) reject(403,'auth');
      const row = data.laps.find(r => active(r) && r.id === id);
      if (!row) reject(404,'missing');
      if (row.name !== player.name || isCopy(row)) reject(403,'auth');
      await commit({...data,laps:data.laps.filter(r => r !== row)});
      await retire(row);
      return {ok:true};
    });
  }
  async function publish(key,body) {
    return update(async data => {
      const player = data.players.find(p => p.key === key);
      if (!player) reject(401,'auth');
      const {name} = player;
      const {keepAll=false} = body;
      if (typeof keepAll !== 'boolean') reject(400);
      const {text,...lap} = entryData(body);
      const {track,mode,timeMs} = lap;
      const result = (status,row) => ({status,record:standings(cache.laps,track,mode).find(r => r.id === row.id)});
      if (matchesScore({...lap,name}) && text === first.ghost) return result('skipped',first);
      const own = data.laps.filter(r => active(r) && r.name === name && r.track === track && r.mode === mode && !isCopy(r));
      const previous = own.reduce((best,r) => !best || r.timeMs < best.timeMs ? r : best,null);
      const matching = own.filter(r => r.timeMs === timeMs && r.source === lap.source &&
        (mode === 'trial' || sameLaps(r.lapsMs,lap.lapsMs)));
      const attach = text && matching.find(r => !r.bytes);
      const bytes = text ? Buffer.byteLength(text) : 0;
      const filmHash = text && digest(text);
      if (keepAll) {
        // Compare the validated replay, ignoring arbitrary metadata in the
        // uploaded JSON. Same time with a different trajectory is a new race.
        for (const row of matching) {
          if (!text || (row.bytes === bytes && (row.filmHash
            ? row.filmHash === filmHash : await fs.readFile(replay(row.id),'utf8') === text))) {
            // A player can choose to keep a best originally posted on an
            // older client. Protect it from later legacy best-only writes.
            if (!row.keepAll) await commit({...data,laps:data.laps.map(r=>r===row?{...r,keepAll:true}:r)});
            return result('skipped',row);
          }
        }
      } else if (previous && (previous.timeMs < timeMs || (previous.timeMs === timeMs && !attach))) {
        return result('slower',previous);
      }
      // Old clients still replace their best. Never silently remove an entry
      // that the owner explicitly chose to keep through a newer client.
      const replaced = attach || (!keepAll && !previous?.keepAll ? previous : null);
      const scope = group(lap);
      const seq = attach ? attach.seq : (player.seqs?.[scope] ?? 0) + 1;
      if (!Number.isSafeInteger(seq) || seq < 1) reject(429,'limit');
      const row = {...lap,name,seq,id:attach ? attach.id : randomUUID(),bytes,
        keepAll:keepAll || !!attach?.keepAll,filmHash};
      const laps = attach ? data.laps.map(r => r === attach ? row : r)
        : [...data.laps.filter(r => r !== replaced),row];
      if (!replaced && laps.filter(active).length > rowLimit) reject(429,'limit');
      if (text && laps.reduce((total,r) => total + r.bytes,0) > replayLimit) reject(429,'limit');
      const players = attach ? data.players : data.players.map(p => p === player
        ? {...p,seqs:{...p.seqs,[scope]:seq}} : p);
      // Publish a new replay before making its index entry visible. A faster
      // time gets a fresh id so old links never play the wrong lap.
      if (text) await replaceFile(replay(row.id),text);
      try { await commit({...data,players,laps}); }
      catch (err) {
        if (text) await fs.unlink(replay(row.id)).catch(()=>{});
        throw err;
      }
      await retire(replaced);
      return result(attach ? 'attached' : keepAll ? 'posted' : 'improved',row);
    });
  }
  async function archive(res) {
    await load();
    if (downloads >= 4) reject(429,'limit');
    const rows = cache.laps.filter(r=>active(r) && !isCopy(r));
    downloads++;
    for (const row of rows) if (row.bytes) {
      const pin = pinned.get(row.id) || {count:0,retired:false};
      pin.count++;
      pinned.set(row.id,pin);
    }
    // Never serialize the index or accounts. Replays were validated and
    // canonicalized on upload. Stream one at a time with HTTP backpressure.
    async function* chunks() {
      yield '{"format":"apex-kart-board","version":1,"rules":'+JSON.stringify(Sim.rules)+',"records":[';
      for (const [i,row] of rows.entries()) {
        const {name,seq,track,mode,source,timeMs} = row;
        const record = {name,seq,track,mode,source,timeMs};
        if (row.awakeningWin) record.awakeningWin=true;
        if (mode === 'race') record.lapsMs = row.lapsMs;
        if (row.bytes) {
          record.ghost = await fs.readFile(replay(row.id),'utf8');
          if (Buffer.byteLength(record.ghost) !== row.bytes) reject(503,'unavailable');
        }
        yield (i ? ',' : '')+JSON.stringify(record);
      }
      yield ']}';
    }
    try {
      res.setHeader('Content-Disposition','attachment; filename="apex-kart-board.json"');
      res.setHeader('X-Record-Count',rows.length);
      await pipeline(chunks(),res,{signal:AbortSignal.timeout(300000)});
    } finally {
      downloads--;
      for (const row of rows) if (row.bytes) {
        const pin = pinned.get(row.id);
        if (--pin.count) continue;
        pinned.delete(row.id);
        if (pin.retired) await fs.unlink(replay(row.id)).catch(()=>{});
      }
    }
  }
  async function read(route, params) {
    const {players,laps} = await load();
    if (route === '/api/board') {
      const id = params.get('track'), mode = params.get('mode');
      const limit = Number(params.get('limit') ?? 50), offset = Number(params.get('offset') ?? 0);
      if (!/^[0-3]$/.test(id) || !modeOK(mode) || !Number.isInteger(limit) || limit < 1 ||
          limit > 100 || !Number.isSafeInteger(offset) || offset < 0) reject(400);
      const rows = standings(laps,Number(id),mode);
      return {rows:rows.slice(offset,offset+limit),total:rows.length,leaderMs:rows[0]?.timeMs??null};
    }
    if (route === '/api/player') {
      const wanted = fold(nickname(params.get('name')));
      const player = players.find(p => fold(p.name) === wanted) ||
        (first && fold(first.name) === wanted && first);
      if (!player) reject(404,'missing');
      const name = player.name;
      // Rank each track and mode once, even for a player with many results.
      const records = [];
      for (const track of [0,1,2,3]) for (const mode of ['race','trial'])
        for (const row of standings(laps,track,mode)) if (row.name === name) records.push(row);
      return {name,records};
    }
    const id = params.get('id');
    if (first && id === first.id) return {ghost:first.ghost};
    const row = laps.find(r => active(r) && r.id === id && r.bytes > 0);
    if (!row) reject(404,'missing');
    try { return {ghost:await fs.readFile(replay(row.id),'utf8')}; }
    catch (err) {
      if (err.code === 'ENOENT') reject(404,'missing');
      throw err;
    }
  }
  return {register,publish,remove,read,archive,id:async () => (await load()).boardId};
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

module.exports = function createBoard({directory, root, allowedOrigin, firstWin}) {
  const store = createStore(directory,root,firstWin);
  const clients = new Map();
  function quota(ip, type) {
    const now = Date.now();
    let count = clients.get(ip);
    if (!count || count.until <= now) {
      if (clients.size >= 4096) {
        for (const [key,value] of clients) if (value.until <= now) clients.delete(key);
        if (clients.size >= 4096) reject(429,'limit');
      }
      count = {until:now+60000,register:12,publish:60,read:360,archive:6};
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
      } else if (post && (route === '/api/lap' || route === '/api/remove')) {
        quota(ip,'publish');
        const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || '');
        if (!bearer) reject(401,'auth');
        const key = digest(bearer[1]);
        if (route === '/api/remove') result = await store.remove(key,await parseBody(req,1024));
        else result = await store.publish(key,await parseBody(req,Math.max(Tape.raceFileLimit,Tape.ghostFileLimit)+4096));
      } else if (req.method === 'GET' && route === '/api/board-export') {
        quota(ip,'archive');
        await store.archive(res);
        return;
      } else if (req.method === 'GET' && ['/api/board','/api/player','/api/replay'].includes(route)) {
        quota(ip,'read');
        result = await store.read(route,new URL(req.url,'http://localhost').searchParams);
      } else reject(404,'missing');
      res.end(JSON.stringify(result));
    } catch (err) {
      req.resume();
      // A missing file or disconnected client must never result in a
      // partially valid archive or a second response on the same stream.
      if (res.headersSent || res.destroyed) return res.destroy();
      const known = err instanceof RequestError;
      res.writeHead(known ? err.status : 503);
      res.end(JSON.stringify({error:known ? err.message : 'unavailable'}));
    }
  }
  leaderboard.id = store.id;
  return leaderboard;
};
