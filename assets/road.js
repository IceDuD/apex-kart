/* Centreline-driven road mesh, barriers, bend markers and the start gantry. */
window.buildRoad = function buildRoad(m,Sim) {
  'use strict';
  const {sin,cos,atan2,abs,min,max,round}=Math;
  const id=Sim.id||0,night=id===3;
  const fork=Sim.shortcut, hills=id>=2;
  const gold=0xffc22d, charcoal=0x161929;
  const white=0xf9fbff, ink=night?0x0e0d30:0x121b2e;
  const [asphalt,verge,curb,shade,edge,trim,accent,turn,stone,slate,steel,silver]=[
    [0x575969,0xb8becb,0xf63126,0xcc1d1b,0x8c241c,0xff583b,0xff6a14,0xffae13,0xe83a1d,0x526176,0x9eafc4,0xd2dfeb],
    [0x685a55,0xe6ac76,0xe13c15,0x983215,0x713324,0xff8d2d,0x02b6c2,0xffc84a,0xda3b18,0x56433a,0xac9990,0xd8cec0],
    [0x434d67,0xe1efff,0x086dde,0x1c55c0,0x164783,0x45b3ff,0xff3444,0x5df3ff,0x1049b6,0x2c4670,0x8aa6d2,0xd2e3ff],
    [0x383556,0x272646,0xf71d99,0x9b2a8d,0x441393,0xff5bf3,0x10e2ff,0x15ffff,0x5024bb,0x171732,0x50497a,0x968bd1]
  ][id];
  const illuminate=(lit=true)=>{m.kind=lit?7:0};
  const p=(s,d,y=0)=>{ const a=Sim.at(s,d); return [a.x,y,a.z]; };
  const curve=(s,r=12)=>{
    const a=Sim.at(s+r).angle-Sim.at(s-r).angle;
    return atan2(sin(a),cos(a))/(2*r);
  };
  function paint(s1,s2,d1,d2,c,y=.009) {
    const n=hills?Math.ceil(abs(d2-d1)/3):1;
    for(let i=0;i<n;i++){
      const l=d1+(d2-d1)*i/n,r=d1+(d2-d1)*(i+1)/n;
      m.quad(p(s1,l,y),p(s1,r,y),p(s2,r,y),p(s2,l,y),c);
    }
  }
  const steps=max(480,4*round(Sim.length/8)), ds=Sim.length/steps, wall=Sim.width/2;
  const asphaltEdge=wall-1.16, extraWidth=Sim.width-14;
  // Put vertices at the exact split and merge stations. The top of the
  // median tapers to zero width on the same boundaries as the collider.
  const stations=Array.from({length:steps},(_,j)=>j*ds);
  if(fork)for(const s of [fork.start,fork.split,fork.merge,fork.end])stations[round(s/ds)]=s;
  const lanes=stations.map(s=>fork&&Sim.shortcutAt(s));
  const extra=(j,d)=>lanes[j]?.side===d?lanes[j].outer-wall:0;
  function hasPad(j,d) {
    const a=((j+steps)%steps)*ds;
    return curve(a+ds/2)*d>.009 || a<13 || a>Sim.length-16;
  }
  // The finish seam reuses station zero. The painted edges share the asphalt's
  // vertices rather than floating above it, even through the tight hairpin.
  m.kind=1;
  for(let j=0;j<steps;j++) {
    const a=stations[j],b=stations[(j+1)%steps];
    paint(a,b,-asphaltEdge,asphaltEdge,asphalt,0);
  }
  m.kind=0;
  for(let j=0;j<steps;j++) {
    const k=(j+1)%steps,a=stations[j],b=stations[k];
    const stripe=(j%2)===0;
    for(const d of [-1,1]) {
      const left=extra(j,d),right=extra(k,d);
      // The narrow gate needs a slim shoulder. Compress only the kerb,
      // leaving both the guardrail and main racing surface in place.
      const inset=w=>.68*min(1,w/3);
      const rim=(x,w)=>x+w+max(0,wall-x)*inset(w);
      const A=(x,y)=>p(a,d*rim(x,left),y),B=(x,y)=>p(b,d*rim(x,right),y);
      const branch=left>0||right>0;
      if(branch){
        // Keep a common seam with the regular racing line. Both shoulders
        // and the outside rail move outwards by the physical lane width.
        const ia=lanes[j]?.island||0,ib=lanes[k]?.island||0;
        const ribbon=(s,t,w)=>{
          const far=rim(asphaltEdge,w),near=min(wall,far);
          return p(s,d*(near+(far-near)*t));
        };
        const laneTint=ia||ib ? (night?0x69344a:0x744638) : (night?0x493753:0x4e5265);
        m.kind=1;
        m.quad(p(a,d*asphaltEdge),ribbon(a,0,left),ribbon(b,0,right),p(b,d*asphaltEdge),asphalt);
        for(let i=0;i<4;i++){
          const l=i/4,r=(i+1)/4;
          m.quad(ribbon(a,l,left),ribbon(a,r,left),ribbon(b,r,right),ribbon(b,l,right),laneTint);
        }
        m.kind=0;
        if(ia>0||ib>0){
          const strip=(r,y,t,h,tint)=>{
            const P=(s,f,z,w)=>p(s,d*(wall+w*f),z);
            m.quad(P(a,r,y,ia),P(a,t,h,ia),P(b,t,h,ib),P(b,r,y,ib),tint);
          };
          const hot=(j%4)<2;
          for(const side of [0,1]){
            strip(side,0,side,.15,slate);
            strip(side,.15,side,.61,hot?gold:charcoal);
            illuminate(night);
            strip(side,.61,side,.70,gold);
            illuminate(false);
          }
          strip(0,.70,1,.70,charcoal);
          strip(0,.71,.08,.71,gold);
          strip(.92,.71,1,.71,gold);
        }
      }
      function band(x,y,u,v,tint) {
        if(d>0) m.quad(A(x,y),A(u,v),B(u,v),B(x,y),tint);
        else m.quad(B(x,y),B(u,v),A(u,v),A(x,y),tint);
      }
      // Striping, raised rumble strip, drainage gutter and verge.
      illuminate(night);
      band(asphaltEdge,0,wall-1,0,branch?gold:night?0x35dfff:0xf8f8f2);
      illuminate(false);
      band(wall-1,0,wall-.91,0,0x424554);
      band(wall-.91,0,wall-.50,.045,stripe?curb:night?0x5544b7:white);
      band(wall-.50,.045,wall-.31,.039,stripe?shade:night?0x493397:0xd2dae2);
      band(wall-.31,.039,wall-.28,0,stripe?edge:steel);
      band(wall-.28,0,wall,0,0x485365);
      band(wall,0,wall+1,0,verge);
      band(wall+1,0,wall+1,hills?-.85:-.30,slate);
      // High-contrast crash pads outside bends and brushed rails on straights.
      const pad=hasPad(j,d);
      if(pad) {
        const hot=(j%4)<2;
        band(wall,0,wall,.118,slate);
        band(wall,.118,wall,.634,hot?curb:night?stone:white);
        illuminate(night);
        band(wall,.634,wall+.054,.690,hot?trim:white);
        illuminate(false);
        band(wall+.054,.690,wall+.50,.690,hot?curb:night?steel:0xe6edf3);
        band(wall+.50,.690,wall+.50,0,hot?shade:steel);
        for(const s of [a,b]) {
          if(hasPad(j+(s===a?-1:1),d)) continue;
          const q=s===a?A:B;
          m.quad(q(wall,0),q(wall,.675),q(wall+.5,.675),q(wall+.5,0),hot?shade:steel);
        }
      } else {
        band(wall,0,wall,.127,slate);
        band(wall,.127,wall+.24,.127,steel);
        band(wall+.08,.277,wall,.327,slate);
        illuminate(night);
        band(wall,.327,wall,.410,branch?gold:night?accent:silver);
        illuminate(false);
        band(wall,.410,wall+.069,.471,steel);
        band(wall+.069,.471,wall,.532,slate);
        band(wall,.532,wall,.61,silver);
        band(wall,.61,wall+.12,.636,white);
        if(!(j%2)) {
          const q=Sim.at((a+(b||Sim.length))/2,d*(wall+.169+(left+right)*.5));
          m.box(q.x,.347,q.z,.137,.695,.147,steel,0,q.angle);
          if(!(j%6)) m.box(q.x,.679,q.z,.16,.066,.18,accent,0,q.angle);
        }
      }
    }
  }

  // Two rows of square tiles, with precise end strokes, and the painted grid.
  const tiles=round((wall-1)*2),cell=(wall-1)/tiles;
  for(let row=0;row<2;row++) for(let j=-tiles;j<tiles;j++)
    paint(.50*row-.5,.50*row,j*cell,(j+1)*cell,(row+j)%2?white:ink);
  for(const s of [-.604,.514]) paint(s,s+.089,1-wall,wall-1,white);
  for(let j=0;j<7;j++) {
    const z=-3.41-j*7;
    for(const d of [-1.95,1.95]) {
      paint(z,z+.102,d-1.23,d+1.23,white);
      for(const w of [-1,1]) {
        paint(z-1.05,z,d+w*1.23,d+w*1.115,white);
        paint(z-3.22,z-2.91,d+w*1.23,d+w*1.115,white);
      }
    }
  }
  // Frame the narrow throat. One upright sits inside the splitter while
  // the opposite upright is behind the rail, outside the collision surface.
  function cutGate(s){
    const {side,inner,outer}=Sim.shortcutAt(s), gap=outer-inner;
    const q=Sim.at(s,side*(inner+outer)/2);
    const a=q.angle,c=cos(a),u=sin(a);
    const V=(x,y,z=0)=>[q.x-c*x+u*z,y,q.z+u*x+c*z];
    const B=(x,y,z,w,h,r,tint)=>m.box(...V(x,y,z),w,h,r,tint,0,a);
    const w=gap+.93;
    const build=()=>{
      for(const k of [-1,1]){
        const x=k*(gap/2+.26);
        B(x,2.06,0,.31,4.40,.4,charcoal);
        illuminate(true);
        B(x,2.34,-.215,.14,2.41,.045,gold);
        for(const y of [.87,1.04])B(x,y,-.215,.14,.10,.045,white);
        illuminate(false);
      }
      B(0,4.27,0,w+.18,1.96,.44,ink);
      illuminate(true);
      B(0,4.27,-.23,w,1.78,.046,gold);
      illuminate(false);
      B(0,4.27,-.27,w-.18,1.60,.062,charcoal);
      const P=(x,y)=>V(x-1.57+.13*y,4.27+y,-.31);
      const rect=(x0,y0,x1,y1)=>m.quad(P(x0,y0),P(x1,y0),P(x1,y1),P(x0,y1),white);
      illuminate(true);
      rect(0,-.56,.246,.56);
      rect(.246,.32,.88,.56);rect(.246,-.56,.88,-.32);
      rect(1.05,-.56,1.30,.56);rect(1.77,-.56,2.02,.56);
      rect(1.30,-.56,1.77,-.32);
      rect(2.18,.32,3.18,.56);rect(2.55,-.56,2.81,.32);
      illuminate(false);
    };
    if(m.anchor)m.anchor(q.x,q.z,build);else build();
  }
  if(fork){
    const {start,split,merge,end,side}=fork;
    cutGate(split+5);
    // Steer the approach into the actual gate. The exit marks follow the
    // return curve; once on the strip the paired arrows span its changing width.
    const centre=abs(Sim.shortcutAt(split).center);
    const guide=s=>{
      const offset=Sim.shortcutAt(s)?.center||0;
      return Sim.at(s,s<split?3*side+offset*(1-3/centre):offset);
    };
    function arrow(s){
      const q=guide(s),a=guide(s-1),b=guide(s+1);
      const angle=atan2(b.x-a.x,b.z-a.z),l=cos(angle),u=sin(angle);
      const V=(x,t)=>[q.x-l*x+u*t,.029,q.z+u*x+l*t];
      for(const z of [0,1.82]){
        for(const k of [-1,1])m.quad(V(k*.94,z-.95),V(k*.94,z-.25),V(0,z+.83),V(0,z+.13),gold);
      }
    }
    illuminate(night);
    for(let s=split-8;s>start-12;s-=14)arrow(s);
    for(let s=merge+6;s<end-3;s+=16)arrow(s);
    // The luminous edges and boost marks follow the road coordinates in
    // both axes, including the twist at the crest and the narrow entry.
    function strip(s,t){
      const f=Sim.shortcutAt(s);
      const lo=f.inner+.16,hi=f.outer-.56;
      return p(s,side*(lo+(hi-lo)*t),.03);
    }
    illuminate(true);
    for(let s=split;s<merge;s+=2){
      const t=min(s+2,merge);
      for(const x of [0,.965])
        m.quad(strip(s,x),strip(s,x+.035),strip(t,x+.035),strip(t,x),gold);
    }
    for(let s=split+1;s<merge-5;s+=10){
      for(const t of [s,s+2.65]){
        for(const x of [.12,.88])
          m.quad(strip(t,x),strip(t+1.08,x),strip(t+2.8,.5),strip(t+1.72,.5),t===s?gold:0xffec94);
      }
    }
    illuminate(night);
    // Short hatch marks warn of the splitter nose without hiding the
    // regular racing line or suggesting another collision boundary.
    for(const [s,dir] of [[split,-1],[merge,1]]){
      const V=(t,d)=>p(s+dir*t,side*(wall+d),.024);
      for(let i=0;i<3;i++){
        const t=1.2+i*1.6,w=.62-.14*i;
        m.quad(V(t,-w),V(t+.48,-w),V(t-.15,w),V(t-.63,w),gold);
      }
    }
    illuminate(false);
  }
  // Turn boards are canted toward the oncoming driver, on the outside only.
  function turnBoard(s,sign) {
    const q=Sim.at(s,sign*(wall+2.21)),incoming=Sim.at(s-20);
    const a=atan2(q.x-incoming.x,q.z-incoming.z),c=cos(a),u=sin(a);
    const V=(x,y,z=0)=>[q.x-c*x*.90+u*z,y,q.z+u*x*.90+c*z];
    const block=(x,y,z,w,h,d,t)=>m.box(...V(x,y,z),w*.90,h,d,t,0,a);
    for(const x of [-1.52,1.52]) block(x,.625,.04,.119,1.76,.127,slate);
    block(0,1.759,.073,4.56,1.926,.126,silver);
    block(0,1.759,-.015,4.42,1.81,.092,ink);
    illuminate(night);
    block(0,2.635,-.079,4.42,.058,.048,accent);
    for(const offset of [-1.31,0,1.31]) {
      const v=(x,y)=>V(offset-x*sign,1.765+y,-.09);
      for(const d of [-1,1])
        m.quad(v(-.571,.69*d),v(.018,.69*d),v(.625,0),v(.02,0),turn);
    }
    illuminate(false);
  }
  // Slightly denser signage on hairpins. Leave sight lines to the sector gates open.
  const cuts=Sim.cuts||[Sim.length/3,2*Sim.length/3,Sim.length];
  for(let s=24;s<Sim.length-24;){
    const k=curve(s,8);
    const inFork=fork && s>fork.start-16 && s<fork.end+6 && Math.sign(k)===fork.side;
    if(!inFork && abs(k)>.013 && cuts.every(x=>abs(x-s)>7)){
      turnBoard(s,k>0?1:-1);
      s+=abs(k)>.025?12:16;
    }else s+=2;
  }

  // A row of tapering, wind-filled pennants on the home straight.
  function pennant(s,d,j) {
    const q=Sim.at(s,d*(wall+.90)),a=q.angle+d*.74,c=cos(a),u=sin(a);
    const point=(w,t)=>{
      const x=w*d*(1-.22*t)+d*.32*t*t, z=.19*sin(w*3.42+t*3.1)*w;
      return [q.x-c*x+u*z,1.37+4.18*t-.26*w*(1-t),q.z+u*x+c*z];
    };
    m.tube(p(s,d*(wall+.90),0),point(0,1.02),.051,steel,7,.036);
    const base=j%2?white:accent,alt=j%2?accent:white;
    illuminate(night);
    for(let l=0;l<4;l++) {
      const r=l*.29,w=r+.29;
      const edges=x=>[0,.12+x*.079,.177+x*.079,.23+x*.079,.39+x*.079,.81,.975-.09*x*x*x];
      const t=edges(r),b=edges(w);
      for(let k=0;k<6;k++)
        m.quad(point(r,t[k]),point(w,b[k]),point(w,b[k+1]),point(r,t[k+1]),(k===1||k===3)?alt:base);
    }
    illuminate(false);
  }
  for(const d of [-1,1]) [-38,-32,-26,-20,-14,-8,-3,5,11,17,23,29,35,41,47].forEach((s,j)=>{
    if(abs(curve(s,10))<.006) pennant(s,d,j);
  });

  // Finish arch. Screen-right is -X at the starting line.
  function gantry() {
    const B=(x,y,z,w,h,d,c)=>m.box(-x,y,z+1,w,h,d,c);
    const V=(x,y,z)=>[-x,y,z+1];
    for(const d of [-1,1]) {
      const x=d*(wall+.72);
      B(x,2.87,0,1.12,5.74,1.21,ink);
      B(x,.95,0,1.31,1.90,1.47,stone);
      B(x,1.90,0,1.35,.18,1.50,white);
      B(x,3.504,-.61,.84,3.04,.077,0x263750);
      illuminate(night);
      for(let j=0;j<3;j++) {
        const h=2.31+.46*j;
        m.quad(V(x-.438*d,h,-.676),V(x+.438*d,h+.27,-.676),
               V(x+.438*d,h+.531,-.676),V(x-.438*d,h+.261,-.676),j===2?white:accent);
      }
      illuminate(false);
      for(const z of [-.392,.392])
        m.tube(V(x,2.74,z),V((wall-1.30)*d,4.52,z),.174,slate,6);
      B(x,4.99,0,1.28,1.97,1.41,accent);
      B(d*(wall+1.24),4.99,-.728,.22,1.97,.077,white);
    }
    B(0,4.96,0,Sim.width+.59,1.91,1.31,ink);
    illuminate(night);
    B(0,5.941,0,Sim.width+.88,.104,1.42,accent);
    B(0,4.016,0,Sim.width+.83,.135,1.43,steel);
    B(0,4.111,-.674,Sim.width+.22,.045,.055,night?trim:accent);
    for(const d of [-1,1]) {
      for(let j=0;j<5;j++)for(let k=0;k<4;k++) {
        const X=(u,v)=>V(d*(4.65+.400*u+.071*v),4.227+.36*v,-.669);
        m.quad(X(j,k),X(j+1,k),X(j+1,k+1),X(j,k+1),(k+j)%2?white:0x263349);
      }
    }
    // The wordmark is cut directly into polygons so it works offline at any resolution.
    function letter(ch,x) {
      const P=(u,v)=>V(x+u*.882+.19*v,4.429+v*1.108,-.697);
      const q=(a,b,c,d,e,f,g,h)=>m.quad(P(a,b),P(c,d),P(e,f),P(g,h),white);
      const bar=(a,b,c,d)=>q(a,b,c,b,c,d,a,d);
      switch(ch) {
        case 'A':
          q(0,0,.264,0,.622,1,.372,1); q(.741,0,1,0,.640,1,.392,1);
          bar(.246,.205,.773,.396); break;
        case 'P':
          bar(0,0,.27,1); bar(.27,.787,.836,1); bar(.27,.295,.836,.51);
          q(.689,.51,.971,.446,.971,.869,.689,.787);
          q(.687,.786,.971,.869,.836,1,.686,1);
          q(.69,.295,.836,.295,.971,.447,.689,.514); break;
        case 'E':
          bar(0,0,.271,1); bar(.27,.788,.915,1); bar(.27,.397,.824,.602); bar(.27,0,.915,.212); break;
        case 'X':
          q(0,0,.321,0,1,1,.683,1); q(.683,0,1,0,.32,1,0,1); break;
        case 'K':
          bar(0,0,.269,1); q(.248,.235,.248,.579,.682,1,1,1); q(.682,0,1,0,.558,.59,.362,.435); break;
        case 'R':
          letter('P',x); q(.676,0,.997,0,.678,.408,.376,.408); break;
        case 'T':
          bar(.358,0,.643,.812); bar(0,.776,1,1); break;
      }
    }
    [...'APEXKART'].forEach((ch,j)=>letter(ch,-4.263+j*.987+(j>=4?.49:0)));
    illuminate(false);
  }
  gantry();

  // Each split is a plane normal to the centreline. The narrow painted stripe,
  // its optical sensors and the overhead marker use the simulation's exact cut.
  function timingGate(s,sector) {
    const q=Sim.at(s),a=q.angle,c=cos(a),u=sin(a);
    const V=(x,y,z=0)=>[q.x-c*x+u*z,y,q.z+u*x+c*z];
    const B=(x,y,z,w,h,d,t)=>m.box(...V(x,y,z),w,h,d,t,0,a);
    const mark=night?0x64faff:0x01e5ca;
    const dark=0x0a1730;
    // Back assembly, angled braces and beam.
    B(0,4.97,0,Sim.width+1.24,.32,.38,dark);
    for(const side of [-1,1]){
      const x=side*(wall+.48);
      B(x,2.57,0,.34,5.14,.41,dark);
      B(x,.81,0,.58,1.62,.66,slate);
      B(x,1.16,0,.60,.62,.68,dark);
      for(const z of [-.103,.103])
        m.tube(V(x,3.86,z),V(side*(wall-.76),4.93,z),.085,dark,5);
      B(x,4.97,0,.48,.51,.47,steel);
    }
    B(0,5.02,0,3.9,1.70,.55,dark);
    B(0,5.02,-.28,3.75,1.56,.055,0x162643);
    illuminate(true);
    for(const side of [-1,1]){
      const x=side*(wall+.48);
      B(x,3.21,-.212,.11,2.96,.026,mark);
      B(x,1.16,-.35,.32,.16,.035,0xffac28);
      B(x,4.97,-.251,.34,.34,.038,white);
      B(side*(4.67+extraWidth/4),4.972,-.196,5.31+extraWidth/2,.12,.033,mark);
      B(side*1.79,5.02,-.32,.115,1.45,.035,mark);
      for(let i=0;i<3;i++) B(side*(2.25+i*.33),4.968,-.233,.16,.26,.046,white);
    }
    // A block-italic S and sector number. The overall label remains compact so
    // even the tightest circuit leaves the approaching apex visible below it.
    const at=(x,y)=>V(x+.18*y,5.02+y,-.335);
    const panel=(x0,y0,x1,y1)=>m.quad(at(x0,y0),at(x1,y0),at(x1,y1),at(x0,y1),white);
    const base=sector===1?-.87:-1.10;
    const S=(x,y)=>at(base+x,y);
    m.quad(S(.02,.38),S(.23,.59),S(1.01,.59),S(.99,.35),white);
    m.quad(S(.02,.40),S(.30,.40),S(.30,.09),S(.02,.03),white);
    m.quad(S(.02,.04),S(.27,.16),S(.83,.08),S(.72,-.17),white);
    m.tri(S(.02,.04),S(.72,-.17),S(.20,-.10),white);
    m.quad(S(.70,.06),S(.83,.08),S(1.01,-.08),S(.71,-.17),white);
    m.quad(S(.71,-.16),S(1.01,-.07),S(1.01,-.39),S(.71,-.39),white);
    m.quad(S(.02,-.36),S(1.01,-.36),S(.80,-.59),S(0,-.59),white);
    if(sector===1){
      panel(.52,-.59,.84,.59);
      panel(.335,.27,.52,.50);
    }else{
      panel(.09,.35,.95,.59);
      m.quad(at(.82,.59),at(.95,.59),at(1.10,.44),at(.82,.35),white);
      panel(.82,.02,1.10,.44);
      m.quad(at(.09,-.25),at(.82,.14),at(1.10,.02),at(.39,-.37),white);
      panel(.09,-.59,1.10,-.35);
      m.tri(at(.09,-.25),at(.39,-.37),at(.09,-.37),white);
    }
    paint(s-.13,s+.13,.02-asphaltEdge,asphaltEdge-.02,mark,.013);
    for(const z of [-.32,.23])paint(s+z,s+z+.09,.02-asphaltEdge,asphaltEdge-.02,white,.012);
    illuminate(false);
  }
  timingGate(cuts[0],1);
  timingGate(cuts[1],2);
};
