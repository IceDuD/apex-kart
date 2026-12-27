'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const {duplexPair} = require('node:stream');
const {compileFunction} = require('node:vm');
const {createRequire} = require('node:module');
const Sim = require('../assets/sim.js');
const Tape = require('../assets/tape.js');
const Portable = require('../assets/portable.js');

// Exercise the actual HTTP handler without binding a port or touching a user's board.
const entry = require.resolve('../assets/server.js');
const boot = compileFunction(fs.readFileSync(entry,'utf8'), ['require','__dirname','process','setInterval','console']);
const load = createRequire(entry);
const raceTimes = (...lapsMs) => ({lapsMs,timeMs:lapsMs.reduce((sum,t)=>sum+t,0)});

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'apex-kart-board-'));
  t.after(()=>{
    assert.equal(path.resolve(path.dirname(dir)),path.resolve(os.tmpdir()));
    for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,name));
    fs.rmdirSync(dir);
  });
  return dir;
}

function host(directory,withFirstWin=false) {
  let server;
  const mockHTTP = {...http,createServer(handler){
    server = http.createServer(handler);
    server.listen = ()=>server;
    return server;
  }};
  // Keep empty-store fixtures independent of the bundled exhibition race.
  boot(name => {
    if (name === 'node:http') return mockHTTP;
    if (!withFirstWin && name === './board-store.js') return options=>load(name)({...options,firstWin:null});
    return load(name);
  },path.dirname(entry),
    {env:{APEX_DATA_DIR:directory},argv:[]},()=>({unref(){}}),{log(){}});
  function request(url, data, token, overrides={}) {
    const agent = new http.Agent();
    agent.createConnection = () => {
      const [client,socket] = duplexPair();
      for (const end of [client,socket]) {
        end.setTimeout = end.setNoDelay = end.setKeepAlive = end.ref = end.unref = () => end;
        end.remoteAddress = '127.0.0.1';
      }
      process.nextTick(()=>{ server.emit('connection',socket); client.emit('connect'); });
      return client;
    };
    const headers = {Host:'localhost',Origin:'http://localhost','Content-Type':'application/json',...overrides};
    if (token) headers.Authorization = 'Bearer '+token;
    return new Promise((resolve,reject)=>{
      const req = http.request({agent,headers,path:url,method:data ? 'POST':'GET'},res=>{
        const chunks = [];
        res.on('data',c=>chunks.push(c));
        res.on('end',()=>{
          const text = Buffer.concat(chunks).toString('utf8');
          try { resolve({status:res.statusCode,headers:res.headers,body:text ? JSON.parse(text) : null}); }
          catch (err) { reject(err); }
        });
      });
      req.on('error',reject);
      req.end(data ? JSON.stringify(data) : null);
    });
  }
  const register = name => request('/api/register',{name});
  const publish = (token,overrides={}) => request('/api/lap',{
    rules:Sim.rules,mode:'race',source:'solo',track:0,
    ...(overrides.mode === 'trial' ? {} : raceTimes(24000,21000,21000)),...overrides
  },token);
  return {request,register,publish};
}

test('the community win ranks and plays without claiming the nickname or a serial',async t=>{
  const dir=scratch(t), {request,register,publish}=host(dir,true);
  const board='/api/board?track=0&mode=race', profile='/api/player?name=0811';
  const id='!0811-first-win', replay='/api/replay?id='+encodeURIComponent(id);
  const [win]=(await request(profile)).body.records;
  assert.deepEqual(win,{id,name:'0811',track:0,mode:'race',source:'solo',seq:0,rank:1,
    timeMs:65945,lapsMs:[23175,23024,19746],hasGhost:true});
  assert.deepEqual((await request(board)).body,{rows:[win],leaderMs:65945,total:1});
  assert.equal((await request('/api/board?track=0&mode=trial')).body.total,0);
  assert.equal((await request('/api/board?track=1&mode=race')).body.total,0);
  const {ghost}=(await request(replay)).body;
  assert.equal(Portable.read(ghost,'0811')[0].timeMs,win.timeMs);
  const {token}=(await register('0811')).body;
  assert.equal((await request('/api/remove',{id},token)).status,403);
  const clip=JSON.parse(ghost), same={...win,keepAll:true};
  clip.comment='ignored';
  const retry=await publish(token,{...same,ghost:JSON.stringify(clip)});
  assert.deepEqual(retry.body,{status:'skipped',record:win});
  const tie=(await publish(token,same)).body.record;
  assert.notEqual(tie.id,id);
  assert.equal(tie.seq,1);
  clip.frames[15][3]++;
  const diff=(await publish(token,{...same,ghost:JSON.stringify(clip)})).body.record;
  assert.deepEqual(diff,{...tie,hasGhost:true});
  assert.deepEqual((await request(profile)).body.records,[win,diff]);
  assert.equal((await request('/api/remove',{id:diff.id},token)).status,200);
  assert.equal((await request('/api/board-export')).body.records.length,0);
  const other=(await register('Rival')).body.token;
  const better=(await publish(other,{...raceTimes(23000,21000,21000),awakeningWin:true})).body.record;
  assert.equal(better.awakeningWin,true);
  assert.equal((await request('/api/board-export')).body.records[0].awakeningWin,true);
  assert.equal(better.rank,1);
  assert.deepEqual((await request(board+'&limit=1&offset=1')).body,
    {rows:[{...win,rank:2}],total:2,leaderMs:65000});
  assert.equal((await host(dir,true).request(replay)).body.ghost,ghost);
  for (const [owner,source] of [[token,'online'],[other,'solo']]) {
    const row=(await publish(owner,{...same,ghost,source})).body.record;
    assert.notEqual(row.id,id);
    assert.equal((await request('/api/remove',{id:row.id},owner)).status,200);
  }
});

test('an existing copy of the exact film is counted once and cannot be erased via its old id',async t=>{
  const dir=scratch(t), old=host(dir);
  const {token}=(await old.register('0811')).body;
  const [data]=Portable.read(globalThis.KartFirstWin.text,'0811');
  const {id}=(await old.publish(token,data)).body.record;
  const index=path.join(dir,'board-v1.json'), raw=JSON.parse(fs.readFileSync(index,'utf8'));
  delete raw.laps[0].filmHash;
  fs.writeFileSync(index,JSON.stringify(raw));
  const {request}=host(dir,true);
  const {records}=(await request('/api/player?name=0811')).body;
  assert.deepEqual(records.map(r=>r.id),['!0811-first-win']);
  assert.equal((await request('/api/remove',{id},token)).status,403);
});

test('the board is opt-in on /info, durable, private on disk and outside the web root', async t=>{
  const dir = scratch(t), a = host(dir);
  assert.equal((await a.request('/info')).body.leaderboard,true);
  assert.deepEqual(fs.readdirSync(dir),[]);
  const [one,two] = await Promise.all([a.request('/info?board=1'),a.request('/info?board=1')]);
  assert.ok(one.body.boardId && one.body.boardId === two.body.boardId);
  const {body:account} = await a.register('冰川');
  assert.ok(account.token);
  assert.equal((await a.publish(account.token)).body.status,'improved');
  const b = host(dir);
  assert.equal((await b.request('/info?board=1')).body.boardId,one.body.boardId);
  assert.equal((await b.publish(account.token,raceTimes(23000,22000,22000))).body.status,'slower');
  const data = fs.readFileSync(path.join(dir,'board-v1.json'),'utf8');
  assert.ok(!data.includes(account.token));
  for (const url of ['/assets/board-store.js','/assets/board-v1.json','/board-v1.json'])
    assert.equal((await b.request(url)).status,404);
  const bad = host(path.dirname(entry));
  assert.equal((await bad.request('/info?board=1')).body.leaderboard,false);
  assert.equal((await bad.register('Blocked')).status,503);
});

test('fixed names are normalised and claimed atomically, not trusted from lap payloads', async t=>{
  const {request,register,publish} = host(scratch(t));
  for (const name of ['A','x'.repeat(17),'<b>','名字\n昵称','a b','a/b','ab\u200d'])
    assert.equal((await register(name)).body.error,'name');
  const pair = await Promise.all([register(' ＡＰＥＸ_88 '),register('apEx_88')]);
  assert.deepEqual(pair.map(a=>a.status).sort(),[200,409]);
  assert.equal(pair.find(a=>a.status===409).body.error,'taken');
  const account = pair.find(a=>a.status===200).body;
  assert.equal(account.name.toLowerCase(),'apex_88');
  assert.equal((await publish('x'.repeat(43))).body.error,'auth');
  assert.equal((await publish()).status,401);
  assert.equal((await publish(account.token,{name:'Other'})).body.record.name,account.name);
  const profile = await request('/api/player?name=APEX_88');
  assert.equal(profile.body.name,account.name);
  assert.equal(profile.body.records.length,1);
  assert.deepEqual(Object.keys(profile.body).sort(),['name','records']);
  assert.deepEqual(Object.keys(profile.body.records[0]).sort(),
    ['hasGhost','id','lapsMs','mode','name','rank','seq','source','timeMs','track']);
  assert.equal((await request('/api/player?name=Other')).status,404);
});

test('exports are read-only, scoped to this site and limited independently from public reads', async t=>{
  const {request} = host(scratch(t)), route = '/api/board-export';
  assert.equal((await request(route,{})).status,404);
  assert.equal((await request(route,null,null,{Origin:'https://other.invalid'})).status,403);
  assert.equal((await request(route,null,null,{'Sec-Fetch-Site':'cross-site'})).status,403);
  for (let i=0; i<6; i++) {
    const {body,status,headers} = await request(route);
    assert.equal(status,200);
    assert.equal(headers['cache-control'],'no-store');
    assert.equal(headers['cross-origin-resource-policy'],'same-origin');
    assert.match(headers['content-disposition'],/attachment; filename="apex-kart-board\.json"/);
    assert.equal(headers['x-record-count'],'0');
    assert.deepEqual(body,{format:'apex-kart-board',version:1,rules:Sim.rules,records:[]});
  }
  assert.equal((await request(route)).status,429);
  assert.equal((await request('/api/board?track=0&mode=race')).status,200);
});

test('one archive contains every track and mode, without account, server or record identifiers', async t=>{
  const dir = scratch(t), {register,request,publish} = host(dir);
  const records = [];
  await register('NoScore');
  for (const name of ['车手_01','Azure','Amber','Nova','Sky','海岸','极光']) {
    const {token} = (await register(name)).body;
    for (const track of [0,1,2,3]) {
      for (const data of [
        {track,mode:'race',source:track%2 ? 'solo' : 'online',...raceTimes(40000,39000,38000)},
        {track,mode:'trial',source:'trial',timeMs:36000}
      ]) {
        assert.equal((await publish(token,data)).status,200);
        records.push({name,seq:1,...data});
      }
    }
  }
  const {headers,body} = await request('/api/board-export');
  assert.equal(headers['x-record-count'],'56');
  assert.deepEqual(body,{format:'apex-kart-board',version:1,rules:Sim.rules,records});
  assert.deepEqual(Portable.read(JSON.stringify(body)),records);
});

test('lobbies share PBs, race and trial stay separate, tied times share ranks, and filters page correctly', async t=>{
  const {request,register,publish} = host(scratch(t));
  const [a,b,c] = await Promise.all(['Blaze','Nova','雪鹰'].map(async name=>(await register(name)).body.token));
  // The fastest individual lap (19.000) does not win this board.
  await Promise.all([publish(a,raceTimes(25000,19000,23000)),
    publish(a,{...raceTimes(23000,21000,20500),source:'online'}),publish(a,raceTimes(24000,21000,21000))]);
  await publish(b,raceTimes(24000,20500,20000));
  await publish(c,raceTimes(23999,21000,20000));
  await publish(a,{timeMs:22222,mode:'trial',source:'trial'});
  await publish(a,{...raceTimes(34000,33000,33000),track:2});
  const top = await request('/api/board?track=0&mode=race');
  assert.equal(top.headers['cache-control'],'no-store');
  assert.equal(top.body.total,3);
  assert.deepEqual(top.body.rows.map(r=>[r.timeMs,r.rank]),[[64500,1],[64500,1],[64999,3]]);
  const page = await request('/api/board?track=0&mode=race&limit=1&offset=2');
  assert.deepEqual(page.body,{total:3,leaderMs:64500,rows:[top.body.rows[2]]});
  const {records} = (await request('/api/player?name=blaze')).body;
  assert.deepEqual(records.map(r=>[r.track,r.mode,r.source,r.timeMs]),[
    [0,'race','online',64500],[0,'trial','trial',22222],[2,'race','solo',100000]
  ]);
  assert.deepEqual(records[0].lapsMs,[23000,21000,20500]);
  assert.ok(!Object.hasOwn(records[1],'lapsMs'));
});

test('opted-in results have separate serials, shared ranks and authenticated single-row deletion', async t=>{
  const dir = scratch(t), {request,register,publish} = host(dir);
  const {token} = (await register('Runner')).body;
  const other = (await register('Rival')).body.token;
  const post = changes => publish(token,{keepAll:true,...changes});
  assert.equal((await post({keepAll:'true'})).status,400);
  const pair = await Promise.all([post({seq:32}),post({seq:42})]);
  assert.deepEqual(pair.map(r=>r.body.status).sort(),['posted','skipped']);
  const first = pair[0].body.record;
  assert.deepEqual(first,pair[1].body.record);
  assert.equal(first.seq,1);
  assert.equal((await post({source:'online'})).body.record.seq,2);
  assert.equal((await post(raceTimes(23000,21000,22000))).body.record.seq,3);
  const slower = (await post(raceTimes(25000,22000,22000))).body.record;
  assert.equal(slower.seq,4);
  assert.equal((await publish(token,raceTimes(26000,22000,22000))).body.record.id,first.id);
  assert.equal((await post({track:1,...raceTimes(30000,30000,30000)})).body.record.seq,1);
  assert.equal((await post({mode:'trial',source:'trial',timeMs:22333})).body.record.seq,1);
  assert.equal((await publish(other,{keepAll:true,...raceTimes(24500,21500,21500)})).body.record.seq,1);
  const board = '/api/board?track=0&mode=race';
  const {rows} = (await request(board)).body;
  assert.deepEqual(rows.map(r=>[r.seq,r.rank]),[[1,1],[2,1],[3,1],[1,4],[4,5]]);
  const {records} = (await request('/api/player?name=Runner')).body;
  assert.deepEqual(records.map(r=>r.seq),[1,2,3,4,1,1]);
  const archive = (await request('/api/board-export')).body;
  assert.deepEqual(archive.records.map(r=>r.seq),[1,2,3,4,1,1,1]);
  assert.deepEqual(Portable.read(JSON.stringify(archive)),archive.records);
  const remove = '/api/remove', target = {id:slower.id};
  assert.equal((await request(remove,target)).status,401);
  assert.equal((await request(remove,target,'x'.repeat(43))).status,401);
  assert.equal((await request(remove,target,other)).status,403);
  assert.equal((await request(remove,{},token)).status,400);
  assert.deepEqual((await request(remove,target,token)).body,{ok:true});
  assert.equal((await request(remove,target,token)).status,404);
  assert.deepEqual((await request(board)).body.rows,rows.slice(0,4));
  for (const row of rows.slice(0,3)) await request(remove,{id:row.id},token);
  const restarted = host(dir);
  assert.equal((await restarted.request(board)).body.total,1);
  assert.equal((await restarted.publish(token,{keepAll:true})).body.record.seq,5);
  // An older client may improve again without removing explicitly retained rows.
  assert.equal((await restarted.publish(token,raceTimes(23000,21000,21000))).body.status,'improved');
  assert.equal((await restarted.request(board)).body.total,3);
});

test('reposting a legacy best in history mode protects it from later best-only uploads', async t=>{
  const dir=scratch(t),first=host(dir);
  const {token}=(await first.register('Ari')).body;
  const before=(await first.publish(token,{})).body.record;
  const retried=(await first.publish(token,{keepAll:true})).body;
  assert.deepEqual(retried,{status:'skipped',record:before});
  const legacy=host(dir);
  const after=(await legacy.publish(token,raceTimes(22000,21000,21000))).body.record;
  const {records}=(await legacy.request('/api/player?name=Ari')).body;
  assert.deepEqual(records,[after,{...before,rank:2}]);
});

test('late attachment to a slower run and canonical replay retries preserve the same id and serial', async t=>{
  const dir = scratch(t), {request,register,publish} = host(dir);
  const {token} = (await register('Pilot')).body;
  const state = Sim.create('trial'), tape = new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length && state.time < 100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  const ghost = tape.lastGhost(), timeMs = Math.round(state.cars[0].lapTimes[0]*1000);
  const data = {mode:'trial',source:'trial',timeMs,keepAll:true};
  const first = (await publish(token,data)).body.record;
  await publish(token,{...data,timeMs:timeMs-1});
  const {body} = await publish(token,{...data,ghost});
  assert.equal(body.status,'attached');
  assert.deepEqual(body.record,{...first,hasGhost:true,rank:2});
  const clip = JSON.parse(ghost);
  clip.notes = 'not part of the replay';
  const retry = (await publish(token,{...data,ghost:JSON.stringify(clip)})).body;
  assert.deepEqual(retry,{status:'skipped',record:body.record});
  clip.frames[2][3] += 1; // A different heading, in milliradians.
  const next = (await publish(token,{...data,ghost:JSON.stringify(clip)})).body;
  assert.equal(next.status,'posted');
  assert.equal(next.record.seq,3);
  assert.notEqual(next.record.id,first.id);
  assert.deepEqual((await request('/api/remove',{id:first.id},token)).body,{ok:true});
  assert.equal((await request('/api/replay?id='+first.id)).status,404);
  assert.ok(!fs.existsSync(path.join(dir,'lap-'+first.id+'.json')));
  assert.equal((await request('/api/replay?id='+next.record.id)).status,200);
  assert.deepEqual((await request('/api/board-export')).body.records.map(r=>r.seq),[2,3]);
});

test('a full board still permits retries and reclaiming space without recycling serials', async t=>{
  const dir = scratch(t), first = host(dir);
  const {token} = (await first.register('Runner')).body;
  await first.publish(token,{keepAll:true});
  const file = path.join(dir,'board-v1.json'), data = JSON.parse(fs.readFileSync(file,'utf8'));
  data.laps = Array.from({length:Portable.rowLimit},(_,i)=>({
    ...data.laps[0],id:'run-'+i,seq:i+1,...raceTimes(24000+i,21000,21000)
  }));
  fs.writeFileSync(file,JSON.stringify(data));
  const {request,publish} = host(dir);
  const add = () => publish(token,{keepAll:true,...raceTimes(23000,20000,20000)});
  assert.equal((await add()).status,429);
  assert.equal((await publish(token,{keepAll:true})).body.status,'skipped');
  assert.equal((await request('/api/remove',{id:data.laps.at(-1).id},token)).status,200);
  assert.equal((await add()).body.record.seq,Portable.rowLimit+1);
});

test('replays match their lap and circuit, can be attached later, and expire on a new PB', async t=>{
  const dir = scratch(t), {request,register,publish} = host(dir);
  const {token} = (await register('Pilot')).body;
  const state = Sim.create('trial'), tape = new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length && state.time < 100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  const ghost = tape.lastGhost(), timeMs = Math.round(state.cars[0].lapTimes[0]*1000);
  const data = {mode:'trial',source:'trial',timeMs};
  assert.ok(ghost);
  for (const bad of [{...data,timeMs:timeMs-2},{...data,track:1},{}])
    assert.equal((await publish(token,{...bad,ghost})).body.error,'ghost');
  const first = (await publish(token,data)).body.record;
  assert.equal(first.hasGhost,false);
  const replay = '/api/replay?id='+first.id;
  assert.equal((await request(replay)).status,404);
  const extra = JSON.stringify({...JSON.parse(ghost),private:'remove this'});
  const added = (await publish(token,{...data,ghost:extra})).body;
  assert.equal(added.status,'attached');
  assert.equal(added.record.id,first.id);
  assert.ok(added.record.hasGhost);
  const retrieved = (await host(dir).request(replay)).body.ghost;
  assert.ok(!retrieved.includes('private'));
  assert.equal(Math.round(Tape.readBoardGhost(Sim,retrieved).duration*1000),timeMs);
  assert.ok((await publish(token,{...data,timeMs:timeMs+1})).body.record.hasGhost);
  const improved = (await publish(token,{...data,timeMs:timeMs-1})).body;
  assert.equal(improved.status,'improved');
  assert.equal(improved.record.hasGhost,false);
  assert.equal((await request(replay)).status,404);
  assert.deepEqual(fs.readdirSync(dir),['board-v1.json']);
});

test('three complete laps are required even for a time-only race entry', async t=>{
  const {register,publish} = host(scratch(t));
  const {token} = (await register('Runner')).body;
  for (const bad of [{lapsMs:undefined},{lapsMs:null},{lapsMs:'66000'},
    raceTimes(22000),raceTimes(33000,33000),raceTimes(22000,22000,22000,22000),
    raceTimes(0,33000,33000),raceTimes(150,33000,32850),raceTimes(23500.5,21000,21499.5),
    {timeMs:65998},{timeMs:66002},{timeMs:21000},{lapsMs:['24000',21000,21000]}])
    assert.equal((await publish(token,bad)).body.error,'invalid');
  assert.equal((await publish(token,{timeMs:66001})).body.status,'improved');
  assert.equal((await publish(token,{timeMs:65999})).body.status,'improved');
});

test('concurrent downloads keep their old snapshot without blocking a new personal best', {timeout:10000}, async t=>{
  const dir = scratch(t), {register,request,publish} = host(dir);
  const {token} = (await register('Runner')).body;
  const state = Sim.create('trial'), tape = new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length && state.time < 100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  const timeMs = Math.round(state.cars[0].lapTimes[0]*1000);
  const old = {mode:'trial',source:'trial',timeMs,ghost:tape.lastGhost()};
  const {id} = (await publish(token,old)).body.record;
  const file = path.join(dir,'lap-'+id+'.json');
  const promises = require('node:fs/promises'), {readFile,unlink} = promises;
  const waiting = Promise.withResolvers(), resume = Promise.withResolvers(), removed = Promise.withResolvers();
  let readers = 0;
  t.mock.method(promises,'readFile',async (name,...args)=>{
    if (name === file) {
      if (++readers === 2) waiting.resolve();
      await resume.promise;
    }
    return readFile(name,...args);
  });
  t.mock.method(promises,'unlink',async name=>{
    await unlink(name);
    if (name === file) removed.resolve();
  });
  const one = request('/api/board-export'), two = request('/api/board-export');
  await waiting.promise;
  try {
    const better = {mode:'trial',source:'trial',timeMs:timeMs-10};
    assert.equal((await publish(token,better)).body.status,'improved');
    assert.ok(fs.existsSync(file));
    assert.equal((await request('/api/replay?id='+id)).status,404);
    const fresh = (await request('/api/board-export')).body.records;
    assert.deepEqual(fresh,[{name:'Runner',seq:2,track:0,...better}]);
  } finally {
    resume.resolve();
  }
  for (const response of await Promise.all([one,two]))
    assert.deepEqual(response.body.records,[{name:'Runner',seq:1,track:0,...old}]);
  await removed.promise;
  assert.ok(!fs.existsSync(file));
});

test('the blue driver posts a full two-kart race, including the later finish of the other driver', async t=>{
  const dir = scratch(t), {request,register,publish} = host(dir);
  const {token} = (await register('Blue')).body;
  const race = Sim.create('online'), tape = new Tape.Replay();
  tape.record(race);
  while (race.cars.some(c=>c.finish===null) && race.time < 180) {
    Sim.step(race,[Sim.bot(race,0,2),Sim.bot(race,1,4)]);
    tape.record(race);
  }
  tape.finish(race);
  const [red,blue] = race.cars;
  const timeMs = Math.round(blue.finish*1000), lapsMs = blue.lapTimes.map(t=>Math.round(t*1000));
  const entry = {source:'online',timeMs,lapsMs};
  const ghost = Tape.raceFilm(Sim,tape,1,race);
  assert.ok(ghost);
  assert.ok(red.finish > blue.finish);
  const mismatch = [lapsMs[0]-1,lapsMs[1]+1,lapsMs[2]];
  const offByOne = timeMs === lapsMs.reduce((s,t)=>s+t,0)+1 ? timeMs-1 : timeMs+1;
  for (const bad of [{lapsMs:mismatch},{timeMs:offByOne},{track:1},
    {ghost:Tape.raceFilm(Sim,tape,0,race)},{ghost:Tape.raceGhost(Sim,tape,1,1,blue)}])
    assert.equal((await publish(token,{...entry,ghost,...bad})).body.error,'ghost');
  const first = (await publish(token,entry)).body;
  assert.equal(first.status,'improved');
  assert.equal(first.record.hasGhost,false);
  assert.equal((await publish(token,{...entry,source:'solo',ghost})).body.status,'slower');
  const extra = JSON.stringify({...JSON.parse(ghost),private:'private-room-data'});
  const {body} = await publish(token,{...entry,ghost:extra});
  assert.equal(body.status,'attached');
  assert.equal(body.record.id,first.record.id);
  assert.equal(body.record.hasGhost,true);
  assert.equal(body.record.timeMs,timeMs);
  assert.deepEqual(body.record.lapsMs,lapsMs);
  const {rows} = (await request('/api/board?track=0&mode=race')).body;
  assert.deepEqual(rows,[body.record]);
  const file = (await host(dir).request('/api/replay?id='+rows[0].id)).body.ghost;
  assert.ok(!file.includes('private-room-data'));
  const archive = await request('/api/board-export');
  assert.deepEqual(archive.body.records,[{name:'Blue',seq:1,track:0,mode:'race',...entry,ghost:file}]);
  assert.deepEqual(Portable.read(JSON.stringify(archive.body)),archive.body.records);
  const film = Tape.readRaceFilm(Sim,file);
  assert.equal(film.player,1);
  assert.equal(Math.round(film.state.cars[1].finish*1000),timeMs);
  assert.equal(Math.round(film.state.cars[0].finish*1000),Math.round(red.finish*1000));
  assert.equal(film.track.sample(5).cars.length,2);
  assert.ok(film.duration >= red.finish-.001);
});

test('a finished driver can share the race after a DNF by the rival', async t=>{
  const {register,publish} = host(scratch(t));
  const {token} = (await register('Finish')).body;
  const state = Sim.create('online'), tape = new Tape.Replay();
  const [driver,other] = state.cars;
  while ((driver.finish===null || state.time-driver.finish<20) && state.time<180) {
    Sim.step(state,[Sim.bot(state,0,4),{}]);
    tape.record(state);
  }
  tape.finish(state);
  assert.ok(driver.finish > 0 && other.finish === null);
  const ghost = Tape.raceFilm(Sim,tape,0,state);
  assert.ok(ghost);
  const entry = {source:'online',timeMs:Math.round(driver.finish*1000),
    lapsMs:driver.lapTimes.map(t=>Math.round(t*1000)),ghost};
  const result = (await publish(token,entry)).body;
  assert.equal(result.status,'improved');
  assert.ok(result.record.hasGhost);
});

test('pre-upgrade trial records, replays and account keys survive but single-lap races are isolated', async t=>{
  const dir = scratch(t), old = host(dir);
  const {token} = (await old.register('Vintage')).body;
  const state = Sim.create('trial'), tape = new Tape.Trial(Sim);
  while (!state.cars[0].lapTimes.length && state.time < 100) {
    Sim.step(state,[Sim.bot(state,0)]);
    tape.record(state);
  }
  const ghost = tape.lastGhost(), timeMs = Math.round(state.cars[0].lapTimes[0]*1000);
  const data = {mode:'trial',source:'trial',timeMs,ghost};
  const trial = (await old.publish(token,data)).body.record;
  const index = path.join(dir,'board-v1.json');
  const saved = JSON.parse(fs.readFileSync(index,'utf8'));
  delete saved.players[0].seqs;
  delete saved.laps[0].seq;
  delete saved.laps[0].filmHash;
  delete saved.laps[0].keepAll;
  saved.laps[0].rules = 'awakening-v3';
  saved.laps.push({...saved.laps[0],id:'legacy',mode:'race',source:'online'});
  fs.writeFileSync(path.join(dir,'lap-legacy.json'),ghost);
  fs.writeFileSync(index,JSON.stringify(saved));
  const {request,publish} = host(dir);
  assert.equal((await request('/api/board?track=0&mode=race')).body.total,0);
  assert.equal((await request('/api/replay?id=legacy')).status,404);
  assert.deepEqual((await request('/api/player?name=vintage')).body.records,[trial]);
  assert.deepEqual((await request('/api/board?track=0&mode=trial')).body.rows,[trial]);
  assert.ok((await request('/api/replay?id='+trial.id)).body.ghost);
  const archive = (await request('/api/board-export')).body;
  assert.deepEqual(archive.records,[{name:'Vintage',seq:1,track:0,...data}]);
  assert.deepEqual(Portable.read(JSON.stringify(archive)),archive.records);
  assert.equal(archive.rules,Sim.rules);
  assert.equal((await publish(token,data)).body.status,'slower');
  assert.equal((await publish(token,{...data,keepAll:true})).body.status,'skipped');
  assert.equal((await publish(token,{...data,ghost:null,timeMs:timeMs+1,keepAll:true})).body.record.seq,2);
  assert.equal((await publish(token)).body.status,'improved');
  assert.equal((await request('/api/board?track=0&mode=race')).body.total,1);
  assert.equal((await request('/api/replay?id=legacy')).status,404);
  assert.ok(fs.existsSync(path.join(dir,'lap-legacy.json')));
});

test('accept only same-origin JSON writes, limit requests and reject invalid times, sources and rules', async t=>{
  const {request,register,publish} = host(scratch(t));
  assert.equal((await request('/api/register',{name:'Anon'},null,{Origin:'https://example.invalid'})).status,403);
  assert.equal((await request('/api/register',{name:'Anon'},null,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await register('abcd'.repeat(300))).status,413);
  const {token} = (await register('Anon')).body;
  assert.equal((await publish(token,{ghost:'x'.repeat(Tape.raceFileLimit+4096)})).status,413);
  for (const bad of [{timeMs:12},{timeMs:100000000},{timeMs:20000.1},{track:4},{mode:'trial'},{source:'trial'}])
    assert.equal((await publish(token,bad)).body.error,'invalid');
  assert.equal((await publish(token,{rules:'old'})).body.error,'rules');
  assert.equal((await publish(token,{ghost:'not a replay'})).body.error,'ghost');
  assert.equal((await request('/api/board?mode=guest&track=8')).status,400);
  assert.equal((await request('/api/board?mode=race&track=0')).body.total,0);
  for (let i=0;i<9;i++) await register('Guest'+i);
  assert.equal((await register('Limited')).status,429);
});
