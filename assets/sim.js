/* Shared race simulation. Metres, seconds, radians. No renderer or wall clock. */
(() => {
  'use strict';
  const {sin, cos, hypot, abs, min, max, sqrt, exp, atan2, floor, round, sign} = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const mod = (v, n) => ((v % n) + n) % n;
  const wrap = v => atan2(sin(v),cos(v));
  const width = 14, laps = 3, halfWidth = .84, halfLength = 1.30;
  const boostDuration=1.85, boostCapacity=2, goldDuration=3.2;
  const resetDistance=10, phaseDuration=3;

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
  [ // Alpine: staggered switchbacks with alternating entries and exits.
    [0,13, 0,28, 0,41],
    [0,71, -18,91, -18,125],
    [-18,146, -4,160, 17,160],
    [40,160, 55,146, 55,121],
    [55,87, 39,69, 39,24],
    [39,3, 51,-8, 67,-8],
    [85,-8, 96,4, 96,24],
    [96,77, 119,143, 163,160],
    [201,175, 232,153, 232,122],
    [232,81, 175,75, 175,35],
    [175,-4, 233,-10, 233,-55],
    [233,-106, 207,-157, 168,-157],
    [132,-157, 130,-123, 130,-97],
    [130,-73, 120,-60, 101,-60],
    [81,-60, 73,-74, 73,-96],
    [73,-136, 54,-163, 18,-163],
    [-12,-163, -36,-142, -36,-115],
    [-36,-83, 0,-77, 0,-45],
    [0,-30, 0,-15, 0,0]
  ],
  [ // City: square street blocks, two chicanes and a narrow eastern loop.
    [0,8, 0,17, 0,25],
    [0,50, -43,55, -43,82],
    [-43,104, -31,117, -10,117],
    [14,117, 51,117, 75,117],
    [93,117, 104,106, 104,88],
    [104,77, 104,68, 104,57],
    [104,41, 115,30, 131,30],
    [147,30, 158,41, 158,57],
    [158,83, 158,104, 158,130],
    [158,149, 171,162, 190,162],
    [209,162, 222,149, 222,130],
    [222,102, 222,65, 222,37],
    [222,8, 203,-10, 173,-10],
    [156,-10, 146,-21, 146,-37],
    [146,-53, 157,-64, 173,-64],
    [187,-64, 198,-64, 212,-64],
    [232,-64, 246,-78, 246,-98],
    [246,-118, 232,-132, 212,-132],
    [188,-132, 166,-132, 142,-132],
    [109,-132, 115,-76, 84,-76],
    [46,-76, 61,-157, 16,-157],
    [-10,-157, -27,-142, -27,-117],
    [-27,-85, 0,-82, 0,-51],
    [0,-34, 0,-17, 0,0]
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
  function project(c) {
    let s=c.progress;
    // Two tangent iterations also account for the inside/outside wheel paths.
    for(let i=0;i<2;i++) {
      const p=at(s);
      s+=(c.x-p.x)*sin(p.angle)+(c.z-p.z)*cos(p.angle);
    }
    const p=at(s);
    p.s=s;
    p.offset=(p.x-c.x)*cos(p.angle)+(c.z-p.z)*sin(p.angle);
    return p;
  }
  function car(i,trial=false) {
    const offset=trial ? 0 : i ? 1.95 : -1.95;
    return {...at(-5,offset),vx:0,vz:0,yaw:0,steer:0,roll:0,impact:0,hitX:0,hitZ:0,
      drift:0,recovery:0,charge:0,boost:0,gold:0,phased:0,progress:-5,offset,lap:1,finish:null,lapTimes:[],
      startTime:trial?null:0,splits:[],invalid:false,invalidLaps:[],
      gas:false,brake:false,boostHeld:false,resetHeld:false,stuck:0};
  }
  function create(mode='pve') {
    return {mode,time:-3,cars:mode==='trial'?[car(0,true)]:[car(0),car(1)]};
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
      drift:0,recovery:0,boost:0,gold:0,phased:phaseDuration,stuck:0});
  }

  function turnRate(v) {
    return 1.47*Math.tanh(v/8)/(1+.0105*abs(v));
  }
  function drive(c,input,h) {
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
    const room=clamp((4.5-abs(c.offset))/2.25,0,1);
    const carry=!slide && !c.brake && !counter && c.impact<.03 ?
      clamp((v-11)/17,0,1)*clamp((abs(c.drift)-.13)/.44,0,1)*room : 0;
    const release=catching?32:neutral||counter||c.brake?16:10;
    const coast=4.8-1.65*carry;
    c.drift+=(slide-c.drift)*(1-exp(-h*(slide?6.5:release+(coast-release)*carry)));
    const d=abs(c.drift);
    // Energy in reserve is independent of an active boost. A drift may fill
    // either tank and carries its fractional charge across the tank boundary.
    if(slide && d>.15 && abs(c.offset)<5.7) {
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
    const limit=c.gold>0?55:clamp(v,49,55);
    let motor=c.gold>0 ? 35.5 : c.boost>0 ? 26 : c.gas ? 13.7 : 0;
    if(c.brake) motor=v>0 ? -25 : c.gas ? 0 : -6.5;
    const drag=.0096*v*abs(v)+.035*v;
    v+=h*(motor-drag);
    if(!c.gas && !c.brake && !c.boost) v-=sign(v)*min(abs(v),1.5*h);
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
    if(v>6 && abs(c.offset)>4.8 && steer*c.offset<0) steerOffRail(c,steer,h);
    c.x+=c.vx*h; c.z+=c.vz*h;
  }

  // At an outside rail the tangent itself turns away from the kart. Allow
  // the front tyres to follow it while steering out of a shallow scrape.
  // Rotate existing momentum only, fading out once the rear is clear.
  function steerOffRail(c,steer,h) {
    const side=sign(c.offset), road=at(c.progress).angle;
    const speed=hypot(c.vx,c.vz), heading=atan2(c.vx,c.vz);
    const nose=side*wrap(c.angle-road), line=side*wrap(heading-road);
    const weight=abs(steer)*clamp((abs(c.offset)-4.8)/.85,0,1)*
      clamp((.46-abs(nose))/.25,0,1)*clamp((.28-abs(line))/.16,0,1);
    if(!weight || c.impact>.25) return;
    const bend=side*wrap(at(c.progress+1).angle-at(c.progress-1).angle)*.5;
    const sweep=clamp(bend*speed/(1+max(0,bend*abs(c.offset))),0,2.4);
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
      if(intensity>.55) c.boost=c.gold=0;
    }
  }
  function impulse(a,ra,b,rb,nx,nz,restitution,friction) {
    const speed=(x,z)=>pointSpeed(a,ra,x,z)-(b?pointSpeed(b,rb,x,z):0);
    const inverseMass=(x,z)=>(b?2:1)+invI*(lever(ra,x,z)**2+(b?lever(rb,x,z)**2:0));
    const approach=-speed(nx,nz);
    if(approach<=0) return;
    const j=approach*(1+(approach>1.2?restitution:0))/inverseMass(nx,nz);
    kick(a,ra,nx,nz,j);
    if(b) kick(b,rb,nx,nz,-j);
    const jt=clamp(-speed(nz,-nx)/inverseMass(nz,-nx),-j*friction,j*friction);
    kick(a,ra,nz,-nx,jt);
    if(b) kick(b,rb,nz,-nx,-jt);
    markHit(a,ra,approach);
    if(b) markHit(b,rb,approach);
  }
  function axes(c) {
    const x=sin(c.angle),z=cos(c.angle);
    return [{x,z,h:halfLength},{x:z,z:-x,h:halfWidth}];
  }
  const dot=(u,v)=>u.x*v.x+u.z*v.z;
  const radius=(ax,n)=>abs(dot(ax[0],n))*halfLength+abs(dot(ax[1],n))*halfWidth;
  function barrier(c,h,steer) {
    const p=project(c);
    if(abs(p.offset)<width/2-1.57) return;
    const side=sign(p.offset);
    const n={x:side*cos(p.angle),z:-side*sin(p.angle)};
    const ax=axes(c), depth=abs(p.offset)+radius(ax,n)-width/2;
    if(depth<=0) return;
    const r={x:0,z:0};
    for(const u of ax) {
      const scale=-u.h*clamp(dot(u,n)*16,-1,1);
      r.x+=u.x*scale; r.z+=u.z*scale;
    }
    c.x+=n.x*(depth+.001); c.z+=n.z*(depth+.001);
    // Do not let a glancing rear contact pin the steering against the
    // wall. Keep the normal impulse, friction and full hard-hit response.
    const peeling=side*steer<-.1 && dot(ax[0],n)>=0 &&
      c.vx*n.x+c.vz*n.z>-5 && c.vx*sin(p.angle)+c.vz*cos(p.angle)>6;
    impulse(c,peeling?{x:0,z:0}:r,null,null,n.x,n.z,.21,.22);
    // The sloping rails guide a kart scraping the wall back onto the road.
    const velocity=hypot(c.vx,c.vz);
    if(!peeling)c.yaw+=clamp(wrap(p.angle-c.angle),-1,1)*(15+max(0,9-velocity)*3.5)*h;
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
    impulse(a,{x:x-a.x,z:z-a.z},b,{x:x-b.x,z:z-b.z},nx,nz,.41,.31);
    const fix=depth*.5+.0002;
    a.x+=nx*fix; a.z+=nz*fix; b.x-=nx*fix; b.z-=nz*fix;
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

  function timing(c,old,end,h,trial) {
    if(c.finish!==null || c.progress<=old) return;
    // Unwrapped progress and the next pending gate prevent double-counting
    // after reversing across a timing line. Interpolate within the 120 Hz step.
    const sector=c.splits.length%3;
    const gate=c.startTime===null ? 0 : sector===2 ? c.lap*length : (c.lap-1)*length+cuts[sector];
    if(c.progress<gate) return;
    const crossing=end-h*clamp((c.progress-gate)/(c.progress-old),0,1);
    if(c.startTime===null) {
      c.startTime=crossing;
      return;
    }
    const elapsed=crossing-c.startTime;
    c.splits.push(elapsed-c.splits.reduce((a,b)=>a+b,0));
    if(sector!==2) return;
    c.lapTimes.push(elapsed-c.lapTimes.reduce((a,b)=>a+b,0));
    if(!trial && c.lap===laps) c.finish=crossing;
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
      if(cars.length===2 && !cars[0].phased && !cars[1].phased && cars[0].finish===null && cars[1].finish===null) kartContact(cars[0],cars[1]);
      for(let i=0;i<cars.length;i++) {
        const c=cars[i];
        c.phased=c.phased>h+1e-9?c.phased-h:0;
        barrier(c,h,controls[i].steer);
        const p=project(c), old=c.progress;
        c.offset=p.offset;
        c.progress=p.s;
        timing(c,old,state.time-h*(substeps-k-1),h,state.mode==='trial');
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
  const sim={id,track,width,length,laps,boostCapacity,boostDuration,goldDuration,resetDistance,phaseDuration,spacing,bounds,cuts,forTrack,at,create,basicBot,bot,step};
  return sim;
  }
  const Sim=forTrack();
  globalThis.Sim=Sim;
  if(typeof module!=='undefined' && module.exports) module.exports=Sim;
})();
