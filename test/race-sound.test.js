'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const Sim=require('../assets/sim.js');
const script=new vm.Script(fs.readFileSync(require.resolve('../assets/sound.js'),'utf8'));

// Count one-shot voices separately from the engine loops. No audio device needed.
function mix(){
 let notes=0,context;
 const targets=[];
 const param=()=>({setTargetAtTime:v=>targets.push(v),setValueAtTime(){},
  linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 const voice=()=>({frequency:param(),pan:param(),Q:param(),gain:param(),
  connect(){},setPeriodicWave(){},start(){},stop(){notes++}});
 class AudioContext{
  constructor(){context=this}
  state='running';currentTime=0;sampleRate=8000;
  createBuffer(){return {getChannelData:()=>new Float32Array(1),duration:1}}
  createPeriodicWave(){}
  createGain=voice;createBiquadFilter=voice;createBufferSource=voice;
  createOscillator=voice;createStereoPanner=voice;
 }
 const window={AudioContext};
 script.runInNewContext({window});
 const sound=window.KartSound;
 sound.start();
 const state=Sim.create();
 function step(focus,player){
  notes=targets.length=0;
  state.time++;
  sound.update(state,focus,1/60,player);
  return {notes,road:targets[0],automations:targets.length}
 }
 state.time=60;
 const normal=step(0).road;
 return {cars:state.cars,step,normal,context}
}

test('interrupted audio does not queue automations or consume the finish cue',()=>{
 const {cars,context,step}=mix();
 context.state='interrupted';
 cars[0].finish=62;
 for(let i=0;i<60;i++){
  const frame=step(1,0);
  assert.equal(frame.automations,0);
  assert.equal(frame.notes,0)
 }
 context.state='running';
 const resumed=step(1,0);
 assert.ok(resumed.automations>0);
 assert.equal(resumed.notes,5);
 assert.equal(step(1,0).notes,0)
});

test('AI spectator camera keeps the win cue on the player and the engine on the unfinished kart',()=>{
 const {cars,step,normal}=mix();
 cars[0].finish=62;
 const first=step(1,0);
 assert.equal(first.notes,5);
 assert.equal(first.road,normal);
 assert.equal(step(1,0).notes,0);
 cars[1].finish=64;
 const last=step(1,0);
 assert.equal(last.notes,0);
 assert.ok(last.road<normal)
});

test('live and replay results follow the chosen seat, with seat zero winning ties',()=>{
 for(const player of [0,1,undefined]){
  for(const focus of player===undefined?[0,1]:[player]){
   for(const gap of [-1,0,1]){
    const {cars,step}=mix();
    cars[focus].finish=61;
    cars[1-focus].finish=61+gap;
    const won=gap>0||(gap===0&&focus===0);
    assert.equal(step(focus,player).notes,won?5:4);
    assert.equal(step(focus,player).notes,0)
   }
  }
 }
});
