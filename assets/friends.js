// Device-only standings. Imported public scores never grant an account or
// overwrite a driver's practice records, and this store cannot post to a host.
(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sim = node ? require('./sim.js') : globalThis.Sim;
  const Portable = node ? require('./portable.js') : globalThis.KartPortable;
  const key = 'apex.friends.v1.' + Sim.rules;
  // Keep the original key for #1. Existing replay files remain addressable
  // without a schema migration or a rewrite of the film store.
  const id = r => Portable.group(r)+'/'+r.timeMs+(r.seq>1?'/'+r.seq:'');
  const watermark='!retired';
  // This exhibition belongs to the game, never to a local account. Merge it
  // before sorting/pagination without reserving a player's #01 or disk quota.
  const firstId='!0811-first-win';
  let featured;
  function firstWin() {
    const win=globalThis.KartFirstWin;
    if (!win) return;
    if (!featured) {
      try {
        const [row]=Portable.read(win.text,win.name);
        featured={...metadata(row),id:firstId,seq:0};
      } catch { return; } // Ignore an incompatible recording after a rules change.
    }
    return featured;
  }
  const fail = code => { throw Error(code); };
  const writes = action => action==='commit'||action==='remove';
  function changes({added,improved,attached,skipped,record,rows}) {
    const result={added,improved,attached,skipped};
    if(record){
      const {bytes,...row}=metadata(record);
      const rank=1+rows.filter(r=>r.track===row.track&&r.mode===row.mode&&r.timeMs<row.timeMs).length;
      Object.defineProperty(result,'record',{value:{...row,rank,hasGhost:bytes>0}});
    }
    return result;
  }
  function retire(retired,row) {
    if (!row) fail('missing');
    const group=Portable.group(row);
    retired.set(group,Math.max(row.seq??1,retired.get(group)||0));
    // Bound deletion history even if thousands of different friends visit.
    if (retired.size>Portable.rowLimit) retired.delete(retired.keys().next().value);
  }

  // Keep list and preview reads small. A length-only placeholder lets merge
  // check replay availability and the *combined* byte limit without loading
  // old recordings. Only incoming files can supply a replacement string.
  function metadata(row) {
    const {name,track,mode,source,timeMs} = row;
    const out = {id:id(row),name,track,mode,source,timeMs,seq:row.seq??1,bytes:row.ghost?.length || 0};
    if (row.awakeningWin) out.awakeningWin=true;
    if (mode === 'race') out.lapsMs = row.lapsMs;
    return out;
  }
  function combine(scores,incoming,retired,clips) {
    return Portable.merge(scores.map(({bytes,id,...score}) =>
      bytes ? {...score,ghost:clips.get(id)??{length:bytes}} : score),incoming,retired);
  }
  function apply(scores,films,previous,merged) {
    const stored = new Map(previous.map(r=>[r.id,r]));
    for (const row of merged.rows) {
      const meta = metadata(row);
      const before = stored.get(meta.id);
      const addedFilm = !before?.bytes && typeof row.ghost === 'string';
      if (!before || addedFilm) scores.put(meta);
      if (addedFilm) films.put({id:meta.id,ghost:row.ghost});
    }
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
          failure = ['limit','missing'].includes(err.message) ? err : Error('storage');
          if (tx) tx.abort();
          else reject(failure);
        }
      }
      run(()=>{
        tx = db.transaction(['scores','films'],writes(action) ? 'readwrite' : 'readonly');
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
          const current = all.result.filter(row=>row.id!==watermark);
          for (const row of current) row.seq??=1;
          const retired = new Map(all.result.find(r=>r.id===watermark)?.entries);
          if (action === 'remove') {
            const row=current.find(r=>r.id===arg);
            retire(retired,row);
            scores.put({id:watermark,entries:[...retired]});
            scores.delete(row.id);
            films.delete(row.id);
            result=true;
          } else if (action === 'plan' || action === 'commit') {
            // Only recordings that can actually be identical must be read.
            // Compare them inside this transaction so a competing tab cannot
            // insert the same replay between checking and writing.
            const candidates=new Set(arg.filter(r=>r.ghost).map(r=>Portable.resultKey(r)+'/'+r.ghost.length));
            const matches=candidates.size?current.filter(r=>r.bytes&&candidates.has(Portable.resultKey(r)+'/'+r.bytes)):[];
            const clips=new Map();
            const finish=()=>{
              const merged=combine(current,arg,retired,clips);
              if (action==='commit') apply(scores,films,current,merged);
              result=changes(merged);
            };
            if (!matches.length) finish();
            for(const row of matches) {
              const req=films.get(row.id);
              req.onsuccess=()=>run(()=>{
                const text=req.result?.ghost;
                if (text?.length!==row.bytes) fail('storage');
                clips.set(row.id,text);
                if (clips.size===matches.length) finish();
              });
            }
          } else if (action === 'export') {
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
    let rows,retired;
    try {
      const raw = globalThis.localStorage.getItem(key);
      const snapshot = raw == null ? [] : JSON.parse(raw);
      rows = Array.isArray(snapshot)?snapshot:snapshot.rows;
      if (!Array.isArray(rows)) fail('storage');
      retired=new Map(snapshot.retired);
      for(const row of rows) row.seq??=1;
      if (action === 'replay') return rows.find(r=>id(r)===arg)?.ghost;
      if (action === 'export') return rows;
      if (action === 'scores') return rows.map(metadata);
    } catch { fail('storage'); }
    function save(next) {
      const snapshot=retired.size?{rows:next,retired:[...retired]}:next;
      try { globalThis.localStorage.setItem(key,JSON.stringify(snapshot)); }
      catch { fail('storage'); }
    }
    if(action==='remove'){
      const row=rows.find(r=>id(r)===arg);
      retire(retired,row);
      save(rows.filter(r=>r!==row));
      return true;
    }
    const merged = Portable.merge(rows,arg,retired);
    if (action==='commit' && (merged.added || merged.improved || merged.attached)) save(merged.rows);
    return changes(merged);
  }
  async function access(action,arg) {
    const db = await open();
    if (db) return transact(db,action,arg);
    if (writes(action) && globalThis.navigator?.locks) {
      return globalThis.navigator.locks.request(key,()=>fallback(action,arg));
    }
    return fallback(action,arg);
  }
  function ranks(scores,track,mode) {
    let previous,rank;
    return scores.filter(r=>r.track===track && r.mode===mode)
      .sort((a,b)=>a.timeMs-b.timeMs || a.seq-b.seq || a.id.localeCompare(b.id))
      .map(({bytes,...row},i)=>{
        if (row.timeMs !== previous) rank = i+1;
        previous = row.timeMs;
        return {...row,rank,hasGhost:bytes>0};
      });
  }
  const matches=(row,win)=>row.bytes===win.bytes && Portable.resultKey(row)===Portable.resultKey(win);
  async function isCopy(row,win) {
    return matches(row,win) && await access('replay',row.id)===globalThis.KartFirstWin.text;
  }
  async function scoresWithWin() {
    const scores=await access('scores'), win=firstWin();
    if (!win) return scores;
    // The original, or an earlier export, might already be on the device.
    // A tie and even identical splits do not prove it is the same recording.
    for (let i=scores.length-1;i>=0;i--) {
      if (matches(scores[i],win) && await isCopy(scores[i],win)) scores.splice(i,1);
    }
    return [...scores,win];
  }
  async function merge(action,incoming) {
    const win=firstWin();
    if (!win) return access(action,incoming);
    const rows=incoming.filter(row=>row.ghost!==globalThis.KartFirstWin.text ||
      Portable.resultKey(row)!==Portable.resultKey(win));
    const result=rows.length?await access(action,rows):{added:0,improved:0,attached:0,skipped:0};
    result.skipped+=incoming.length-rows.length;
    if (incoming.length===1 && incoming[0].track===win.track && incoming[0].mode===win.mode) {
      const board=ranks(await scoresWithWin(),win.track,win.mode);
      const record=board.find(r=>r.id===(result.record?.id??firstId));
      return Object.defineProperty({...result},'record',{value:record??result.record});
    }
    return result;
  }
  const plan=incoming=>merge('plan',incoming);
  const commit=incoming=>merge('commit',incoming);
  async function list(track,mode,offset=0,limit=50) {
    const scores=track===0 && mode==='race'?await scoresWithWin():await access('scores');
    const rows = ranks(scores,track,mode);
    return {rows:rows.slice(offset,offset+limit),total:rows.length,leaderMs:rows[0]?.timeMs??null};
  }
  async function profile(name) {
    const scores = await scoresWithWin();
    const who = Portable.fold(name);
    const records=[];
    for(let track=0;track<4;track++) for(const mode of ['race','trial']){
      records.push(...ranks(scores,track,mode).filter(r=>Portable.fold(r.name)===who));
    }
    if (!records.length) fail('missing');
    return {name:records[0].name,records};
  }
  async function replay(id) {
    if (id===firstId && firstWin()) return globalThis.KartFirstWin.text;
    const text = await access('replay',id);
    if (!text) fail('missing');
    return text;
  }
  async function exportAll() {
    return Portable.encode(await access('export'));
  }
  async function remove(id) {
    if (id===firstId) fail('missing');
    const win=firstWin();
    if (win && typeof id==='string' && id.startsWith(Portable.group(win)+'/')) {
      const row=(await access('scores')).find(r=>r.id===id);
      if (row && await isCopy(row,win)) fail('missing');
    }
    return access('remove',id);
  }
  const api = {plan,commit,list,profile,replay,exportAll,remove};
  if (node) module.exports = api;
  else globalThis.KartFriends = api;
})();
