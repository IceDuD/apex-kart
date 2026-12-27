/* Shared race simulation. Metres, seconds, radians. No renderer or wall clock. */
(() => {
  'use strict';
  const {sin, cos, hypot, abs, min, max, sqrt, exp, atan2, floor, round, sign} = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const mod = (v, n) => ((v % n) + n) % n;
  const wrap = v => atan2(sin(v),cos(v));
  const laps = 3, halfWidth = .84, halfLength = 1.30;
  const boostDuration=1.85, boostCapacity=2, goldDuration=2.8;
  const resetDistance=10, phaseDuration=3;
  const draftDuration=1, slipDuration=1.05, draftCooldown=6, draftRange=65;
  // Shared room rules, independent of the track and visual ghost format.
  const rules='awakening-v4';

  // Arc-length parameterization keeps lap timing and scenery spacing consistent.
  const circuits = [
  [
    [0,26, 0,53, 0,80],
    [0,115, 25,139, 59,145],
    [106,153, 155,160, 184,139],
    [214,117, 208,80, 181,61],
    [149,39, 130,18, 139,-12],
    [152,-55, 210,-57, 210,-103],
    [210,-130, 189,-149, 164,-149],
    [134,-149, 105,-149, 76,-149],
    [34,-149, 0,-115, 0,-73],
    [0,-48, 0,-23, 0,0]
  ],
  [ // Canyon: linked sweeping bends, a rock-spur hairpin and a double apex.
    [0,14, 0,26, 0,40],
    [0,67, -39,73, -39,103],
    [-39,124, -24,138, -2,138],
    [42,138, 45,84, 84,84],
    [125,84, 124,159, 174,159],
    [210,159, 232,138, 232,111],
    [232,61, 177,62, 124,47],
    [103,41, 84,35, 84,14],
    [84,-4, 98,-13, 117,-13],
    [151,-13, 217,1, 225,-49],
    [231,-86, 209,-114, 174,-114],
    [144,-114, 140,-88, 109,-88],
    [65,-88, 65,-157, 16,-157],
    [-14,-157, -37,-139, -37,-112],
    [-37,-81, 0,-77, 0,-46],
    [0,-29, 0,-15, 0,0]
  ],
  [ // Alpine: open the first pair of hairpins and the south switchback.
    [0,12, 0,25, 0,38],
    [0,68, -32,84, -32,117],
    [-32,142, -12,162, 13,162],
    [38,162, 59,142, 59,117],
    [59,83, 34,62, 34,27],
    [34,5, 51,-12, 72,-12],
    [93,-12, 111,5, 111,27],
    [111,83, 128,144, 167,160],
    [205,176, 239,151, 239,118],
    [239,78, 175,74, 175,35],
    [175,-4, 233,-10, 233,-55],
    [233,-106, 210,-157, 177,-157],
    [153,-157, 140,-136, 140,-110],
    [140,-79, 126,-55, 103,-55],
    [81,-55, 66,-73, 66,-96],
    [66,-136, 48,-163, 14,-163],
    [-14,-163, -36,-142, -36,-115],
    [-36,-83, 0,-77, 0,-45],
    [0,-30, 0,-15, 0,0]
  ],
  [ // City: successive right angles and room to unwind between U-turns.
    [0,6, 0,13, 0,19],
    [0,49, -39,58, -39,88],
    [-39,109, -22,126, -1,126],
    [22,126, 42,126, 62,126],
    [82,126, 98,110, 98,90],
    [98,81, 98,71, 98,62],
    [98,43, 113,28, 132,28],
    [151,28, 166,43, 166,62],
    [166,81, 166,110, 166,128],
    [166,148, 182,164, 202,164],
    [222,164, 238,148, 238,128],
    [238,101, 238,64, 238,38],
    [238,13, 219,-4, 191,-4],
    [168,-4, 147,-16, 147,-38],
    [147,-57, 162,-72, 181,-72],
    [194,-72, 205,-72, 219,-72],
    [239,-72, 255,-88, 255,-108],
    [255,-128, 239,-144, 219,-144],
    [200,-144, 185,-144, 172,-144],
    [132,-144, 130,-88, 89,-88],
    [45,-88, 50,-161, 6,-161],
    [-18,-161, -37,-141, -37,-116],
    [-37,-85, 0,-81, 0,-49],
    [0,-32, 0,-16, 0,0]
  ]];
  function buildRoad(sections) {
    const samples = [{x:0,z:0,s:0}];
    let p = samples[0];
    for (const [ax,az,bx,bz,cx,cz] of sections) {
      const origin = p;
      for (let j=1;j<=240;j++) {
        const t=j/240, u=1-t;
        const x=u*u*u*origin.x + 3*t*u*u*ax + 3*t*t*u*bx + t*t*t*cx;
        const z=u*u*u*origin.z + 3*t*u*u*az + 3*t*t*u*bz + t*t*t*cz;
        p={x,z,s:p.s+hypot(x-p.x,z-p.z)};
        samples.push(p);
      }
    }
    const length=p.s, n=round(length), track=[];
    for(let a=0,i=0;i<n;i++) {
      const s=length*i/n;
      while(samples[a+1].s<s) a++;
      const l=samples[a],r=samples[a+1],t=(s-l.s)/(r.s-l.s);
      track.push({x:l.x+(r.x-l.x)*t,z:l.z+(r.z-l.z)*t});
    }
    for(let i=0;i<n;i++) {
      const l=track[mod(i-1,n)],r=track[(i+1)%n];
      track[i].angle=atan2(r.x-l.x,r.z-l.z);
    }
    return {track,length};
  }
  const cache=[];
  let externalAI;
  if(typeof module!=='undefined' && module.exports && typeof require==='function') {
    try { externalAI=require('./rivals.js'); }
    catch(err) { if(err.code!=='MODULE_NOT_FOUND') throw err; }
  }
  function forTrack(id=0) {
    id=Number(id);
    if(!Number.isInteger(id)||id<0||id>=circuits.length) id=0;
    return cache[id] || (cache[id]=makeSim(id));
  }
  function makeSim(id) {
  const width=id>=2 ? 15.4 : 14, wall=width/2;
  const {track,length}=buildRoad(circuits[id]), count=track.length, spacing=length/count;
  const xs=track.map(p=>p.x), zs=track.map(p=>p.z);
  const bounds={minX:min(...xs),maxX:max(...xs),minZ:min(...zs),maxZ:max(...zs)};
  const cuts=[round(length/3),round(length*2/3),length];

  // The camera follows local +Z. Driver's right is local -X.
  function at(s,offset=0) {
    const u=s/spacing,i=floor(u),t=u-i;
    const a=track[mod(i,count)],b=track[mod(i+1,count)];
    const angle=a.angle+t*wrap(b.angle-a.angle);
    return {x:a.x+(b.x-a.x)*t-cos(angle)*offset,
            z:a.z+(b.z-a.z)*t+sin(angle)*offset,angle};
  }
  // The terrain is a continuous world surface, including both sides of a fork.
  // Use the same elevation for scenery, racing, replays and recorded ghosts.
  function height(x,z) {
    if(id===2) return 5*(1-cos(.020*x+.012*z))+1.75*(1-cos(.022*z-.012*x));
    if(id===3) return 4.1*(1-cos(.009*x-.022*z))+1.1*(1-cos(.025*x+.010*z));
    return 0;
  }
  // Offset lanes share the same lap coordinate. Driving the shorter inside arc
  // gains real distance, without a teleport, a time bonus or an alternate clock.
  // On Alpine, release the kart past the crest of the bend. The straight
  // exit tangent now points through the merge instead of at the outer rail.
  const shortcut=id===2 ? {start:563,end:816,side:-1,split:621,merge:758} :
                 id===3 ? {start:285,end:453,side:1,split:333,merge:405} : null;
  // A faster road can share its centreline length with an older layout.
  const recordId=shortcut ? id+'.'+round(length*1000)+(id===2?'.strip2':'.strip1') : String(id);
  function shortcutAt(s) {
    if(!shortcut) return null;
    if(s<0 || s>=length) s=mod(s,length);
    const {start,end,side,split,merge}=shortcut;
    if(s<start-1e-8 || s>end+1e-8) return null;
    const ramp=t=>.5-.5*cos(Math.PI*clamp(t,0,1));
    // Keep the first six metres at 3.2 m (1.9 kart widths), then let the
    // acceleration strip expand. Mesh, AI and contact share these boundaries.
    const nose=.6*ramp((s-split)/6), open=ramp((s-split-6)/26);
    const lip=nose+1.6*open, island=lip*ramp((merge-s)/14);
    const span=3.2+4.2*open, edge=min(s-start,end-s);
    const outer=wall+(lip+span)*ramp(edge/(split-start));
    const center=side*(wall+lip+span/2)*ramp(edge/(split-start));
    return {side,outer,inner:wall+island,island,center};
  }
  function inBoostLane(s,offset) {
    const f=shortcutAt(s);
    return !!f && f.island>0 && offset*f.side>=f.inner && offset*f.side<=f.outer;
  }
  function boostingInLane(c) {
    if(c.brake || c.phased>0 || !inBoostLane(c.progress,c.offset)) return false;
    const road=at(c.progress).angle;
    return cos(c.angle-road)>0 && c.vx*sin(road)+c.vz*cos(road)>=0;
  }
  // Preserve the main road's steering and grip thresholds. In a separated
  // channel use the local lane centre and half-width for tyre feedback.
  function laneOffset(s,offset) {
    const fork=shortcutAt(s);
    if(!fork) return offset;
    const {side,outer,island}=fork, u=offset*side;
    if(u<=0) return offset;
    if(!island) return side*max(0,u-(outer-wall));
    if(u<=wall+island/2) return offset;
    return side*7*(2*u-fork.inner-outer)/(outer-fork.inner);
  }
  function curvature(s) {
    return wrap(at(s+.5).angle-at(s-.5).angle);
  }
  function project(c) {
    let s=c.progress;
    // The inside branch covers less ground per metre of main-line progress.
    // Account for that metric so projection stays accurate even at full boost.
    const fork=shortcut && abs(c.offset)>5 && shortcutAt(s);
    for(let i=0;i<2;i++) {
      const p=at(s);
      const along=(c.x-p.x)*sin(p.angle)+(c.z-p.z)*cos(p.angle);
      s+=fork ? along/clamp(1+c.offset*curvature(s),.42,1.6) : along;
    }
    const p=at(s);
    p.s=s;
    p.offset=(p.x-c.x)*cos(p.angle)+(c.z-p.z)*sin(p.angle);
    return p;
  }
  function car(i,trial=false) {
    const offset=trial ? 0 : i ? 1.95 : -1.95;
    return {...at(-5,offset),vx:0,vz:0,yaw:0,steer:0,roll:0,impact:0,hitX:0,hitZ:0,
      drift:0,recovery:0,charge:0,boost:0,gold:0,draft:0,slip:0,draftLock:0,phased:0,progress:-5,offset,lap:1,finish:null,lapTimes:[],
      startTime:trial?null:0,splits:[],invalid:false,invalidLaps:[],
      gas:false,brake:false,boostHeld:false,resetHeld:false,stuck:0};
  }
  function create(mode='pve') {
    return {mode,time:-3,cars:mode==='trial'?[car(0,true)]:[car(0),car(1)]};
  }
  // One flying sector with a short run-up, on the same timing gates as a lap.
  // Never pad the split/lap arrays with fictitious times to skip earlier gates.
  function createSector(index) {
    if(!Number.isInteger(index)||index<0||index>2)throw RangeError('sector');
    const state=create('trial'), c=state.cars[0];
    const from=index?cuts[index-1]:0, progress=from-55;
    const p=at(progress);
    Object.assign(c,p,{progress,charge:1,vx:30*sin(p.angle),vz:30*cos(p.angle)});
    state.time=-2;
    state.section={index,from,to:cuts[index]};
    return state;
  }
  function resetCar(c,other,i,mode) {
    // Progress is an unwrapped arc length. Keep the pending timing gate even
    // when backing over the line, so a recrossing cannot create another split.
    c.progress-=resetDistance;
    let o=!other?0:i?2:-2, p=at(c.progress,o);
    if(other && hypot(p.x-other.x,p.z-other.z)<3.5) {
      o=-o; p=at(c.progress,o);
    }
    // Race recovery already costs distance and time. Only a time trial
    // excludes the recovered lap from personal records and ghost capture.
    if(mode==='trial' && c.startTime!==null && c.finish===null && !c.invalid) {
      c.invalid=true;
      c.invalidLaps.push(c.lap);
    }
    Object.assign(c,p,{offset:o,vx:0,vz:0,yaw:0,steer:0,roll:0,impact:0,hitX:0,hitZ:0,
      drift:0,recovery:0,boost:0,gold:0,draft:0,slip:0,draftLock:0,phased:phaseDuration,stuck:0});
  }
  // Use unwrapped distance along the road, not the chord across a bend.
  // Both karts must be driving the same route, including at a shortcut.
  function draftRate(c,leader) {
    const gap=leader.progress-c.progress;
    if(gap<=0 || gap>draftRange+12 || leader.phased>0 || leader.finish!==null ||
       inBoostLane(c.progress,c.offset)!==inBoostLane(leader.progress,leader.offset)) return -1;
    const forward=(k,t)=>k.vx*sin(t)+k.vz*cos(t)>12 && cos(k.angle-t)>.50;
    if(!forward(c,at(c.progress).angle)||!forward(leader,at(leader.progress).angle)) return -1;
    // A lane change bleeds charge gradually. Avoid rewarding bumper contact
    // or instantly handing a boost back to the kart that just got passed.
    if(gap<2.8 || gap>draftRange || leader.slip>0) return 0;
    const side=abs(c.offset-leader.offset);
    const line=clamp((6.5-side)/4,0,1);
    const reach=clamp((gap-19)/(draftRange-19),0,1);
    return line*(1-0.72*reach);
  }
  const blockedPass=(c,leader)=>leader.progress-c.progress<10 && abs(c.offset-leader.offset)<2.2;
  function updateDraft(c,leader,h) {
    if(c.draftLock>0){
      c.draftLock=max(0,c.draftLock-h);
      c.slip=c.draft=0;
      return;
    }
    if(c.finish!==null || c.phased>0 || c.brake) {
      if(c.slip>0)c.draftLock=draftCooldown;
      c.draft=c.slip=0;
      return;
    }
    if(c.slip>0) {
      c.slip=c.slip>h+1e-9 ? c.slip-h : 0;
      if(c.slip===0)c.draftLock=draftCooldown;
      c.draft=0;
      return;
    }
    c.slip=0;
    const rate=draftRate(c,leader);
    if(rate<0){c.draft=0;return}
    if(rate===0){c.draft=max(0,c.draft-h*0.42);return}
    c.draft=min(draftDuration,c.draft+h*rate);
    if(c.draft+1e-9<draftDuration) return;
    c.draft=draftDuration;
    // Hold a full charge through a tight corner and when tucked right
    // under the rear bumper. Moving out to pass releases it.
    if(blockedPass(c,leader)) return;
    const turn=wrap(at(c.progress+24).angle-at(c.progress).angle);
    if(abs(turn)>0.45) return;
    c.draft=0;
    c.slip=slipDuration;
    // A short kick along the existing velocity, independent of both tanks.
    const speed=hypot(c.vx,c.vz), scale=1+clamp(58-speed,0,4.25)/speed;
    c.vx*=scale; c.vz*=scale;
  }

  function turnRate(v) {
    return 1.47*Math.tanh(v/8)/(1+.0105*abs(v));
  }
  function drive(c,input,h) {
    const edge=laneOffset(c.progress,c.offset);
    c.impact=max(0,c.impact-h*3.25);
    c.gas=!!input.gas; c.brake=!!input.brake;
    const steer=clamp(+input.steer||0,-1,1);
    const neutral=steer===0;
    // Yaw can reverse while the rear tyres are still sliding. Use the
    // signed drift to keep opposite lock effective through that transition.
    const catching=c.recovery>0 && steer*c.drift<-.06 && !c.brake;
    const counter=catching || steer*c.yaw>.06;
    // Unwind the rack faster on release, especially when catching a slide.
    const rack=neutral?23:counter?30:12;
    c.steer+=(steer-c.steer)*(1-exp(-h*rack));
    c.boost=c.brake||c.boost<h+1e-9?0:c.boost-h;
    c.gold=!c.boost||!(c.gold>h+1e-9)?0:c.gold-h;
    const fx=sin(c.angle),fz=cos(c.angle);
    let v=c.vx*fx+c.vz*fz, side=c.vx*fz-c.vz*fx;
    const slide=input.drift && v>8 && steer*c.steer>0 && abs(c.steer)>.15 && !c.brake ? c.steer : 0;
    // Let a loaded rear tyre slide longer on lift. Restore grip progressively
    // toward the rails without applying steering or moving the kart sideways.
    const room=clamp((4.5-abs(edge))/2.25,0,1);
    const carry=!slide && !c.brake && !counter && c.impact<.03 ?
      clamp((v-11)/17,0,1)*clamp((abs(c.drift)-.13)/.44,0,1)*room : 0;
    const release=catching?32:neutral||counter||c.brake?16:10;
    const coast=4.8-1.65*carry;
    c.drift+=(slide-c.drift)*(1-exp(-h*(slide?6.5:release+(coast-release)*carry)));
    const d=abs(c.drift);
    // Energy in reserve is independent of an active boost. A drift may fill
    // either tank and carries its fractional charge across the tank boundary.
    if(slide && d>.15 && abs(edge)<5.7) {
      c.charge=min(boostCapacity,c.charge+h*d*clamp((v+abs(side)*1.4)/38,.20,.94));
    }
    // Short post-drift self-alignment. Apply a bounded yaw torque only.
    // A driver input takes priority, and a collision cancels the assist.
    c.recovery=max(0,c.recovery-h);
    if(slide && d>.1)c.recovery=max(c.recovery,min(.68,d*2.5));
    if(c.impact>.01 || v<7 || c.brake)c.recovery=0;
    let target=-turnRate(v)*c.steer*(1+.52*d);
    if(neutral && c.recovery>0){
      const road=at(c.progress),error=wrap(road.angle-c.angle);
      const curve=max(abs(wrap(at(c.progress+10).angle-road.angle)),abs(wrap(at(c.progress-5).angle-road.angle)));
      const straight=clamp((.115-curve)/.095,0,1)*clamp((.84-abs(error))/.32,0,1);
      // In a bend, let the tail finish rotating before the self-alignment
      // torque takes over. The straight-line assist still acts on exit.
      const weight=min(1,c.recovery*5)*(1-.5*carry)*(1-.6*(1-straight)*d);
      const slip=atan2(side,v);
      const align=clamp((1-straight)*slip*6+straight*error*6.8,-1.38,1.38);
      target+=(align-target)*weight;
    }
    if(c.recovery>0 && abs(steer)>.4 && steer*side<-.25){
      // Help a deliberate opposite lock catch the tail without waiting for the rack.
      const catchRate=-turnRate(v)*steer*(1+.52*d)+clamp(atan2(side,v)*4,-.5,.5);
      target+=(catchRate-target)*min(1,abs(steer)*abs(side)/1.5);
    }
    const response=c.impact>.01?9.5-3*d:counter?25:neutral?21-10*carry:9.5-3*d;
    c.yaw+=(target-c.yaw)*(1-exp(-h*response*(1-.60*c.impact)));
    c.roll+=(c.yaw*clamp(v/500,-.08,.08)-c.roll)*(1-exp(-h*9));
    c.angle=wrap(c.angle+h*c.yaw);

    // Resolve tyre forces in the chassis frame, then integrate in world space.
    // Less lateral grip and more yaw at the rear let the tail swing wide.
    // A strip is a track force, independent of the two nitro timers.
    // Braking still takes precedence, including the normal nitro cutoff.
    const strip=boostingInLane(c);
    const tow=c.slip>0 && !c.brake;
    // Keep momentum from a downhill or slipstream above the nitro target.
    // A powered strip reaches 53 m/s even with a single tank.
    const targetSpeed=c.gold>0 || (strip && c.boost>0) ? 53 : strip || c.boost>0 ? 50 : 49;
    const limit=tow?58:clamp(v,targetSpeed,55);
    let motor=c.gold>0 ? 33 : c.boost>0 ? 27.5 : c.gas ? 13.7 : 0;
    if(strip) motor=43+(c.boost>0?5:0)+(c.gold>0?4:0);
    if(tow) motor+=12;
    if(c.brake) motor=v>0 ? -25 : c.gas ? 0 : -6.5;
    const drag=.0096*v*abs(v)+.035*v;
    v+=h*(motor-drag);
    if(!c.gas && !c.brake && !c.boost && !strip) v-=sign(v)*min(abs(v),1.5*h);
    v=clamp(v,-8,limit);
    const catchTail=catching && steer*side<0;
    const recoveryGrip=catchTail?7:c.recovery>0&&(neutral||counter)?2.1:0;
    const grip=max(1,10.8-7.95*d+recoveryGrip-4.25*carry);
    const traction=catchTail?82:60;
    const lat=clamp(-side*grip,-traction,traction);
    // A small torque bias keeps a sustained powerslide playable.
    v=min(limit,v+h*min(12,d*abs(side*c.yaw)*.80));
    side+=h*lat;
    c.vx=fx*v+fz*side;
    c.vz=fz*v-fx*side;
    if(strip) guideStrip(c,h);
    else if(v>6 && abs(edge)>4.8 && steer*edge<0) steerOffRail(c,steer,h,edge);
    if(id>=2) {
      // Convert height change into speed along the current velocity only.
      // The low speed fade keeps stopped cars still, even on a steep grade.
      const rise=height(c.x+c.vx*h,c.z+c.vz*h)-height(c.x,c.z);
      const scale=sqrt(1-19.62*rise/max(25,c.vx*c.vx+c.vz*c.vz));
      c.vx*=scale; c.vz*=scale;
    }
    c.x+=c.vx*h; c.z+=c.vz*h;
  }

  // A fast kart cannot take the inside radius with normal steering lock.
  // Bend its momentum along the strip, leaving a steering window on either
  // side of the painted line. Never snap position or add lap progress.
  function guideStrip(c,h) {
    const s=c.progress, f=shortcutAt(s), road=at(s).angle;
    const speed=hypot(c.vx,c.vz), metric=max(.42,1+c.offset*curvature(s));
    const advance=speed*h/metric, sweep=wrap(at(s+advance).angle-road);
    const lead=min(8,4+.08*speed);
    const goal=shortcutAt(s+lead/metric)?.center ?? f.center;
    const aim=road-atan2(goal-c.offset,lead);
    // Settle any steering carried through Alpine's apex before the release.
    // Outside the strip normal steering resumes immediately, even on nitro.
    const exit=id===2 ? clamp(1-(shortcut.merge-mod(s,length))/24,0,1) : 0;
    const rollIn=1-exp(-h*(11+6*exit));
    if(exit) c.yaw*=exp(-h*33*exit);
    const heading=atan2(c.vx,c.vz);
    const line=heading+sweep+wrap(aim-heading)*rollIn;
    c.angle=wrap(c.angle+sweep+wrap(aim-c.angle)*rollIn);
    c.vx=sin(line)*speed; c.vz=cos(line)*speed;
  }

  // At an outside rail the tangent itself turns away from the kart. Allow
  // the front tyres to follow it while steering out of a shallow scrape.
  // Rotate existing momentum only, fading out once the rear is clear.
  function steerOffRail(c,steer,h,edge) {
    const side=sign(edge), road=at(c.progress).angle;
    const speed=hypot(c.vx,c.vz), heading=atan2(c.vx,c.vz);
    const nose=side*wrap(c.angle-road), line=side*wrap(heading-road);
    const weight=abs(steer)*clamp((abs(edge)-4.8)/.85,0,1)*
      clamp((.46-abs(nose))/.25,0,1)*clamp((.28-abs(line))/.16,0,1);
    if(!weight || c.impact>.25) return;
    const bend=side*wrap(at(c.progress+1).angle-at(c.progress-1).angle)*.5;
    const sweep=clamp(bend*speed/(1+max(0,bend*abs(edge))),0,2.4);
    const aim=min(.24,5/speed);
    const turn=min(max(0,aim-line),h*(sweep+min(1.7,48/speed))*weight);
    if(turn>0) {
      c.vx=sin(heading+side*turn)*speed;
      c.vz=cos(heading+side*turn)*speed;
    }
    c.angle=wrap(c.angle+side*min(max(0,aim-nose),h*max(0,sweep+1.1-side*c.yaw)*weight));
  }

  // Rigid body impulses. The inertia term includes the outside bumper mass.
  // Contact offsets change both relative velocity and effective mass.
  const invI=1/1.18;
  const lever=(r,x,z)=>r.z*x-r.x*z;
  const pointSpeed=(c,r,x,z)=>c.vx*x+c.vz*z+c.yaw*lever(r,x,z);
  function kick(c,r,x,z,j) {
    c.vx+=x*j; c.vz+=z*j;
    c.yaw=clamp(c.yaw+lever(r,x,z)*j*invI,-4.6,4.6);
  }
  function markHit(c,r,approach) {
    const intensity=clamp((approach-1.25)/13,0,1);
    if(intensity>c.impact) {
      c.impact=intensity; c.hitX=r.x; c.hitZ=r.z;
    }
  }
  function impulse(a,ra,b,rb,nx,nz,restitution,friction) {
    const speed=(x,z)=>pointSpeed(a,ra,x,z)-(b?pointSpeed(b,rb,x,z):0);
    const inverseMass=(x,z)=>(b?2:1)+invI*(lever(ra,x,z)**2+(b?lever(rb,x,z)**2:0));
    const approach=-speed(nx,nz);
    if(approach<=0) return 0;
    const j=approach*(1+(approach>1.2?restitution:0))/inverseMass(nx,nz);
    kick(a,ra,nx,nz,j);
    if(b) kick(b,rb,nx,nz,-j);
    const jt=clamp(-speed(nz,-nx)/inverseMass(nz,-nx),-j*friction,j*friction);
    kick(a,ra,nz,-nx,jt);
    if(b) kick(b,rb,nz,-nx,-jt);
    markHit(a,ra,approach);
    if(b) markHit(b,rb,approach);
    return approach;
  }
  function axes(c) {
    const x=sin(c.angle),z=cos(c.angle);
    return [{x,z,h:halfLength},{x:z,z:-x,h:halfWidth}];
  }
  const dot=(u,v)=>u.x*v.x+u.z*v.z;
  const radius=(ax,n)=>abs(dot(ax[0],n))*halfLength+abs(dot(ax[1],n))*halfWidth;
  function barrier(c,h,steer,touchingKart) {
    const p=project(c);
    if(abs(p.offset)<wall-1.57) return;
    let side=sign(p.offset), gap=wall-abs(p.offset), angle=p.angle, protectedRail=false;
    const fork=shortcutAt(p.s);
    if(fork && side===fork.side) {
      const u=abs(p.offset), inner=fork.inner;
      // Stay on the same side of the median until the two routes merge.
      // At its nose use the actual approach, not a latched input or a warp.
      const previous=shortcutAt(c.progress);
      // The kart must clear the tip with its full projected width. A nose
      // clipping the splitter stays on the main road with ordinary penalties.
      const lane=previous?.island ? side*c.offset>wall+previous.island/2 :
        u>=inner+radius(axes(c),{x:cos(angle),z:-sin(angle)});
      if(!fork.island || lane) {
        protectedRail=fork.island>0;
        const median=fork.island>0 && u-inner<fork.outer-u;
        const rail=s=>{
          const f=shortcutAt(s);
          return median ? f?.inner ?? wall : f?.outer ?? wall;
        };
        // Collision normal follows the actual taper of both entrance rails.
        const slope=side*(rail(p.s+.5)-rail(p.s-.5));
        angle-=atan2(slope,max(.42,1+side*rail(p.s)*curvature(p.s)));
        gap=(median?u-inner:fork.outer-u)*cos(angle-p.angle);
        if(median) side=-side;
      }
    }
    const n={x:side*cos(angle),z:-side*sin(angle)};
    const ax=axes(c), depth=radius(ax,n)-gap;
    if(depth<=0) return;
    const r={x:0,z:0};
    for(const u of ax) {
      const scale=-u.h*clamp(dot(u,n)*16,-1,1);
      r.x+=u.x*scale; r.z+=u.z*scale;
    }
    c.x+=n.x*(depth+.001); c.z+=n.z*(depth+.001);
    if(protectedRail) {
      // Redirect into the taper without friction, lost speed or a nitro cut.
      if(c.vx*n.x+c.vz*n.z<0) {
        const along=c.vx*sin(angle)+c.vz*cos(angle);
        const speed=hypot(c.vx,c.vz)*(along<0?-1:1);
        c.vx=sin(angle)*speed; c.vz=cos(angle)*speed;
        c.angle=wrap(angle+(along<0?Math.PI:0));
        c.yaw=0;
      }
      return;
    }
    // Do not let a glancing rear contact pin the steering against the
    // wall. Keep the normal impulse, friction and full hard-hit response.
    const peeling=side*steer<-.1 && dot(ax[0],n)>=0 &&
      c.vx*n.x+c.vz*n.z>-5 && c.vx*sin(angle)+c.vz*cos(angle)>6;
    // A side swipe can spin the bumper into a rail without a hard wall hit.
    // Only during simultaneous contact, require the body itself to be closing
    // hard on the wall too. No grace timer: a later strike is always independent.
    const normalSpeed=-(c.vx*n.x+c.vz*n.z);
    const approach=impulse(c,peeling?{x:0,z:0}:r,null,null,n.x,n.z,.21,.22);
    const hardHit=8.4; // Original threshold: 1.25 + .55 * 13 m/s.
    if(approach>hardHit){
      if(c.slip>0)c.draftLock=draftCooldown;
      c.slip=c.draft=0;
      if(!touchingKart || normalSpeed>hardHit)c.boost=c.gold=0;
    }
    // The sloping rails guide a kart scraping the wall back onto the road.
    const velocity=hypot(c.vx,c.vz);
    if(!peeling)c.yaw+=clamp(wrap(angle-c.angle),-1,1)*(15+max(0,9-velocity)*3.5)*h;
    const rub=exp(-.63*h);
    c.vx*=rub; c.vz*=rub;
  }
  function kartContact(a,b) {
    const delta={x:a.x-b.x,z:a.z-b.z};
    if(delta.x**2+delta.z**2>9.62) return;
    const aa=axes(a),bb=axes(b);
    let depth=Infinity,normal;
    for(const u of [...aa,...bb]) {
      const d=dot(delta,u),overlap=radius(aa,u)+radius(bb,u)-abs(d);
      if(overlap<=0) return;
      const candidate=d>=0 ? u : {x:-u.x,z:-u.z};
      if(abs(overlap-depth)<1e-6 && dot(normal,candidate)>.1) {
        // Two equally deep axes indicate tip-to-tip contact. Split their
        // normals so mirrored starts do not favour a particular grid slot.
        const size=hypot(normal.x+candidate.x,normal.z+candidate.z);
        normal={x:(normal.x+candidate.x)/size,z:(normal.z+candidate.z)/size};
        depth/=dot(normal,candidate);
      } else if(overlap<depth) {
        depth=overlap;
        normal=candidate;
      }
    }
    // Clip both rectangles. The centroid of the overlap approximates the
    // contact patch, including off-centre glances and broad side-to-side hits.
    let polygon=[];
    for(const [u,v] of [[1,1],[1,-1],[-1,-1],[-1,1]]) {
      polygon.push({x:a.x+aa[0].x*u*halfLength+aa[1].x*v*halfWidth,
                    z:a.z+aa[0].z*u*halfLength+aa[1].z*v*halfWidth});
    }
    for(const ax of bb) for(const s of [-1,1]) {
      const dist=p=>s*((p.x-b.x)*ax.x+(p.z-b.z)*ax.z)-ax.h;
      const clipped=[];
      for(let i=0;i<polygon.length;i++) {
        const p=polygon[i],q=polygon[(i+1)%polygon.length];
        const dp=dist(p),dq=dist(q);
        if(dp<=0) clipped.push(p);
        if((dp<=0)!==(dq<=0)) {
          const t=dp/(dp-dq);
          clipped.push({x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t});
        }
      }
      polygon=clipped;
    }
    let x=0,z=0;
    if(!polygon.length) polygon=[{x:(a.x+b.x)*.5,z:(a.z+b.z)*.5}];
    for(const p of polygon) { x+=p.x; z+=p.z; }
    x/=polygon.length; z/=polygon.length;
    const {x:nx,z:nz}=normal;
    // Cars still occupy space on the strip. Separate their bodies without
    // trading speed or cancelling either driver's current nitro.
    if(!inBoostLane(a.progress,a.offset) && !inBoostLane(b.progress,b.offset))
      impulse(a,{x:x-a.x,z:z-a.z},b,{x:x-b.x,z:z-b.z},nx,nz,.41,.31);
    const fix=depth*.5+.0002;
    a.x+=nx*fix; a.z+=nz*fix; b.x-=nx*fix; b.z-=nz*fix;
    return true;
  }

  function basicBot(state,index) {
    const c=state.cars[index], other=state.cars[1-index];
    const speed=hypot(c.vx,c.vz), ahead=6+.40*speed;
    const offset=other?(index?1:-1)*(abs(c.progress-other.progress)<11?1.85:.35):0;
    const target=at(c.progress+ahead,offset);
    const heading=atan2(target.x-c.x,target.z-c.z);
    const error=wrap(heading-c.angle);
    const gain=2*max(9,speed)/(ahead*max(.8,turnRate(speed)));
    const steer=clamp(-error*gain,-1,1);
    const a=at(c.progress+2), b=at(c.progress+22), d=at(c.progress+42);
    const bend=max(abs(wrap(b.angle-a.angle)),abs(wrap(d.angle-b.angle)))/20;
    const targetSpeed=min(30,sqrt(20/max(.002,bend)))*clamp(1-abs(error)*.14,.60,1);
    return {gas:speed<targetSpeed,brake:speed>targetSpeed+3,steer,reset:c.stuck>1.6,
      drift:abs(steer)>.45 && speed>21 && bend>.019,boost:c.charge>=1 && c.boost<=0 && bend<.005};
  }

  function timing(c,old,end,h,state) {
    if(c.finish!==null || c.progress<=old) return;
    // Unwrapped progress and the next pending gate prevent double-counting
    // after reversing across a timing line. Interpolate within the 120 Hz step.
    const sector=c.splits.length%3;
    const gate=state.section ? (c.startTime===null ? state.section.from : state.section.to)
      : c.startTime===null ? 0 : sector===2 ? c.lap*length : (c.lap-1)*length+cuts[sector];
    if(c.progress<gate) return;
    const crossing=end-h*clamp((c.progress-gate)/(c.progress-old),0,1);
    if(c.startTime===null) {
      c.startTime=crossing;
      return;
    }
    if(state.section){
      c.finish=crossing;
      return;
    }
    const elapsed=crossing-c.startTime;
    c.splits.push(elapsed-c.splits.reduce((a,b)=>a+b,0));
    if(sector!==2) return;
    c.lapTimes.push(elapsed-c.lapTimes.reduce((a,b)=>a+b,0));
    if(state.mode!=='trial' && c.lap===laps) c.finish=crossing;
    else { c.lap++; c.invalid=false; }
  }
  function step(state,inputs,dt=1/60) {
    if(!(dt>0) || !Number.isFinite(dt)) return state;
    const start=state.time;
    state.time+=dt;
    if(abs(state.time)<1e-9) state.time=0;
    if(state.time<=0) return state;
    const cars=state.cars, active=state.time-max(start,0);
    const substeps=max(1,Math.ceil(active*120-1e-7)),h=active/substeps;
    const controls=cars.map((c,i)=>c.finish!==null?basicBot(state,i):inputs?.[i]||{});
    for(let i=0;i<cars.length;i++) {
      const c=cars[i];
      const cmd=controls[i];
      if(cmd.reset && !c.resetHeld && !(c.phased>0) && c.finish===null){
        resetCar(c,cars[1-i],i,state.mode);
        controls[i]={};
      }
      // Consume button edges even during protection. Held buttons must not
      // trigger on their own when the lockout ends.
      c.resetHeld=!!cmd.reset;
      const presses=Number.isInteger(cmd.boostPresses)?clamp(cmd.boostPresses,0,boostCapacity):Number(!!cmd.boost&&!c.boostHeld);
      c.boostHeld=!!cmd.boost;
      if(presses && !cmd.brake && !(c.phased>0) && c.finish===null && c.charge>=1){
        // Gold always burns first. A normal extension adds time to the
        // tail of the burst without converting that time to gold power.
        if(c.charge>=boostCapacity){
          c.charge=0;
          c.gold=(c.gold||0)+goldDuration;
          c.boost+=goldDuration;
        }else{
          c.charge-=1;
          c.boost+=boostDuration;
        }
      }
      c.stuck=state.time>2 && controls[i].gas && hypot(c.vx,c.vz)<4 ? c.stuck+active : 0;
    }
    for(let k=0;k<substeps;k++) {
      for(let i=0;i<cars.length;i++) drive(cars[i],controls[i],h);
      const touchingKart=cars.length===2 && !cars[0].phased && !cars[1].phased &&
        cars[0].finish===null && cars[1].finish===null && kartContact(cars[0],cars[1]);
      for(let i=0;i<cars.length;i++) {
        const c=cars[i];
        c.phased=c.phased>h+1e-9?c.phased-h:0;
        barrier(c,h,controls[i].steer,touchingKart);
        const p=project(c), old=c.progress;
        c.offset=p.offset;
        c.progress=p.s;
        timing(c,old,state.time-h*(substeps-k-1),h,state);
      }
      if(cars.length===2 && state.mode!=='trial') {
        updateDraft(cars[0],cars[1],h);
        updateDraft(cars[1],cars[0],h);
      }
    }
    return state;
  }
  function bot(state,index,level=1) {
    if(!state.cars[index]) return {};
    if(state.mode==='trial') return basicBot(state,index);
    const choose=globalThis.rivalInput||externalAI;
    return typeof choose==='function'?choose(sim,state,index,level):basicBot(state,index);
  }
  const sim={id,rules,recordId,track,width,length,laps,boostCapacity,boostDuration,goldDuration,draftDuration,slipDuration,draftCooldown,draftRange,blockedPass,resetDistance,phaseDuration,spacing,bounds,cuts,forTrack,at,height,shortcut,shortcutAt,inBoostLane,boostingInLane,laneOffset,create,createSector,basicBot,bot,step};
  return sim;
  }
  const Sim=forTrack();
  globalThis.Sim=Sim;
  if(typeof module!=='undefined' && module.exports) module.exports=Sim;
})();
