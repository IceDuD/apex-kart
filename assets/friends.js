// Device-only standings. Imported public scores never grant an account or
// overwrite a driver's practice records, and this store cannot post to a host.
(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sim = node ? require('./sim.js') : globalThis.Sim;
  const Portable = node ? require('./portable.js') : globalThis.KartPortable;
  const key = 'apex.friends.v1.' + Sim.rules;
  const id = r => [Portable.fold(r.name),r.track,r.mode,r.timeMs].join('/');
  const fail = code => { throw Error(code); };
  const changes = ({added,improved,attached,skipped}) => ({added,improved,attached,skipped});

  // Keep list and preview reads small. A length-only placeholder lets merge
  // check replay availability and the *combined* byte limit without loading
  // old recordings. Only incoming files can supply a replacement string.
  function metadata(row) {
    const {name,track,mode,source,timeMs} = row;
    const out = {id:id(row),name,track,mode,source,timeMs,bytes:row.ghost?.length || 0};
    if (mode === 'race') out.lapsMs = row.lapsMs;
    return out;
  }
  function combine(scores,incoming) {
    return Portable.merge(scores.map(({bytes,id,...score}) =>
      bytes ? {...score,ghost:{length:bytes}} : score),incoming);
  }
  function apply(scores,films,previous,incoming) {
    const merged = combine(previous,incoming);
    const stale = new Map(previous.map(r=>[r.id,r]));
    for (const row of merged.rows) {
      const meta = metadata(row);
      const unchanged = stale.delete(meta.id);
      // An exact tie can add a missing film, but never replace one.
      const addedFilm = typeof row.ghost === 'string';
      if (!unchanged || addedFilm) scores.put(meta);
      if (addedFilm) films.put({id:meta.id,ghost:row.ghost});
    }
    for (const prev of stale.values()) {
      scores.delete(prev.id);
      if (prev.bytes) films.delete(prev.id);
    }
    return changes(merged);
  }

  let connection;
  function open() {
    if (connection) return connection;
    connection = new Promise(resolve => {
      // Keep using an existing fallback copy after a browser update.
      try { if (globalThis.localStorage?.getItem(key) != null) return resolve(null); } catch {}
      let request;
      try { request = globalThis.indexedDB.open(key,1); }
      catch { return resolve(null); }
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('scores',{keyPath:'id'});
        db.createObjectStore('films',{keyPath:'id'});
      };
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = db.onclose = () => { db.close(); connection = null; };
        resolve(db);
      };
    });
    return connection;
  }

  // Load and compare again in the same read/write transaction so a newer
  // import from a second tab always wins. Resolve only after durable commit.
  function transact(db,action,arg) {
    return new Promise((resolve,reject)=>{
      let tx, result, failure;
      function run(fn) {
        try { fn(); }
        catch (err) {
          failure = err.message === 'limit' ? err : Error('storage');
          if (tx) tx.abort();
          else reject(failure);
        }
      }
      run(()=>{
        tx = db.transaction(['scores','films'],action === 'commit' ? 'readwrite' : 'readonly');
        tx.onabort = () => reject(failure || Error('storage'));
        tx.oncomplete = () => resolve(result);
        const scores = tx.objectStore('scores'), films = tx.objectStore('films');
        if (action === 'replay') {
          const file = films.get(arg);
          file.onsuccess = () => { result = file.result?.ghost; };
          return;
        }
        const all = scores.getAll();
        all.onsuccess = () => run(()=>{
          const current = all.result;
          if (action === 'commit') result = apply(scores,films,current,arg);
          else if (action === 'export') {
            const files = films.getAll();
            files.onsuccess = () => run(()=>{
              const byId = new Map(files.result.map(f=>[f.id,f.ghost]));
              result = current.map(({id,bytes,...score})=>{
                if (!bytes) return score;
                const ghost = byId.get(id);
                if (ghost?.length !== bytes) fail('storage');
                return {...score,ghost};
              });
            });
          } else result = current;
        });
      });
    });
  }

  // Some file:// browsers expose localStorage only. A single setItem avoids
  // partial writes if the quota is smaller than the imported board.
  function fallback(action,arg) {
    let rows;
    try {
      const raw = globalThis.localStorage.getItem(key);
      rows = raw == null ? [] : JSON.parse(raw);
      if (!Array.isArray(rows)) fail('storage');
      if (action === 'replay') return rows.find(r=>id(r)===arg)?.ghost;
      if (action === 'export') return rows;
      if (action !== 'commit') return rows.map(metadata);
    } catch { fail('storage'); }
    const merged = Portable.merge(rows,arg);
    if (merged.added || merged.improved || merged.attached) {
      try { globalThis.localStorage.setItem(key,JSON.stringify(merged.rows)); }
      catch { fail('storage'); }
    }
    return changes(merged);
  }
  async function access(action,arg) {
    const db = await open();
    if (db) return transact(db,action,arg);
    if (action === 'commit' && globalThis.navigator?.locks) {
      return globalThis.navigator.locks.request(key,()=>fallback(action,arg));
    }
    return fallback(action,arg);
  }
  function ranks(scores,track,mode) {
    let previous,rank;
    return scores.filter(r=>r.track===track && r.mode===mode)
      .sort((a,b)=>a.timeMs-b.timeMs)
      .map(({bytes,...row},i)=>{
        if (row.timeMs !== previous) rank = i+1;
        previous = row.timeMs;
        return {...row,rank,hasGhost:bytes>0};
      });
  }
  async function plan(incoming) {
    return changes(combine(await access('scores'),incoming));
  }
  async function commit(incoming) {
    return access('commit',incoming);
  }
  async function list(track,mode,offset=0,limit=50) {
    const rows = ranks(await access('scores'),track,mode);
    return {rows:rows.slice(offset,offset+limit),total:rows.length,leaderMs:rows[0]?.timeMs??null};
  }
  async function profile(name) {
    const scores = await access('scores');
    const who = Portable.fold(name);
    const records = scores.filter(r=>Portable.fold(r.name)===who)
      .map(r=>ranks(scores,r.track,r.mode).find(item=>item.id===r.id))
      .sort((a,b)=>a.track-b.track || a.mode.localeCompare(b.mode));
    if (!records.length) fail('missing');
    return {name:records[0].name,records};
  }
  async function replay(id) {
    const text = await access('replay',id);
    if (!text) fail('missing');
    return text;
  }
  async function exportAll() {
    return Portable.encode(await access('export'));
  }
  const api = {plan,commit,list,profile,replay,exportAll};
  if (node) module.exports = api;
  else globalThis.KartFriends = api;
})();
