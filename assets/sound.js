/* Kart audio. All continuous voices share one context and one noise buffer. */
(() => {
  'use strict';
  let ctx, noise, motorWave, scene, muted = false;
  const clamp = (n,lo=0,hi=1) => Math.min(hi, Math.max(lo,n));
  const ease = (param,value,seconds=.05) => param.setTargetAtTime(value,ctx.currentTime,seconds);

  function initialize() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return false;
    ctx = new Context();
    noise = ctx.createBuffer(1,Math.floor(ctx.sampleRate*2.47),ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
    // A rounded exhaust pulse, richer at the low harmonics than a sawtooth.
    motorWave = ctx.createPeriodicWave(
      new Float32Array([0,0,.14,-.11,.07,0,.05,-.034,.02,0,.01]),
      new Float32Array([0,1,.51,.32,.24,.19,.12,.085,.051,.038,.02])
    );
    return true;
  }
  function gain(out,level=0) {
    const node=ctx.createGain();
    node.gain.value=level;
    node.connect(out);
    return node;
  }
  function filter(out,type,freq,q) {
    const f=ctx.createBiquadFilter();
    f.type=type; f.frequency.value=freq; f.Q.value=q;
    f.connect(out);
    return f;
  }
  function pan(out,value=0) {
    if (!ctx.createStereoPanner) return out;
    const node=ctx.createStereoPanner();
    node.pan.value=value;
    node.connect(out);
    return node;
  }
  function osc(out,wave,freq) {
    const o=ctx.createOscillator();
    if (typeof wave==='string') o.type=wave;
    else o.setPeriodicWave(wave);
    o.frequency.value=freq; o.connect(out);
    return o;
  }
  function hiss(out) {
    const source=ctx.createBufferSource();
    source.buffer=noise; source.loop=true;
    source.connect(out);
    return source;
  }
  function engine(out,loops,opponent) {
    const speaker=opponent?pan(out):out;
    const volume=gain(speaker);
    const body=filter(volume,'lowpass',440,.72);
    const crank=osc(body,motorWave,45);
    const sub=osc(gain(body,.27),'triangle',23);
    // Mechanical vibration modulates the pulse train independently of FPS.
    const flutter=osc(gain(crank.frequency,1.15),'sine',opponent?10.3:12.1);
    loops.push(crank,sub,flutter);
    return {speaker,volume,body,crank,sub};
  }
  function texture(out,loops,frequency,q) {
    const volume=gain(out);
    const tone=filter(volume,'bandpass',frequency,q);
    loops.push(hiss(tone));
    return {volume,tone};
  }
  function build() {
    const master=gain(ctx.destination), road=gain(master), loops=[];
    const own=engine(road,loops,false);
    const air=texture(road,loops,650,.63), skid=texture(road,loops,1900,1.65);
    const jet=texture(road,loops,870,.82), rubber=gain(road);
    const squeal=osc(rubber,'sine',770);
    loops.push(squeal,osc(gain(squeal.frequency,46),'sine',18.4));
    for (const source of loops) {
      if (source.buffer) source.start(0,Math.random()*noise.duration);
      else source.start();
    }
    return {master,road,loops,own,rival:null,air,skid,jet,rubber,squeal,lastTime:null};
  }

  // Short one-shot voices are stopped at the end of their gain envelope.
  function envelope(out,t,duration,peak,attack) {
    const amp=gain(out);
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(peak,t+attack);
    amp.gain.exponentialRampToValueAtTime(.00005,t+duration);
    return amp;
  }
  function note(out,freq,end,duration,peak,delay=0,type='sine') {
    const t=ctx.currentTime+delay;
    const voice=osc(envelope(out,t,duration,peak,.008),type,freq);
    voice.frequency.setValueAtTime(freq,t);
    voice.frequency.exponentialRampToValueAtTime(end,t+duration*.75);
    voice.start(t); voice.stop(t+duration+.01);
  }
  function spray(out,freq,end,duration,peak) {
    const t=ctx.currentTime;
    const f=filter(envelope(out,t,duration,peak,.004),'bandpass',freq,.9);
    f.frequency.setValueAtTime(freq,t);
    f.frequency.exponentialRampToValueAtTime(end,t+duration*.65);
    const source=hiss(f);
    source.start(t,Math.random()*noise.duration);
    source.stop(t+duration+.01);
  }
  function impact(out,c) {
    const power=Math.sqrt(c.impact);
    const side=(Math.sin(c.angle)*c.hitZ-Math.cos(c.angle)*c.hitX)/1.7;
    const speaker=pan(out,clamp(side,-.8,.8));
    note(speaker,141,37,.14+.19*power,.28*power,0,'triangle');
    spray(speaker,2280,280,.13+.16*power,.4*power);
    if (power>.63) note(speaker,516,293,.16,.047*power,.021);
  }
  function effects(s,state,c,resultSeat) {
    const time=state.time;
    if (s.lastTime===null || time<s.lastTime-.45) {
      s.cue=null; s.finished=false; s.hit=0; s.lastHit=-2; s.boost=0; s.reserve=0;
    }
    s.lastTime=time;
    const cue=Math.max(0,Math.ceil(-time));
    if (time<.4 && cue<=3 && cue!==s.cue) {
      s.cue=cue;
      if (cue) note(s.master,554,554,.23,.12);
      else {
        note(s.master,1108,1108,.53,.13);
        note(s.master,1661,1661,.39,.038);
      }
    }
    // The live camera can switch to the AI on the player's winning tick.
    // Play the result for the driver once, but keep following the engine.
    const driver=state.cars[resultSeat];
    if (driver?.finish!=null && !s.finished) {
      s.finished=true;
      const rival=state.cars[1-resultSeat];
      const won=state.section ? !driver.invalid : state.targetMs!=null ? Math.round(driver.finish*1000)<=state.targetMs :
        rival?.finish==null || driver.finish<rival.finish ||
        (driver.finish===rival.finish && resultSeat===0);
      const chord=won?[523,659,784,1047,1319]:[392,494,587,784];
      chord.forEach((f,i)=>note(s.master,f,f,.78,.128,i*.109,'triangle'));
    }
    if (c.finish!=null) return;
    if (c.impact>.065 && c.impact>s.hit+.04 && time-s.lastHit>.095) {
      s.lastHit=time;
      impact(s.master,c);
    }
    s.hit=c.impact;
    // Each filled tank sounds once. A higher chime marks the second.
    const reserve=Math.floor(c.charge);
    if(reserve>s.reserve) {
      const tone=reserve===2?1319:988;
      note(s.master,tone,tone,.11,.052);
      note(s.master,tone*1.5,tone*1.5,.17,.033,.065);
    }
    s.reserve=reserve;
    if (c.boost>0 && (!s.boost||c.boost>s.boost+.5)) {
      spray(s.master,410,3350,.64,.225);
      note(s.master,135,510,.54,.075);
    }
    s.boost=c.boost;
  }
  function rev(voice,c,speed,loudness,opponent) {
    const loaded=c.gas && !c.brake ? 1:0;
    const rate=44+speed*2.06+loaded*7+Math.abs(c.drift)*5+(c.boost>0?11:0);
    const pitch=rate*(opponent?1.075:1);
    ease(voice.crank.frequency,pitch,.086);
    ease(voice.sub.frequency,pitch*.498,.091);
    ease(voice.body.frequency,(290+speed*13+loaded*280)*(opponent ? .69 : 1),.08);
    ease(voice.volume.gain,loudness*(.041+.046*loaded+.037*clamp(speed/35)),.08);
  }
  function update(state,index,dt,resultSeat=index) {
    const s=scene, c=state?.cars?.[index], other=state?.cars?.[1-index];
    // The audio clock stops during OS interruptions. Do not queue hundreds
    // of changes at the same timestamp while the game is still rendering.
    if (!s || !c || muted || ctx.state!=='running') return;
    effects(s,state,c,resultSeat);
    ease(s.road.gain,c.finish!=null ? .12 : 1,c.finish!=null ? .29 : .075);
    const speed=Math.hypot(c.vx,c.vz);
    rev(s.own,c,speed,1,false);
    if (other) {
      if (!s.rival) {
        const voices=[];
        s.rival=engine(s.road,voices,true);
        for (const source of voices) source.start();
        s.loops.push(...voices);
      }
      const dx=other.x-c.x,dz=other.z-c.z,dist=Math.hypot(dx,dz);
      const side=dz*Math.sin(c.angle)-dx*Math.cos(c.angle);
      if (s.rival.speaker.pan) ease(s.rival.speaker.pan,side/(dist+1),.11);
      rev(s.rival,other,Math.hypot(other.vx,other.vz),.56*clamp(1-dist/42)**2,true);
    } else if (s.rival) {
      ease(s.rival.volume.gain,0,.025);
    }

    const lateral=Math.abs(c.vx*Math.cos(c.angle)-c.vz*Math.sin(c.angle));
    const slip=clamp((lateral-2.3)/10+Math.abs(c.drift)*.46+(c.brake ? .44 : 0))*clamp(speed/12);
    ease(s.air.volume.gain,.133*clamp(speed/45)**1.6,.13);
    ease(s.air.tone.frequency,345+speed*13,.13);
    ease(s.skid.volume.gain,.157*slip,.042);
    ease(s.skid.tone.frequency,1320+slip*940,.052);
    ease(s.rubber.gain,.019*slip**2,.044);
    ease(s.squeal.frequency,600+speed*3+slip*140,.055);
    ease(s.jet.volume.gain,.115*clamp(c.boost*2),.095);
    ease(s.jet.tone.frequency,680+speed*21,.09);
  }
  function unlock() {
    if (ctx && ctx.state!=='running' && ctx.state!=='closed') {
      try { ctx.resume().catch(()=>{}); } catch {}
    }
  }
  function start() {
    try {
      if (!ctx || ctx.state==='closed') {
        scene=null;
        if (!initialize()) return;
      }
      unlock();
      if (!scene) scene=build();
      ease(scene.master.gain,muted?0:.82,.028);
    } catch { scene=null; }
  }
  // Tap the game mix after the mute gain. No microphone or system sound.
  function capture() {
    if (!scene || !ctx.createMediaStreamDestination) return null;
    try {
      const mix=ctx.createMediaStreamDestination();
      scene.master.connect(mix);
      scene.mix=mix;
      return mix.stream;
    } catch { return null; }
  }
  function releaseCapture(stream) {
    if (!scene?.mix || scene.mix.stream!==stream) return;
    scene.master.disconnect(scene.mix);
    scene.mix=null;
  }
  function stop() {
    if (!scene) return;
    const previous=scene;
    scene=null;
    if (ctx.state==='closed') return;
    ease(previous.master.gain,0,.022);
    for (const voice of previous.loops) voice.stop(ctx.currentTime+.15);
    setTimeout(()=>previous.master.disconnect(),210);
  }
  function mute(value) {
    muted=!!value;
    if (!scene || ctx.state==='closed') return;
    if (!muted) unlock();
    ease(scene.master.gain,muted?0:.82,.016);
  }
  window.KartSound={start,update,stop,mute,capture,releaseCapture};
})();
