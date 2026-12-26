'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Sim = require('../assets/sim.js');
const Tape = require('../assets/tape.js');
const KartPortable = require('../assets/portable.js');
const code = fs.readFileSync(require.resolve('../assets/friends.js'),'utf8');

function device(storage,rules=Sim.rules) {
  const scope = {Sim:{rules},KartPortable,...storage};
  vm.runInNewContext(code,scope);
  // Copy the cross-realm data before strict prototype-sensitive assertions.
  return Object.fromEntries(Object.entries(scope.KartFriends).map(([name,fn])=>
    [name, async (...args)=>structuredClone(await fn(...args))]));
}
function fallback() {
  const files = new Map();
  return {localStorage:{
    getItem:k=>files.get(k)??null,
    setItem:(k,v)=>files.set(k,v)
  }};
}

// In-memory IndexedDB double. Request handlers run before the atomic
// commit, and a late quota error aborts every write in the transaction.
function indexed() {
  const stores = {}, reads = [];
  const db = {
    fail:false,
    createObjectStore(name) { stores[name]=new Map(); },
    transaction(names,mode) {
      const copy = Object.fromEntries(names.map(n=>[n,new Map(stores[n])]));
      function read(name,value) {
        reads.push(name);
        const req = {result:structuredClone(value)};
        queueMicrotask(()=>req.onsuccess());
        return req;
      }
      const tx = {
        abort() { tx.aborted=true; },
        objectStore(name) {
          const store = copy[name];
          return {
            get:key=>read(name,store.get(key)),
            getAll:()=>read(name,[...store.values()]),
            put:item=>store.set(item.id,structuredClone(item)),
            delete:key=>store.delete(key)
          };
        }
      };
      setImmediate(()=>{
        if (tx.aborted || db.fail && mode==='readwrite') return tx.onabort();
        if (mode==='readwrite') Object.assign(stores,copy);
        tx.oncomplete();
      });
      return tx;
    }
  };
  return {db,reads,indexedDB:{open(){
    const req = {result:db};
    queueMicrotask(()=>{
      if (!stores.scores) req.onupgradeneeded();
      req.onsuccess();
    });
    return req;
  }}};
}

const trial = (name,timeMs,track=0)=>({name,track,mode:'trial',source:'trial',timeMs});
const counts = (added,improved=0,attached=0,skipped=0)=>({added,improved,attached,skipped});
function ghost() {
  const state = Sim.create('trial'), tape = new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length && state.time<100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  return KartPortable.read(tape.lastGhost(),'Pilot')[0];
}

for (const storage of [fallback,indexed]) {
  test(storage.name+': preview is read-only, a later commit rechecks scores, ranks and profiles include ties',async ()=>{
    const database = storage(), api = device(database);
    const slow = [trial('Blaze',30000)];
    assert.deepEqual(await api.plan(slow),counts(1));
    assert.equal((await api.list(0,'trial')).total,0);
    const race = {name:'blaze',mode:'race',source:'online',track:2,timeMs:96000,lapsMs:[33000,31000,32000]};
    const batch = [trial('Blaze',27000),trial('Neon',27000),trial('天蓝',31000),race];
    assert.deepEqual(await api.commit(batch),counts(4));
    assert.deepEqual(await api.commit(slow),counts(0,0,0,1));
    const page = await device(database).list(0,'trial',1,2);
    assert.equal(page.leaderMs,27000);
    assert.equal(page.total,3);
    assert.deepEqual(Array.from(page.rows,r=>r.rank),[1,3]);
    assert.ok(page.rows.every(r=>!r.hasGhost && !('bytes' in r) && !('ghost' in r)));
    const {name,records} = await api.profile('ＢＬＡＺＥ');
    assert.equal(name,'Blaze');
    assert.deepEqual(Array.from(records,r=>[r.mode,r.name,r.rank]),[['trial','Blaze',1],['race','Blaze',1]]);
    assert.deepEqual(Array.from(records[1].lapsMs),race.lapsMs);
    await assert.rejects(api.profile('Ghost'),/missing/);
    assert.equal(KartPortable.read(await api.exportAll()).length,4);
  });

  test(storage.name+': matching replay attachment, import/export and replacement remove stale replays',async ()=>{
    const database = storage(), api = device(database);
    const entry = ghost(), plain = trial('Pilot',entry.timeMs);
    await api.commit([plain]);
    const row = (await api.list(0,'trial')).rows[0];
    await assert.rejects(api.replay(row.id),/missing/);
    assert.deepEqual(await api.plan([entry]),counts(0,0,1));
    assert.deepEqual(await api.commit([entry]),counts(0,0,1));
    if (database.reads) database.reads.length=0;
    assert.deepEqual(await api.plan([entry]),counts(0,0,0,1));
    assert.equal((await api.list(0,'trial')).rows[0].hasGhost,true);
    assert.equal((await api.profile('pilot')).records[0].id,row.id);
    if (database.reads) assert.ok(!database.reads.includes('films'));
    assert.equal(await device(database).replay(row.id),entry.ghost);
    assert.deepEqual(KartPortable.read(await api.exportAll()),[entry]);
    assert.deepEqual(await api.commit([trial('pilot',entry.timeMs-1)]),counts(0,1));
    await assert.rejects(api.replay(row.id),/missing/);
    assert.deepEqual(KartPortable.read(await api.exportAll()),[trial('Pilot',entry.timeMs-1)]);
  });

  test(storage.name+': quota failures leave the previous board intact',async ()=>{
    const database = storage(), api = device(database);
    await api.commit([trial('First',27000)]);
    if (database.db) database.db.fail=true;
    else database.localStorage.setItem=()=>{throw Error('quota')};
    await assert.rejects(api.commit([trial('First',26000),trial('Second',27500)]),/storage/);
    assert.deepEqual(KartPortable.read(await api.exportAll()),[trial('First',27000)]);
  });
}

test('unavailable IndexedDB falls back to a rules-specific snapshot and missing persistence fails clearly', async ()=>{
  const data = fallback();
  data.indexedDB = {open(){ throw Error('disabled'); }};
  await device(data).commit([trial('Solo',25000)]);
  assert.equal((await device(data).list(0,'trial')).total,1);
  assert.equal((await device(data,'future').list(0,'trial')).total,0);
  await assert.rejects(device({}).commit([trial('Solo',25000)]),/storage/);
});
