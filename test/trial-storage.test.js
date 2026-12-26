'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Script}=require('node:vm');
const fs=require('node:fs');
const script=new Script(fs.readFileSync(require.resolve('../assets/timing.js'),'utf8'));

function tab(data){
 const env={localStorage:{
  getItem:k=>data.get(k)??null,
  setItem(k,v){
   if(this.full)throw Error('quota');
   data.set(k,v)
  }
 }};
 script.runInNewContext(env);
 const clock=id=>new env.RaceTiming.Clock(id,true,0);
 function run(splits,id=0){
  const lapTimes=[splits.reduce((a,b)=>a+b,0)];
  clock(id).update({cars:[{lapTimes,splits,invalidLaps:[],startTime:0}]})
 }
 return {run,clock,best:env.RaceTiming.best,storage:env.localStorage}
}

test('a quota error keeps the faster lap and merges sector improvements across tabs',()=>{
 const data=new Map(),a=tab(data),b=tab(data);
 a.run([12,8,8]);
 a.storage.full=true;
 a.run([8,7,7]);
 assert.equal(a.clock(0).reference.lap,22);
 assert.equal(b.best(0).lap,28);
 b.run([9,6,6]);
 assert.equal(a.best(0).lap,21);
 assert.deepEqual(Array.from(a.best(0).splits),[9,6,6]);
 assert.deepEqual(Array.from(a.best(0).optimal),[8,6,6]);
 a.storage.full=false;
 a.run([11,9,9]);
 assert.equal(b.best(0).lap,21);
 assert.deepEqual(Array.from(b.best(0).optimal),[8,6,6]);
 data.clear();
 assert.equal(a.best(0),null);
 assert.equal(b.best(0),null)
});

test('clearing an existing trial record also discards its failed update',()=>{
 const data=new Map(),a=tab(data);
 a.run([10,8,8]);
 a.storage.full=true;
 a.run([8,7,7]);
 a.run([10,5,9]);
 assert.equal(a.best(0).lap,22);
 data.clear();
 assert.equal(a.best(0),null);
 a.storage.full=false;
 a.run([11,9,9]);
 assert.equal(tab(data).best(0).lap,29)
});

test('a full store with no previous record retains only the current tab’s laps',()=>{
 const data=new Map(),a=tab(data);
 a.storage.full=true;
 a.run([8,7,7]);
 a.run([11,9,6]);
 assert.equal(a.best(0).lap,22);
 assert.deepEqual(Array.from(a.best(0).optimal),[8,7,6]);
 assert.equal(a.best(1),null);
 assert.equal(tab(data).best(0),null)
});
