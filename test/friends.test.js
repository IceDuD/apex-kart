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
    [name, async (...args)=>{
      const value=await fn(...args), copy=structuredClone(value);
      if(value?.record){
        assert.equal(Object.hasOwn(copy,'record'),false);
        Object.defineProperty(copy,'record',{value:structuredClone(value.record)});
      }
      return copy
    }]));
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
  return {db,reads,stores,indexedDB:{open(){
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
  test(storage.name+': the bundled first win is a single, ranked, read-only replay, independent of names and ties',async()=>{
    const context={};
    vm.runInNewContext(fs.readFileSync(require.resolve('../assets/first-win.js'),'utf8'),context);
    const win=context.KartFirstWin;
    const [original]=KartPortable.read(win.text,win.name);
    const database=storage(), api=device({...database,KartFirstWin:win});
    const featured=(await api.list(0,'race')).rows[0];
    assert.equal(featured.id,'!0811-first-win');
    assert.equal(featured.timeMs,65945);
    assert.equal(await api.replay(featured.id),win.text);
    assert.equal((await api.list(1,'race')).total,0);
    assert.equal((await api.list(0,'trial')).total,0);
    await assert.rejects(api.remove(featured.id),/missing/);
    assert.deepEqual(await api.commit([original]),counts(0,0,0,1));
    assert.equal(KartPortable.read(await api.exportAll()).length,0);
    const faster={...original,ghost:undefined,timeMs:65000,lapsMs:[23000,23000,19000]};
    const {record}=await api.commit([faster]);
    assert.equal(record.seq,1);
    assert.equal(record.rank,1);
    const lap=JSON.parse(win.text);
    lap.frames[15][3]++;
    const tied=KartPortable.row({...original,ghost:JSON.stringify(lap),awakeningWin:true});
    const tie=await api.commit([tied]);
    assert.equal(tie.record.rank,2);
    assert.notEqual(tie.record.id,featured.id);
    assert.equal(tie.record.awakeningWin,true);
    assert.equal((await api.list(0,'race',1,1)).rows[0].id,featured.id);
    assert.equal((await api.profile('0811')).records.length,3);
    assert.equal(KartPortable.read(await api.exportAll()).find(r=>r.ghost).awakeningWin,true);
    await api.remove(tie.record.id);
    await api.remove(record.id);
    assert.deepEqual((await api.profile('0811')).records,[featured]);

    // Older installations may already contain the same film.
    const old=storage(), oldId=(await device(old).commit([original])).record.id;
    const updated=device({...old,KartFirstWin:win});
    assert.deepEqual((await updated.list(0,'race')).rows,[featured]);
    await assert.rejects(updated.remove(oldId),/missing/);
  });

  test(storage.name+': preview is read-only, a later commit rechecks scores, ranks and profiles include ties',async ()=>{
    const database = storage(), api = device(database);
    const slow = [trial('Blaze',30000)];
    assert.deepEqual(await api.plan(slow),counts(1));
    assert.equal((await api.list(0,'trial')).total,0);
    const race = {name:'blaze',mode:'race',source:'online',track:2,timeMs:96000,lapsMs:[33000,31000,32000]};
    const batch = [trial('Blaze',27000),trial('Neon',27000),trial('天蓝',31000),race];
    assert.deepEqual(await api.commit(batch),counts(4));
    const result=await api.commit(slow);
    assert.deepEqual(result,counts(1));
    assert.equal(result.record.rank,3);
    assert.equal(result.record.seq,2);
    const page = await device(database).list(0,'trial',1,2);
    assert.equal(page.leaderMs,27000);
    assert.equal(page.total,4);
    assert.deepEqual(Array.from(page.rows,r=>r.rank),[1,3]);
    assert.ok(page.rows.every(r=>!r.hasGhost && !('bytes' in r) && !('ghost' in r)));
    const {name,records} = await api.profile('ＢＬＡＺＥ');
    assert.equal(name,'Blaze');
    assert.deepEqual(Array.from(records,r=>[r.mode,r.name,r.rank,r.seq]),[
      ['trial','Blaze',1,1],['trial','Blaze',3,2],['race','Blaze',1,1]]);
    assert.equal(records[1].id,result.record.id);
    assert.deepEqual(Array.from(records[2].lapsMs),race.lapsMs);
    await assert.rejects(api.profile('Ghost'),/missing/);
    assert.equal(KartPortable.read(await api.exportAll()).length,5);
  });

  test(storage.name+': replay attachment preserves the record when a faster time is posted',async ()=>{
    const database = storage(), api = device(database);
    const entry = ghost(), plain = trial('Pilot',entry.timeMs);
    await api.commit([plain]);
    const row = (await api.list(0,'trial')).rows[0];
    await assert.rejects(api.replay(row.id),/missing/);
    assert.deepEqual(await api.plan([entry]),counts(0,0,1));
    const attached=await api.commit([entry]);
    assert.deepEqual(attached,counts(0,0,1));
    assert.equal(attached.record.id,row.id);
    assert.equal(attached.record.hasGhost,true);
    assert.deepEqual(await api.plan([entry]),counts(0,0,0,1));
    if (database.reads) database.reads.length=0;
    assert.deepEqual(await api.plan([plain]),counts(0,0,0,1));
    assert.equal((await api.list(0,'trial')).rows[0].hasGhost,true);
    assert.equal((await api.profile('pilot')).records[0].id,row.id);
    if (database.reads) assert.ok(!database.reads.includes('films'));
    assert.equal(await device(database).replay(row.id),entry.ghost);
    assert.deepEqual(KartPortable.read(await api.exportAll()),[{...entry,seq:1}]);
    assert.deepEqual(await api.commit([trial('pilot',entry.timeMs-1)]),counts(0,1));
    assert.equal(await api.replay(row.id),entry.ghost);
    assert.deepEqual(KartPortable.read(await api.exportAll()).sort((a,b)=>a.seq-b.seq),
      [{...entry,seq:1},{...trial('Pilot',entry.timeMs-1),seq:2}]);
  });

  test(storage.name+': tied laps with different same-size films remain independently removable',async()=>{
    const database=storage(),api=device(database),first=ghost();
    const film=JSON.parse(first.ghost);
    const x=film.frames[10][1];
    film.frames[10][1]=x+(x%10===0?1:-1);
    const second=KartPortable.row({...first,ghost:JSON.stringify(film)});
    assert.notEqual(second.ghost,first.ghost);
    assert.equal(second.ghost.length,first.ghost.length);
    const r1=(await api.commit([first])).record;
    assert.deepEqual(await api.plan([second]),counts(1));
    const r2=(await api.commit([second])).record;
    assert.notEqual(r1.id,r2.id);
    assert.deepEqual([r1.rank,r2.rank,r1.seq,r2.seq],[1,1,1,2]);
    assert.deepEqual((await api.commit([second])).record,r2);
    assert.deepEqual(await api.commit(KartPortable.read(await api.exportAll())),counts(0,0,0,2));
    assert.equal(await api.remove(r2.id),true);
    await assert.rejects(api.remove(r2.id),/missing/);
    await assert.rejects(api.replay(r2.id),/missing/);
    assert.equal(await api.replay(r1.id),first.ghost);
    await api.remove(r1.id);
    assert.deepEqual(KartPortable.read(await api.exportAll()),[]);
    await assert.rejects(api.profile('Pilot'),/missing/);
    const next=(await device(database).commit([first])).record;
    assert.equal(next.seq,3);
    assert.notEqual(next.id,r1.id);
  });

  test(storage.name+': older stores retain #1 and its original film key through deletion and reload',async()=>{
    const database=storage(),api=device(database),lap=ghost(),id='pilot/0/trial/'+lap.timeMs;
    if(database.stores){
      await api.list(0,'trial');
      const {ghost:text,...score}=lap;
      database.stores.scores.set(id,{...score,id,bytes:text.length});
      database.stores.films.set(id,{id,ghost:text});
    } else database.localStorage.setItem('apex.friends.v1.'+Sim.rules,JSON.stringify([lap]));
    const result=await api.commit([{...lap,seq:39}]);
    assert.deepEqual(result,counts(0,0,0,1));
    assert.equal(result.record.seq,1);
    assert.equal(result.record.id,id);
    assert.equal(await api.replay(id),lap.ghost);
    const fresh=await api.commit([{...trial('Pilot',lap.timeMs+100),seq:1}]);
    assert.equal(fresh.record.seq,2);
    await api.remove(id);
    const list=await device(database).list(0,'trial');
    assert.equal(list.total,1);
    assert.equal(list.rows[0].id,fresh.record.id);
    assert.equal(list.rows[0].rank,1);
  });

  test(storage.name+': importing a tied drive cannot revive a stale delete button in a second tab',async()=>{
    const database=storage(),one=device(database),two=device(database);
    const race={name:'Sky',mode:'race',source:'online',track:0,timeMs:68000,lapsMs:[24000,22000,22000]};
    const old=(await one.commit([race])).record;
    await two.remove(old.id);
    const imported=(await two.commit([{...race,source:'solo',seq:old.seq}])).record;
    assert.equal(imported.seq,2);
    await assert.rejects(one.remove(old.id),/missing/);
    assert.deepEqual((await one.list(0,'race')).rows,[imported]);
  });

  test(storage.name+': a second import can change a pending number but not the score being committed',async()=>{
    const database=storage(),one=device(database),two=device(database);
    const lap=trial('Driver',31000);
    const preview=await one.plan([lap]);
    assert.equal(preview.record.seq,1);
    await two.commit([trial('Driver',31500)]);
    const actual=await one.commit([lap]);
    assert.equal(actual.record.seq,2);
    assert.equal(actual.record.rank,1);
    assert.equal(actual.record.timeMs,31000);
    await one.commit([{...trial('Driver',31501),seq:9}]);
    const backup=KartPortable.read(await one.exportAll());
    const restored=device(storage());
    await restored.commit(backup);
    assert.deepEqual((await restored.profile('driver')).records,(await one.profile('Driver')).records);
    assert.equal((await restored.commit([trial('Driver',32000)])).record.seq,10);
    assert.equal((await restored.commit([trial('Driver',32000,1)])).record.seq,1);
  });

  test(storage.name+': quota failures leave the previous board intact',async ()=>{
    const database = storage(), api = device(database);
    const inserted=await api.commit([trial('First',27000)]);
    if (database.db) database.db.fail=true;
    else database.localStorage.setItem=()=>{throw Error('quota')};
    await assert.rejects(api.commit([trial('First',26000),trial('Second',27500)]),/storage/);
    await assert.rejects(api.remove(inserted.record.id),/storage/);
    assert.deepEqual(KartPortable.read(await api.exportAll()),[{...trial('First',27000),seq:1}]);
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
