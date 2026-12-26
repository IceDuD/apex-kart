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

// Exercise the actual HTTP handler without binding a port or touching a user's board.
const entry = require.resolve('../assets/server.js');
const boot = compileFunction(fs.readFileSync(entry,'utf8'), ['require','__dirname','process','setInterval','console']);
const load = createRequire(entry);

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'apex-kart-board-'));
  t.after(()=>{
    assert.equal(path.resolve(path.dirname(dir)),path.resolve(os.tmpdir()));
    for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir,name));
    fs.rmdirSync(dir);
  });
  return dir;
}

function host(directory) {
  let server;
  const mockHTTP = {...http,createServer(handler){
    server = http.createServer(handler);
    server.listen = ()=>server;
    return server;
  }};
  boot(name => name === 'node:http' ? mockHTTP : load(name),path.dirname(entry),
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
    rules:Sim.rules,mode:'race',source:'solo',track:0,timeMs:22000,...overrides
  },token);
  return {request,register,publish};
}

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
  assert.equal((await b.publish(account.token,{timeMs:23000})).body.status,'slower');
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
    ['hasGhost','id','mode','name','rank','source','timeMs','track']);
  assert.equal((await request('/api/player?name=Other')).status,404);
});

test('lobbies share PBs, race and trial stay separate, tied times share ranks, and filters page correctly', async t=>{
  const {request,register,publish} = host(scratch(t));
  const [a,b,c] = await Promise.all(['Blaze','Nova','雪鹰'].map(async name=>(await register(name)).body.token));
  await Promise.all([publish(a,{timeMs:22100}),publish(a,{timeMs:20500,source:'online'}),publish(a,{timeMs:22000})]);
  await publish(b,{timeMs:20500});
  await publish(c,{timeMs:20999});
  await publish(a,{timeMs:22222,mode:'trial',source:'trial'});
  await publish(a,{timeMs:33000,track:2});
  const top = await request('/api/board?track=0&mode=race');
  assert.equal(top.headers['cache-control'],'no-store');
  assert.equal(top.body.total,3);
  assert.deepEqual(top.body.rows.map(r=>[r.timeMs,r.rank]),[[20500,1],[20500,1],[20999,3]]);
  const page = await request('/api/board?track=0&mode=race&limit=1&offset=2');
  assert.deepEqual(page.body,{total:3,leaderMs:20500,rows:[top.body.rows[2]]});
  const {records} = (await request('/api/player?name=blaze')).body;
  assert.deepEqual(records.map(r=>[r.track,r.mode,r.source,r.timeMs]),[
    [0,'race','online',20500],[0,'trial','trial',22222],[2,'race','solo',33000]
  ]);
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
  for (const bad of [{...data,timeMs:timeMs-2},{...data,track:1},{timeMs}])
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

test('a multiplayer lap uploaded by the blue seat replays the same driver and time from the combined board', async t=>{
  const {request,register,publish} = host(scratch(t));
  const {token} = (await register('Blue')).body;
  const race = Sim.create('online'), tape = new Tape.Replay();
  while (race.cars.some(c=>c.finish===null) && race.time < 180) {
    Sim.step(race,[Sim.bot(race,0,2),Sim.bot(race,1,4)]);
    tape.record(race);
  }
  tape.finish(race);
  const blue = race.cars[1], timeMs = Math.round(blue.lapTimes[1]*1000);
  const ghost = Tape.raceGhost(Sim,tape,1,1,blue);
  assert.ok(ghost);
  const {body} = await publish(token,{source:'online',timeMs,ghost});
  assert.equal(body.status,'improved');
  assert.equal(body.record.hasGhost,true);
  const {rows} = (await request('/api/board?track=0&mode=race')).body;
  assert.deepEqual(rows,[body.record]);
  const file = (await request('/api/replay?id='+rows[0].id)).body.ghost;
  const lap = Tape.readBoardGhost(Sim,file);
  assert.equal(lap.mode,'race');
  assert.equal(Math.round(lap.duration*1000),timeMs);
  assert.equal(lap.track.sample(5).cars.length,1);
});

test('accept only same-origin JSON writes, limit requests and reject invalid times, sources and rules', async t=>{
  const {request,register,publish} = host(scratch(t));
  assert.equal((await request('/api/register',{name:'Anon'},null,{Origin:'https://example.invalid'})).status,403);
  assert.equal((await request('/api/register',{name:'Anon'},null,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await register('abcd'.repeat(300))).status,413);
  const {token} = (await register('Anon')).body;
  for (const bad of [{timeMs:12},{timeMs:100000000},{timeMs:20000.1},{track:4},{mode:'trial'},{source:'trial'}])
    assert.equal((await publish(token,bad)).body.error,'invalid');
  assert.equal((await publish(token,{rules:'old'})).body.error,'rules');
  assert.equal((await publish(token,{ghost:'not a replay'})).body.error,'ghost');
  assert.equal((await request('/api/board?mode=guest&track=8')).status,400);
  assert.equal((await request('/api/board?mode=race&track=0')).body.total,0);
  for (let i=0;i<9;i++) await register('Guest'+i);
  assert.equal((await register('Limited')).status,429);
});
