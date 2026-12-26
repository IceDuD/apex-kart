/* One control interface for all opponents. They only send the same six inputs
   a human driver can send; all tyre forces and collisions stay in sim.js. */
(() => {
  'use strict';
  const {abs,min,max,sin,cos,hypot,atan2,sqrt,sign,round,floor}=Math;
  const clamp=(v,a,b)=>max(a,min(b,v));
  const wrap=t=>atan2(sin(t),cos(t));
  const cache=new WeakMap(), attackLines=new WeakMap();
  const profiles=[
    {pace:24,corner:14,line:.12,look:.61,drift:.35,boost:.005},
    {pace:31,corner:23,line:.44,look:.55,drift:.48,boost:.007},
    {pace:36,corner:40,line:.74,look:.54,drift:.30,boost:.018},
    {pace:49,corner:59,line:1,look:.71,drift:.18,boost:.042},
  ];

  // Awakening. Minimise three-lap time with both grid slots, rejecting
  // lines with wall contacts or missed shortcuts at 30/60/120 Hz.
  // smooth weights curvature vs distance, line is the fraction of that
  // line to use. The other settings tune steering and pedal inputs only.
  const awakening=[
    {smooth:408.104,line:.161,look:1.02,gain:2.699,slip:.678,corner:113.44,brakeLead:6.862,
      swing:1.203,band:.35,amplify:3.235,damping:-.06,extend:.69,margin:3.213},
    {smooth:824.08,line:.811,look:.773,gain:2.49,slip:.768,corner:92.678,brakeLead:7.748,
      swing:.376,band:.213,amplify:3.004,damping:.11,extend:.69,margin:1.921},
    {smooth:479.857,line:.766,look:.708,gain:2.158,slip:1.173,corner:101.787,brakeLead:6.953,
      swing:.251,band:.171,amplify:3.627,damping:.18,extend:.21,margin:2.433,entry:44,lead:0,handoff:-7},
    {smooth:624.902,line:.766,look:.662,gain:2.49,slip:.865,corner:75.28,brakeLead:5.036,
      swing:.705,band:.261,amplify:2.052,damping:.172,extend:.31,margin:.533,entry:31.4,lead:1.1,handoff:10}
  ];

  // Fit a flexible closed racing line. The first differences shorten the path
  // while the second differences penalise abrupt curvature at turn entries.
  function plan(sim,lines,smooth){
    const N=round(sim.length/5), step=sim.length/N, limit=4.43;
    const points=Array.from({length:N},(_,j)=>{
      const p=sim.at(j*step);
      return {x:p.x,z:p.z,dx:-cos(p.angle),dz:sin(p.angle),o:0};
    });
    const get=j=>points[(j%N+N)%N];
    const w=smooth/(step*step);
    for(let k=0;k<430;k++) for(let i=0;i<N;i++){
      const j=k%2?i:N-1-i, p=points[j], a=get(j-2), b=get(j-1), c=get(j+1), d=get(j+2);
      const dx=b.x+c.x-2*p.x, dz=b.z+c.z-2*p.z;
      const gx=dx+w*(4*dx+2*p.x-a.x-d.x);
      const gz=dz+w*(4*dz+2*p.z-a.z-d.z);
      const m=clamp(p.o+1.48*(p.dx*gx+p.dz*gz)/(2+6*w),-limit,limit)-p.o;
      p.o+=m;p.x+=p.dx*m;p.z+=p.dz*m;
    }
    // Four-point interpolation keeps steer changes continuous at sample boundaries.
    function lane(s){
      const t=s/step,j=floor(t),f=t-j;
      const a=get(j-1).o,b=get(j).o,c=get(j+1).o,d=get(j+2).o;
      return b+.5*f*((c-a)+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    }
    const curves=Array.from({length:N},(_,j)=>{
      const a=sim.at((j-1)*step), b=sim.at((j+1)*step);
      return wrap(b.angle-a.angle)/(2*step);
    });
    function bend(s){return curves[(round(s/step)%N+N)%N];}
    const info={lane,bend};
    lines.set(sim,info);
    return info;
  }

  // Predict the other kart's lateral displacement before committing to a pass.
  // Preserve the chosen side when the two are alongside, including at lap wrap.
  function passing(sim,c,r,target,index,v){
    if(!r || r.finish!==null) return target;
    const gap=r.progress-c.progress;
    const lead=gap-round(gap/sim.length)*sim.length;
    if(lead < -5 || lead>67) return target;
    const dir=sim.at(r.progress).angle;
    const approach=v-r.vx*sin(dir)-r.vz*cos(dir);
    const oncoming=approach>v+3;
    const reach=oncoming?clamp(18+approach*.94,22,67):clamp(9+approach*1.2,8,67);
    const close=clamp((reach-lead)/max(4,reach*.55),0,1)*clamp((lead+5)/3,0,1);
    if(close===0) return target;
    const lateral=-r.vx*cos(dir)+r.vz*sin(dir);
    // A spun-out, wrong-way kart can close the gap at twice normal speed.
    // Estimate its lane at the meeting point, and commit earlier in that case.
    const travel=oncoming ? clamp(lateral*clamp(lead/approach,.12,.65),-3.5,3.5)
                          : clamp(.29*lateral,-.9,.9);
    const next=clamp(r.offset+travel,-5.8,5.8);
    // At gold-nitro speeds, choose the passing side from the intended exit
    // line while there's room, then hold the actual side once alongside.
    const look=clamp((approach-10)/20,0,1)*clamp((lead-6)/14,0,1);
    const diff=c.offset+(target-c.offset)*look-next;
    let side=abs(diff)>.75?sign(diff):sign(target-next)||sign(-next)||(index?1:-1);
    const clearance=oncoming?3.30:3;
    if(abs(next+side*clearance)>5.42 && lead>3) side=-side;
    const safe=next+side*clearance;
    return target+close*(side>0?max(0,safe-target):min(0,safe-target));
  }

  // Look ahead along the physical centre of the cut. A metre of progress
  // on the inside line is shorter than a metre of the main route.
  function insideLine(sim,c,v,level){
    const s=c.progress,cut=sim.shortcut;
    const pos=s-(c.lap-1)*sim.length;
    const attack=level===4?awakening[sim.id]:null;
    if(pos<cut.start-30 || pos>cut.end+(attack?.handoff??5)) return null;
    const entered=c.offset*cut.side>sim.width/2;
    const take=level===3 || level===4;
    if(!entered && (!take || (pos>=cut.split && pos<cut.merge))) return null;
    // Lead the narrowing entrance slightly to account for tyre slip. Once
    // through, let the strip do the work rather than braking against it.
    if(sim.inBoostLane(s,c.offset))return {gas:true,steer:0};
    const point=t=>{
      const aim=sim.shortcutAt(t)?.center||0;
      const lead=(attack?.lead??(sim.id===3?.68:0))*max(0,1-abs(t-s+pos-cut.split)/23);
      return sim.at(t,aim+cut.side*lead);
    };
    const a=point(s-.5),b=point(s+.5),look=4+.34*v;
    const to=point(s+look/max(.45,hypot(b.x-a.x,b.z-a.z)));
    const err=wrap(atan2(to.x-c.x,to.z-c.z)-c.angle);
    // Once through the divider, release the entry speed cap. On Alpine
    // hand back to the racing line early for the corner after the merge.
    const cap=attack ? (pos>=cut.merge?Infinity:attack.entry)
                     : min((profiles[level]||profiles[1]).pace,sim.id===2?30:27);
    const rate=max(.79,1.47*Math.tanh(v/8)/(1+.0105*v));
    return {gas:v<cap,brake:v>cap+2,steer:clamp(-2*err*v/(look*rate),-1,1),
      drift:false,boost:false,reset:c.stuck>2&&!c.resetHeld&&!c.phased};
  }

  function rivalInput(sim,state,index,level=1){
    const attack=level===4,lines=attack?attackLines:cache;
    const spec=attack?awakening[sim.id]:profiles[level]||profiles[1],c=state.cars[index];
    const info=lines.get(sim)||plan(sim,lines,spec.smooth??400),s=c.progress,v=hypot(c.vx,c.vz);
    if(sim.shortcut){
      const branch=insideLine(sim,c,v,level);
      if(branch)return branch;
    }
    const coast=attack && sim.id===0;
    const rival=state.cars[1-index];
    const gap=rival?rival.progress-s:0,lead=gap-round(gap/sim.length)*sim.length;
    // Tighten the lookahead on approach to a stationary kart. Leave room
    // for a moving rival alongside before starting to weave on the grid.
    const slow=attack && rival && hypot(rival.vx,rival.vz)<5;
    const alongside=coast && rival && rival.finish===null && !slow && abs(lead)<7 && s<99;
    const launch=alongside && s<4;
    const approach=coast && slow && s>1 && lead<79 && lead>-5;
    const ahead=6+(approach ? .46 : spec.look)*v;
    let lane=spec.line*info.lane(s+ahead);
    if(level===0)lane+=.87*sin(s*.042+index);
    lane=clamp(passing(sim,c,rival,lane,index,v),-5.23,5.23);
    // Commit early to a clear side when passing a stationary kart.
    const reach=coast?83:74;
    const standing=slow && lead>=(coast?-4:-5) && lead<reach;
    if(standing && (!coast || s>0)){
      const clearance=coast?4.8:4.7;
      const goal=clamp(rival.offset+(rival.offset>0?-clearance:clearance),-4.5,4.5);
      lane+=clamp((reach-lead)/(coast?36:31),0,1)*(goal-lane);
    }
    if(alongside)lane=index?3.7:-3.7;
    const to=sim.at(s+ahead,lane),bearing=atan2(to.x-c.x,to.z-c.z);
    const err=wrap(bearing-c.angle);
    const rate=max(.79,1.47*Math.tanh(v/8)/(1+.0105*v));
    const slip=abs(c.drift),grip=10.8-7.95*slip;
    const k=info.bend(s+ahead*.4);
    // The nose leads the tyre velocity when the rear slides. Anticipate that
    // angle using the oncoming bend instead of chasing the centre of the road.
    const angle=err+(spec.slip??(level===3?.99:.86))*clamp(k*v/grip,-.28,.28);
    let steer=clamp(-angle*(spec.gain??2)*max(9,v)/(ahead*rate*(1+.52*slip)),-1,1);
    // A spin has very little turning room. Slow down first, then drive out
    // toward the open side rather than scrubbing backwards along the rail.
    const back=wrap(c.angle-sim.at(s).angle);
    const reset=c.stuck>2&&!c.resetHeld&&!c.phased;
    if(abs(back)>1.53) return {
      gas:v<8,brake:v>9.5,steer:abs(back)>2.7&&abs(c.offset)>2?sign(c.offset):sign(back),
      drift:false,boost:false,reset
    };
    // Sample the next approach and brake to a speed reachable before each apex.
    // Stay on the throttle during nitro, unless the next bend requires braking.
    let speed=Infinity, bend=0;
    for(let j=0;j<=9;j++){
      const dist=j*8,b=abs(info.bend(s+dist));
      bend=max(bend,b);
      speed=min(speed,sqrt(spec.corner/max(.001,b)+max(0,dist-(spec.brakeLead??8))*35));
    }
    if(abs(err)>.72 || c.impact>.35) speed=min(speed,19);
    if(attack){
      if(!c.boost) speed=min(speed,55);
      const pos=s-(c.lap-1)*sim.length;
      // Settle the first Canyon S turn and save the tank for the exit of
      // the tight double apex instead of cancelling it under braking.
      const canyon=sim.id===1;
      const brake=v>speed+2.5 || (canyon && pos>103 && pos<113 && v>48.3);
      // A small held-input bias builds a slide on low-curvature sections.
      // Countersteer once the line error overcomes it, and damp excess yaw.
      if(!launch && (!standing || (coast && lead>79)) && v>8 && abs(err)<.6 && abs(c.offset)<5.2 && !brake){
        // Build more charge on open straights. Return to the narrower
        // steering band as soon as the approaching corner needs that grip.
        const band=coast?spec.band+.267*clamp(1-abs(k)*100,0,1):spec.band;
        const room=clamp((band-abs(steer))/band,0,1);
        const push=(sign(c.steer)||1)*spec.swing*room;
        let bias=spec.damping*(c.yaw-k*v);
        if(coast)bias+=.02*(c.steer+sign(k)*min(.9,abs(k)*v*.73));
        steer=clamp((steer+push+bias)*(1+spec.amplify*room),-1,1);
      }
      // At Super Nitro speeds, check where the slide is taking us before
      // adding more steering lock. The tyres can lag behind the nose.
      if(coast){
        const horizon=.441,mid=sim.at(s+horizon*v*.56).angle;
        const projected=c.offset+horizon*v*(sin(mid-c.angle)*.5+sin(mid-atan2(c.vx,c.vz))*.5-horizon*.16*c.yaw);
        const correction=clamp((abs(projected)-4.657)*2.5,0,1);
        if(correction>0){
          const side=sign(projected);
          steer=side*min(side*steer,1-2*correction);
        }
        // While side by side on the grid straight, catch the slide before
        // crossing into the other kart's lane, even while building charge.
        if(alongside){
          const side=index?1:-1;
          const clearance=clamp((1.9-side*projected)*1.8,0,1);
          steer=side*max(side*steer,2*clearance-1);
        }
      }
      // On Coast use a single tank at launch, before the hairpin, after a
      // slow exit or on the final sprint. Save for Super Nitro elsewhere.
      const spendNow=!coast || c.charge>=sim.boostCapacity || s<115 || v<36 ||
        (pos>206.5 && pos<242.5) || s>sim.length*sim.laps-100;
      const ready=c.charge>=1 && !c.boostHeld && !c.phased && !reset && !brake;
      return {gas:!brake,brake,steer,reset,drift:v>8&&!brake,
        boost:ready && !(canyon && pos>=625 && pos<=690) && spendNow && v<53 && c.boost<=spec.extend && bend<.05 && speed>v-spec.margin};
    }
    // Require more room to accelerate before committing both tanks.
    // The next corner, not cruising pace, sets the braking point under boost.
    const full=c.charge>=(sim.boostCapacity||2);
    const clear=speed>v+(full?6:3);
    if(!c.boost) speed=min(speed,spec.pace);
    // Leave enough grip for the next change of direction on a downhill boost.
    if(sim.shortcut && c.gold>0 && bend>.029) speed=min(speed,46);
    const brake=v>speed+2.5;
    // Harvest into the second cell even while the first is firing. Give the
    // trigger a clean release and reassess the next bend before spending it.
    const ready=c.charge>=1 && c.boost<=0 && !c.boostHeld && !c.phased && !reset && !brake;
    // The fastest driver can charge on long sweepers. Save a second shot
    // until the previous speed surge has subsided, or a clear straight opens.
    const spend=level!==3 || v<35.7 || (full && bend<.005);
    return {gas:v<speed,brake,steer,reset,
      drift:abs(steer)>spec.drift && v>16 && !brake && abs(err)<.72 && (!full || abs(steer)>.82),
      boost:ready && clear && spend && bend<spec.boost && abs(err)<.37 && abs(c.offset)<5.3};
  }
  globalThis.rivalInput=rivalInput;
  if(typeof module!=='undefined'&&module.exports)module.exports=rivalInput;
})();
