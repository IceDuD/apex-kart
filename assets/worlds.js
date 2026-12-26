/* Scenic meshes for the three technical circuits. Everything is generated
   once from a fixed seed so the two drivers see the same landmarks. */
window.buildWorld=function buildWorld(m,sim){
  'use strict';
  const {sin,cos,PI,min,max,abs,hypot,floor,sqrt}=Math, TAU=PI*2;
  const {id,length:L,bounds:{minX,maxX,minZ,maxZ}}=sim;
  let seed=8117+id;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const rand=(a,b)=>a+(b-a)*rnd(),one=a=>a[floor(a.length*rnd())];
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,placed=[];
  const rolling=id>=2, branch=[], wall=sim.width/2;
  // The main spline alone misses scenery standing in the new lane.
  // Sample its extension, keeping the same buffer at the outer rail.
  if(sim.shortcut)for(let s=sim.shortcut.start;s<=sim.shortcut.end;s+=1.5){
    const {side,outer}=sim.shortcutAt(s);
    branch.push(sim.at(s,side*(outer-wall)));
  }
  const box=(...args)=>m.box(...args);
  const light=(fn)=>{m.kind=7;fn();m.kind=0};
  // Placement tests check every portion of the road, including the far side
  // of a tight hairpin. The extra 2.8m beyond the shoulder is for signage.
  function clearance(x,z){
    let d=1e9;
    for(let i=0;i<sim.track.length;i+=2){
      const p=sim.track[i];
      d=min(d,(x-p.x)**2+(z-p.z)**2);
    }
    for(const p of branch)d=min(d,(x-p.x)**2+(z-p.z)**2);
    return sqrt(d)-(wall+3.8);
  }
  function claim(x,z,r,spacing=1){
    if(clearance(x,z)<r)return false;
    for(const p of placed)if((x-p.x)**2+(z-p.z)**2<((r+p.r)*spacing)**2)return false;
    placed.push({x,z,r});
    return true;
  }
  const sample=(s,d)=>sim.at((s+L)%L,d);
  function frame(x,z,a){
    const c=cos(a),b=sin(a);
    const P=(u,y,t)=>[x+c*u+b*t,y,z+c*t-b*u];
    P.box=(u,y,t,w,h,d,col,rx=0,rz=0)=>box(...P(u,y,t),w,h,d,col,rx,a,rz);
    return P;
  }
  function station(s){const p=sample(s,0);return frame(p.x,p.z,p.angle)}
  // Shared faceted profiles. Each new ring gives the height, radius and tint
  // of the band below it, with optional lateral shift and broken top edge.
  function form(x,z,r,rows,n,rough=.1,aspect=1){
    const phase=rand(0,TAU);
    const points=Array.from({length:n},(_,i)=>{
      const a=phase+TAU*i/n,t=rand(1-rough,1);
      return [cos(a)*r*t,sin(a)*r*t*aspect,rand(-1,1)];
    });
    let last;
    for(const [h,k,c,dx=0,dz=0,noise=0] of rows){
      const row=points.map(p=>[x+dx+p[0]*k,h+p[2]*noise,z+dz+p[1]*k]);
      if(last)for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(k)m.quad(last[i],row[i],row[j],last[j],c);
        else m.tri(last[i],row[i],last[j],c);
      }
      last=row;
    }
  }
  function ground(base,tones){
    m.kind=0;
    const far=rolling?-20:-.24;
    m.quad([cx-780,far,cz-780],[cx-780,far,cz+780],[cx+780,far,cz+780],[cx+780,far,cz-780],base);
    if(!tones)return;
    // Subdivide the near ground so its interpolated height cannot poke
    // through the road at a crest. A distant skirt meets the horizon.
    const step=rolling?8:19,y=rolling?-.40:-.14;
    for(let x=minX-100;x<maxX+100;x+=step)for(let z=minZ-100;z<maxZ+100;z+=step){
      const a=[x,y,z],b=[x,y,z+step],c=[x+step,y,z+step],d=[x+step,y,z];
      m.tri(a,b,c,one(tones));m.tri(a,c,d,one(tones));
      if(!rolling)continue;
      const skirt=(p,q,dx,dz)=>m.quad(p,q,[q[0]+dx,far,q[2]+dz],[p[0]+dx,far,p[2]+dz],base);
      if(x===minX-100)skirt(a,b,-110,0);
      if(x+step>=maxX+100)skirt(c,d,110,0);
      if(z===minZ-100)skirt(d,a,0,-110);
      if(z+step>=maxZ+100)skirt(b,c,0,110);
    }
  }
  // Low roofs and projecting eaves are shared by the lumber buildings.
  function lodge(p,side,snow){
    const a=p.angle+side*PI/2,P=frame(p.x,p.z,a),B=P.box;
    const wall=one(snow?[0x704334,0x894d30,0x7b4f38]:[0xc48852,0xb7683d,0x9c5031]);
    const trim=snow?0x542d22:0x734528,roof=snow?0xf7fdff:0x883b2b;
    const h=snow?rand(5.4,7.2):rand(3.6,5.7),rise=snow?3.36:1.85;
    B(0,h/2-.29,0,9,h+.58,7,wall);
    B(0,.34,0,9.4,1.21,7.4,snow?0xb4b4bf:0xb0784c);
    for(const sign of [-1,1]){
      m.tri(P(-sign*4.5,h,sign*3.51),P(sign*4.5,h,sign*3.51),P(0,h+rise,sign*3.51),wall);
      B(2.51*sign,h+rise*.5,0,hypot(5.02,rise),snow?.54:.29,8.7,roof,0,-sign*Math.atan2(rise,5.02));
      B(sign*4.25,h*.5,3.56,.19,h,.23,trim);
      for(let floor=0;floor<(snow?2:1);floor++){
        const y=1.86+floor*2.43;
        B(sign*2.53,y,3.54,1.99,1.72,.16,trim);
        if(snow)light(()=>B(sign*2.53,y,3.641,1.59,1.33,.06,0xffcf66));
        else B(sign*2.53,y,3.641,1.59,1.33,.06,0x48312b);
        B(sign*2.53,y,3.69,.095,1.36,.08,trim);
        B(sign*2.53,y,3.7,1.57,.089,.09,trim);
        for(const u of [-1,1])B(sign*4.533,y,u*1.77,.12,1.5,1.38,snow?0xffad4e:0x433c38);
      }
    }
    B(0,1.21,3.6,1.32,2.63,.26,trim);
    B(0,3.07,4.32,9.53,.3,2.5,roof,.13);
    for(const x of [-4.22,-1.31,1.31,4.22])B(x,1.42,5.28,.215,3.29,.215,trim);
    if(snow){
      B(2.19,h+2.86,-1.46,1.08,3.57,1.09,0x905651);
      B(2.19,h+4.61,-1.46,1.35,.39,1.36,roof);
      B(0,h+.65,3.6,1.21,1.33,.25,0xffbd5e);
      B(0,3.84,5.08,9.52,.22,.21,trim);
      for(let j=-6;j<=6;j++)B(j*.71,3.42,5.08,.104,.91,.12,trim);
    }else{
      B(0,h+.28,3.76,8.48,1.68,.26,trim);
      B(0,h+.28,3.91,7.89,1.23,.13,0xfac875);
      for(let j=0;j<10;j++){
        const a=PI*j/5,b=a+PI/5;
        const pt=t=>P(0.49*sin(t)*(j%2?.5:1),h+.28+.49*cos(t)*(j%2?.5:1),4);
        m.tri(P(0,h+.28,4),pt(a),P(.49*sin(b)*(j%2?1:.5),h+.28+.49*cos(b)*(j%2?1:.5),4),0x943d23);
      }
      for(const sign of [-1,1])for(const j of [-.18,.18])B(sign*2.04,h+.28+j,4,2.18,.126,.083,0x98361d);
    }
  }

  function canyon(){
    ground(0xeaa564,[0xefae62,0xf8bb75,0xf3b26b,0xf4ba77,0xf4ae67]);
    const strata=[0xb04727,0xb7502c,0xce562a,0xac4025];
    function mesa(x,z,r,h,n=9){
      const c=one(strata),u=rand(-.1,.1)*r;
      const shape=sin(x*.75+z*.35);
      if(shape>.37&&r>8.2){
        // Long, flat caprocks above ochre talus slopes.
        form(x,z,r,[[-.52,1],[h*.21,.94,0xc66a33,0,0,h*.073],
          [h*.37,.78,c,0,0,h*.021],[h*.4,.76,0xea7637,0,0,h*.017],
          [h*.46,.82,0xbb4a21],[h*.72,.78,0xd2602b,u,0,h*.019],
          [h*.78,.76,0xba441e,u],[h*.895,.7,0xa33920,u],
          [h*.966,.77,0xe48032,u],[h,0,0xf69e52,u]],n,.29,rand(.7,1));
        return;
      }
      if(shape<-.52&&r>8.2){
        // Jagged, wind-sculpted spires with low secondary buttresses.
        form(x,z,r,[[-.52,1],[h*.16,.78,0xe78543,0,0,h*.072],
          [h*.32,.62,c,0,0,h*.05],[h*.36,.48,0xee8736,0,0,h*.05],
          [h*.6,.36,0xc24928,u,0,h*.046],[h*.62,.28,0xff9140,u,0,h*.046],
          [h*.89,.21,c,u*1.8],[h*.985,.18,0xb14125,u*1.8],[h,0,0xf59a4b,u*1.8]],n,.29,rand(.7,1));
        const saved=seed;
        for(const side of [-1,1]){
          const k=h*rand(.31,.76);
          form(x+r*.48*side,z+r*.17*side,.38*r,[[-.38,1],[.42*k,.81,c],
            [k*.48,.78,0xe68138],[k*.93,.51,0xba4724],[k,0,0xe88340]],7,.18);
        }
        seed=saved;
        return;
      }
      form(x,z,r,[
        [-.52,1],[h*.17,.77,0xdd7841,0,0,.04*h],
        [h*.3,.66,0xc75a2d,0,0,.028*h],[h*.37,.66,0xf28c45,0,0,h*.017],
        [h*.49,.54,c],[h*.61,.53,c,u,0,.026*h],[h*.655,.47,0xe78642,u],
        [h*.89,.45,c,u],[h*.916,.49,0x8c3922,u],
        [h*.98,.48,0xd4652b,u],[h,0,0xf4984a,u]
      ],n,.29,rand(.7,1));
    }
    function span(s){
      const P=station(s),low=[-18,-14,-11,-8,-5,0,4,8,11,14,18];
      const sill=[-.5,-.5,5.8,8.9,10.1,10.8,10.4,9.2,5.2,-.5,-.5];
      const cap=[16,18,18.7,17.4,16.3,15.1,16.4,17.5,18.9,19.1,16];
      for(const sign of [-1,1]){
        const p=sample(s,sign*19.1);
        placed.push({...p,r:8});
        mesa(p.x,p.z,8,rand(23,29));
        const R=(i,j)=>P(low[i],[sill[i],cap[i]-3,cap[i]-1.88,cap[i]][j],sign*[2.45,2.74,2.97,2.69][j]);
        for(let i=1;i<low.length;i++)for(let j=1;j<4;j++)
          m.quad(R(i-1,j-1),R(i,j-1),R(i,j),R(i-1,j),[0,0xb94a26,0xe88040,0xc96131][j]);
      }
      for(let i=1;i<low.length;i++)for(const [heights,r,c] of [[sill,2.45,0x8e341d],[cap,2.69,0xf4a559]]){
        const T=(j,d)=>P(low[j],heights[j],d*r);
        m.quad(T(i,1),T(i,-1),T(i-1,-1),T(i-1,1),c);
      }
    }
    span(30);span(770);
    for(let j=0;j<33;j++){
      const a=j*TAU/33,r=rand(254,353);
      mesa(cx+r*sin(a),cz+r*cos(a),rand(27,61),rand(34,100));
    }
    function cactus(x,z,h){
      const P=frame(x,z,rand(0,PI)),green=one([0x4b8b42,0x41884a,0x69933a,0x477942]);
      const arm=(a,b,r)=>m.tube(P(a[0]*h,a[1]*h,0),P(b[0]*h,b[1]*h,0),h*r,green,7,h*r*.88);
      arm([0,-.18],[0,1],.078);
      for(const i of [-1,1]){
        const t=rand(.3,.62);
        arm([0,t],[i*.201,t+.045],.052);
        arm([i*.195,t],[i*.215,t+.28],.054);
      }
      if(h>3.8)form(x,z,.18,[[h,.9],[h+.22,0,0xf44224]],6);
    }
    function tower(s,d){
      const p=sample(s,d),P=frame(p.x,p.z,p.angle);
      if(!claim(p.x,p.z,4.76))return;
      for(const side of [-1,1])for(const q of [-1,1]){
        P.box(side*2,3.6,q*2,.45,8,.45,0x633a27);
        m.tube(P(2*side,0,q*2),P(-2*side,6.86,q*2),.152,0x80513a,4);
        m.tube(P(2*side,0,q*2),P(2*side,6.86,-q*2),.152,0x80513a,4);
      }
      const x=p.x,z=p.z;
      form(x,z,3.38,[[7,.92],[7.42,.92,0x583326],[7.45,.85,0xba905b],[8.19,.85,0xaf6838],
        [8.55,.85,0x533627],[11.64,.85,0xdc8e55],[12,.85,0x513c37],[12.72,.85,0xb87246],
        [12.79,1,0x802c25],[14.55,0,0xaa3a2b]],14,0);
    }
    tower(70,16);tower(393,-15);tower(1027,16);
    for(const [s,side] of [[157,-1],[575,1],[974,-1],[1200,1]]){
      for(let j=0;j<4;j++){
        const p=sample(s+j*17,side*19);
        if(claim(p.x,p.z,7.6))lodge(p,side,false);
      }
    }
    for(const side of [-1,1])for(let s=0;s<L;s+=rand(16,28)){
      const p=sample(s,side*rand(20,32)),r=min(clearance(p.x,p.z)-.1,rand(9,19));
      if(r>6.5&&claim(p.x,p.z,r,.91))mesa(p.x,p.z,r,rand(14,43),8);
    }
    for(let i=0;i<145;i++){
      const x=rand(minX-85,maxX+85),z=rand(minZ-85,maxZ+85),r=rand(13,32);
      if(claim(x,z,r,.74))mesa(x,z,r,rand(26,81));
    }
    for(let i=0;i<180;i++){
      const q=sample(rand(0,L),(i%2?1:-1)*rand(12.4,19));
      if(claim(q.x,q.z,1.53))cactus(q.x,q.z,rand(2.3,5.56));
    }
    for(let j=0;j<510;j++){
      const q=sample(rand(0,L),(j%2?1:-1)*rand(12.4,25)),r=rand(.44,2.31);
      if(!claim(q.x,q.z,r,.8))continue;
      if(j%3){
        const h=r*rand(.28,.94);
        form(q.x,q.z,r,[[-.38,1],[h*.52,.78,one(strata)],[h,0,0xdb783b]],6,.27);
      }else{
        for(let i=0;i<10;i++){
          const a=TAU*i/10;
          const point=(t,y,u)=>[q.x+t*cos(a)+u*sin(a),y,q.z+t*sin(a)-u*cos(a)];
          m.tri(point(0,-.21,-.21),point(0,-.21,.21),point(r*rand(.27,.64),rand(.19,.86),0),one([0xbabb48,0x909539,0xdcb52e]));
        }
      }
    }
  }
  function alpine(){
    const snow=0xf9fdff,ice=0xbedaf3,slate=0x62728e,timber=0x704739;
    ground(0xe3edff,[0xf3f9ff,0xe9f5ff,0xe3f2ff,0xeef6ff,0xe3efff]);
    function peak(x,z,r,h){
      const a=r*rand(-.17,.17),b=r*rand(-.12,.12);
      const dark=one([0x6a7793,0x6e87a3,0x566784]),mid=one([0x96adc2,0x879cb5,0x8798ae]);
      form(x,z,r,[[-1,1],[.23*h,.76,mid,a*.3,b*.3,h*.09],[.39*h,.58,dark,a*.58,b*.58,h*.06],
        [.61*h,.43,mid,a*.76,b*.76,h*.15],[.72*h,.29,ice,a*.85,b*.85,h*.1],
        [.94*h,.1,0xeafaff,a,b,h*.044],[h,0,snow,a,b]],13,.46);
    }
    for(let j=0;j<38;j++){
      const a=TAU*j/38,r=rand(262,353);
      const x=cx+r*sin(a),z=cz+r*cos(a),w=min(clearance(x,z)-1,rand(56,109));
      if(w>24)peak(x,z,w,rand(69,162));
    }
    function fir(x,z,h,n){
      const r=h*rand(.175,.224);
      const lower=one([0x234447,0x153f46,0x174455,0x1d4a43]),upper=one([0x296562,0x23717b,0x395d6b]);
      const t=(j)=>j*h;
      form(x,z,r,[[-.68,.14],[t(.17),.14,timber],
        [t(.18),1,lower],[t(.29),.85,upper,0,0,t(.047)],[t(.48),.39,ice],
        [t(.41),.84,lower],[t(.49),.72,upper,0,0,t(.045)],[t(.66),.31,snow],
        [t(.61),.60,lower],[t(.69),.46,upper,0,0,t(.04)],[h,0,snow]],n,.12);
    }
    function lift(s,accent){
      const P=station(s),B=P.box,cable=0x263344,steel=0x486077;
      const support=u=>{
        const [x,,z]=P(u,0,0);
        if(!claim(x,z,2.1))return false;
        m.tube(P(u,-.37,0),P(u,14.8,0),.58,steel,10,.36);
        B(u,1.5,0,1.32,3.6,1.32,accent);
        B(u,14.34,0,.62,.66,4.8,steel);
        B(u,14.77,0,.87,.31,4.94,snow);
        for(const v of [-1.7,1.7]){
          m.tube(P(u,12.43,0),P(u,14.36,v),.127,steel,6);
          m.tube(P(u,14.85,v-.12),P(u,14.85,v+.12),.49,cable,10);
        }
        return true;
      };
      const piers=[];
      for(const u of [-16.3,16.3,-55,55,-101,101,-153,153])if(support(u))piers.push(u);
      piers.sort((a,b)=>a-b);
      const car=(u,y,v)=>{
        m.tube(P(u,y,v),P(u,y-1.78,v),.086,cable,6);
        B(u,y-1.65,v,2.1,.33,1.8,snow);
        B(u,y-1.88,v,2.36,.37,1.98,accent);
        B(u,y-2.71,v,2.24,1.33,1.91,0x183f60);
        B(u,y-3.66,v,2.41,.69,2.08,accent);
        B(u,y-3.99,v,2.22,.22,1.88,0x1c3049);
        for(const du of [-1.1,0,1.1])B(u+du,y-2.66,v,.087,1.45,1.987,accent);
        B(u,y-3.57,v,2.44,.11,2.1,snow);
      };
      for(let j=1;j<piers.length;j++){
        const a=piers[j-1],b=piers[j],sag=min((b-a)*.024,2.2);
        const H=t=>15.31-sin(t*PI)*sag;
        for(const sign of [-1,1]){
          const v=sign*1.7,Q=t=>P(a+(b-a)*t,H(t),v);
          for(let i=0;i<7;i++)m.tube(Q(i/7),Q((i+1)/7),.064,cable,4);
          const t=sign>0?.38:.71;
          car(a+(b-a)*t,H(t),v);
        }
      }
    }
    const marker=s=>s*L/1538;
    lift(marker(38),0xf22526);lift(marker(445),0xff6320);lift(marker(934),0xe62c4d);
    // Clock tower in each of the two villages, with dark cones and snow caps.
    function clock(s,d){
      const p=sample(s,d);
      if(!claim(p.x,p.z,4.2))return;
      const P=frame(p.x,p.z,p.angle),B=P.box;
      B(0,6.25,0,4.81,13.11,4.81,0xffe7c7);
      B(0,10.09,0,5.08,.4,5.08,timber); B(0,13.27,0,5.25,1.1,5.25,timber);
      B(0,13.86,0,5.95,.46,5.95,snow);
      m.tube(P(0,14,0),P(0,21.9,0),3.76,0x325571,8,.12);
      m.tube(P(0,17.1,0),P(0,22.1,0),2.48,snow,8,.12);
      m.tube(P(0,21,0),P(0,23.9,0),.087,timber,5);
      for(let i=0;i<4;i++){
        const Q=frame(p.x,p.z,p.angle+i*PI/2);
        m.tube(Q(0,11.68,2.39),Q(0,11.68,2.53),1.17,timber,14);
        m.tube(Q(0,11.68,2.54),Q(0,11.68,2.61),1.016,0xfffbe8,14);
        Q.box(-.24,11.99,2.66,.133,.85,.08,0x342733,0,.66);
        Q.box(.28,11.87,2.67,.154,.78,.08,0x342733,0,-.91);
        for(const y of [2.53,6.58])for(const x of [-1.02,1.02]){
          Q.box(x,y,2.46,.93,2.55,.14,timber);
          light(()=>Q.box(x,y,2.56,.69,2.23,.11,0xffc552));
        }
      }
    }
    clock(marker(108),17);clock(marker(671),-18);clock(marker(1320),18);
    for(const [s,side] of [[11,-1],[49,1],[228,-1],[381,1],[595,1],[698,-1],[959,1],[1170,-1],[1308,1],[1441,1]]){
      for(let j=0;j<4;j++){
        const p=sample(marker(s)+j*18,side*rand(19,22));
        if(claim(p.x,p.z,7.69))lodge(p,side,true);
      }
    }
    for(let j=0;j<215;j++){
      const x=rand(minX-67,maxX+67),z=rand(minZ-67,maxZ+67),r=rand(10.3,32);
      if(claim(x,z,1.46*r,.70))peak(x,z,r,r*rand(.92,1.85));
    }
    // A mixed height forest alternates with small snow banks and blue ice.
    for(let j=0;j<736;j++){
      const q=sample(rand(0,L),(j%2?1:-1)*rand(13.1,46));
      const h=rand(4.2,15.76);
      if(claim(q.x,q.z,h*.225,1.04))fir(q.x,q.z,h,j%3?5:6);
    }
    for(let i=0;i<590;i++){
      const q=sample(rand(0,L),(i%2?1:-1)*rand(12,28)),r=rand(.72,4.83),h=r*rand(.27,.92);
      if(!claim(q.x,q.z,r,.83))continue;
      form(q.x,q.z,r,[[-.46,1],[h*.53,.81,i%5?ice:slate,0,0,.15*h],[h*.88,.49,snow],[h,0,snow]],7,.21);
    }
  }
  function city(){
    const ink=0x101331,steel=0x374366,cyan=0x27e5ff,pink=0xff3ea7,purple=0x974eff,gold=0xffb84b;
    const palette=[cyan,pink,purple,0x4e8aff,0x36ffc7,0x8266ff,0xff5e77];
    ground(0x191d40,[0x242743,0x292e51,0x29274b,0x251e43]);
    const marker=s=>s*L/1440;
    // Illuminated porticoes are confined to the straights. Their chamfered
    // sections leave the whole road width and 7.3 metres of vertical space.
    function portal(s,color){
      const P=station(s), post=wall+5.2;
      for(const side of [-1,1]){
        const [x,,z]=P(post*side,0,0);
        if(clearance(x,z)<1.1)return;
      }
      const ring=[[-post,-.41],[-post,5.5],[2.6-post,8.25],[post-2.6,8.25],[post,5.5],[post,-.41]];
      for(const sign of [-1,1]){
        const [x,,z]=P(sign*post,0,0);
        placed.push({x,z,r:.91});
        P.box(sign*post,.69,0,1.65,1.96,1.54,steel);
      }
      for(let i=1;i<ring.length;i++){
        const [a,b]=ring[i-1],[u,v]=ring[i];
        const x=(a+u)/2,y=(b+v)/2,w=hypot(a-u,b-v),r=Math.atan2(v-b,u-a);
        P.box(x,y,0,w+.36,.77,.96,steel,0,r);
        light(()=>{
          P.box(x,y,-.52,w+.08,.23,.11,color,0,r);
          P.box(x+sin(r)*.41,y-cos(r)*.41,0,w,.07,.85,0x5364da,0,r);
        });
      }
    }
    for(let i=0;i<6;i++)portal(marker(160+i*13),i<2?cyan:i<4?purple:pink);
    for(let i=0;i<4;i++)portal(marker(1374+i*13),i%2?pink:cyan);
    // Suspended high-speed rail. The openings between carriages, bright
    // windows, roof beacons and nose lights are visible from the track.
    function skytrain(near,paint){
      // A neighbouring hairpin or a cut can pass under the viaduct. Move
      // the span a little along the road until all four piers are clear.
      for(let i=0;i<=50;i++){
        const s=near+(i%2?1:-1)*Math.ceil(i/2)*3,P=station(s);
        if(![-41,-14.5,14.5,41].every(u=>{
          const [x,,z]=P(u,0,0);
          return clearance(x,z)>(abs(u)>20?6.9:2.7);
        }))continue;
        const q=sample(s,0),draw=()=>train(P,paint);
        if(m.anchor)m.anchor(q.x,q.z,draw);else draw();
        return;
      }
    }
    function train(P,paint){
      const B=P.box;
      for(const sign of [-1,1]){
        const [x,,z]=P(14.5*sign,0,0);
        placed.push({x,z,r:3.14});
        B(14.5*sign,3,0,2.17,12.49,4.5,steel);
        B(14.5*sign,8.81,0,6.6,1.19,5.7,ink);
        light(()=>B(14.5*sign,4.1,-2.31,.46,8.35,.13,paint));
        const [tx,,tz]=P(41*sign,0,0);
        placed.push({x:tx,z:tz,r:6.9});
        B(41*sign,4.7,0,8.7,23.46,8.57,ink);
        B(41*sign,16.5,0,9.64,.67,9.37,steel);
        light(()=>{
          B(41*sign,16.24,0,9.69,.19,9.4,paint);
          for(let level=0;level<4;level++)
            B(41*sign,1.75+level*2.12,0,8.8,.58,8.68,0x477bdd);
        });
      }
      B(0,10.1,0,83,1.62,5.28,steel);
      B(0,10.99,0,83,.37,4.52,ink);
      light(()=>{
        for(const h of [9.61,10.63])B(0,h,-2.69,82.94,.13,.15,paint);
        for(const z of [-1.84,1.84])B(0,9.28,z,82,.11,.3,0x78aeff);
      });
      for(let j=-2;j<=2;j++){
        const u=j*12.54+2.56;
        B(u,12.72,0,12.19,3.26,3.94,0xbbbde3);
        B(u,12.93,0,12.21,1.62,4.09,ink);
        B(u,14.4,0,8.71,.23,2.78,steel);
        light(()=>{
          B(u,11.75,0,12.2,.28,4.07,paint);
          for(let l=-3;l<=3;l++)B(u+l*1.55,12.97,0,1.26,1.14,4.17,l===3?cyan:0x88b8fa);
        });
      }
    }
    skytrain(marker(603),cyan);skytrain(marker(1020),pink);

    function spire(x,z,h){
      if(!claim(x,z,9.32))return;
      const shaft=0x4c518e;
      form(x,z,8,[[-.31,1],[h*.24,.56,shaft],[h*.59,.35,0x424579],
        [h*.64,1.13,steel],[h*.76,1.13,0x252651],[h*.82,.29,steel],[h,.05,shaft]],16,0);
      light(()=>{
        for(const j of [.649,.673,.734,.751])m.tube([x,j*h,z],[x,(j+.009)*h,z],9.18,j<.70?cyan:pink,18);
        m.tube([x,.83*h,z],[x,h,z],.46,0xff499d,7,.18);
        for(let j=0;j<8;j++){
          const c=cos(j*PI/4),s=sin(j*PI/4);
          m.tube([x+c*4.64,h*.24,z+s*4.64],[x+c*2.95,h*.587,z+s*2.95],.126,j%2?cyan:purple,4);
        }
      });
    }
    spire(18,76,83);spire(113,-44,98);spire(291,91,128);spire(-89,-98,112);

    function billboard(s,d,theme){
      if(sim.shortcut && d*sim.shortcut.side>0 && abs(s-sim.shortcut.start)<22)return;
      const p=sample(s,d);
      if(!claim(p.x,p.z,6.25))return;
      const P=frame(p.x,p.z,p.angle+Math.sign(d)*2.42),B=P.box;
      const c=theme?pink:cyan,alt=theme?gold:purple;
      for(const sign of [-1,1])B(sign*3.21,1.64,0,.43,4.3,.54,steel);
      B(0,6.13,0,12.36,6.73,.61,steel);
      B(0,6.13,.32,12.08,6.47,.22,ink);
      light(()=>{
        for(const sign of [-1,1]){
          B(0,6.13+sign*3.16,.47,12.06,.117,.093,c);
          B(sign*5.98,6.13,.47,.134,6.27,.092,alt);
        }
        const block=(a,b,u,v,col,off=0)=>m.quad(P(a,b,.49+off),P(u,b,.49+off),P(u,v,.49+off),P(a,v,.49+off),col);
        if(theme){
          // A striped setting sun and a cut-paper mountain silhouette.
          for(let j=0;j<13;j++){
            const y=(j-6)*.394,w=sqrt(2.57**2-y*y);
            block(-w,6.11+y-.17,w,6.11+y+.17,j<5?pink:j<9?0xff7252:gold);
          }
          for(const sign of [1,-1]){
            m.tri(P(sign*5.75,3.28,.596),P(sign*4.3,7.10,.596),P(sign*.19,3.35,.596),0x3d1865);
            for(let j=0;j<4;j++){
              const y=4.08+.46*j;
              block(sign*3.4,y,sign*5.77,y+.065,0xc43bff,.14);
            }
          }
        }else{
          // Abstract racing mark on a two-tone electric-blue panel.
          for(let i=-2;i<=2;i++){
            const x=i*1.99;
            m.quad(P(x-1.79,4.3,.51),P(x-.57,4.3,.51),P(x+1.79,8,.51),P(x+.57,8,.51),i===0?0xcafcff:abs(i)===1?cyan:purple);
          }
          for(let i=0;i<12;i++)block(-5.68+i*.95,3.58,-5.03+i*.95,3.76,i%2?0x678bff:purple);
        }
      });
    }
    for(let i=0;i<29;i++)billboard((i*51+23)%L,i%2?17.8:-17.8,i%3);
    function tower(x,z,w,d,h,a,detail){
      const P=frame(x,z,a),B=P.box;
      const accent=one(palette),base=one([0x1b1d48,0x19244d,0x2a2153,0x202b52,0x2f2e5a]);
      B(0,h/2-.2,0,w,h+.4,d,base);
      if(detail){
        B(0,1.96,0,w+.65,4.63,d+.65,0x252648);
        B(0,4.22,0,w+1.17,.36,d+1.17,0x49548a);
      }
      if(rnd()>.34){
        B(0,h+1.91,0,w*.82,3.76,d*.82,steel);
        B(0,h+4.74,0,w*.61,2.28,d*.58,base);
        light(()=>B(0,h+5.87,0,w*.62,.24,d*.59,accent));
      }
      if(rnd()>.58){
        B(0,h+7,0,.41,15,.41,steel);
        light(()=>B(0,h+14.5,0,.58,.63,.58,pink));
      }
      const style=floor(rnd()*3),rows=min(detail?15:9,max(3,floor((h-5)/3.33)));
      const pane=one([[0x376aab,0x548dd2,0x5864c4,0xadeaff],[0x515396,0x5650b1,0x944dc9,0xd78cff],[0x354d98,0x5c70b1,0x448cc7,0xffc67b]]);
      light(()=>{
        if(detail)B(0,4.32,0,w+1.21,.12,d+1.21,accent);
        B(0,h-.45,0,w+.16,.44,d+.16,accent);
        for(let side=0;side<4;side++){
          const Q=frame(x,z,a+side*PI/2),width=side%2?d:w,depth=(side%2?w:d)*.5+.043;
          const face=(l,b,r,t,c,offset=0)=>{
            const z=depth+offset;
            m.quad(Q(l,b,z),Q(r,b,z),Q(r,t,z),Q(l,t,z),c);
          };
          const half=width*.441;
          if(style!==1)face(-width*.5,3.9,-width*.47,h-.44,accent,.06);
          if(detail){
            for(let u=0;u<4;u++)face(-half+u*.5*half,.46,-half+(u*.5+.414)*half,3.72,one(pane),.35);
          }
          for(let i=0;i<rows;i++){
            const y=5.34+i*(h-6)/rows,bh=style===0?.61:1.06;
            const t=rnd(),color=t<.12?pane[3]:t<.61?pane[0]:t<.86?pane[1]:pane[2];
            if(style===0||!detail){
              face(-half,y,half,y+bh,color);
              continue;
            }
            for(let k=0;k<3;k++)if(rnd()<.76){
              const left=-half+k*(2*half/3);
              face(left,y,left+half*.55,y+bh,k%2?one(pane):color);
            }
          }
        }
      });
    }
    for(const side of [-1,1])for(let s=-19;s<L;s+=rand(13,19)){
      const w=rand(8.9,13.64),d=rand(9.08,14);
      const p=sample(s,side*rand(21.9,26));
      if(claim(p.x,p.z,hypot(w,d)*.5+.93,.81))
        tower(p.x,p.z,w,d,rand(17,60),p.angle,true);
    }
    for(let j=0;j<650;j++){
      const x=rand(minX-115,maxX+115),z=rand(minZ-115,maxZ+115),w=rand(13,27),d=rand(13,26);
      if(claim(x,z,hypot(w,d)*.5+.78,.79))
        tower(x,z,w,d,rand(32,119),0,false);
    }
    // Orderly twin lamp rows provide a high-frequency speed cue along rails.
    for(let i=0;i<132;i++){
      const side=i%2?1:-1,p=sample(floor(i/2)*L/66+9,side*(wall+4.62));
      if(!claim(p.x,p.z,.55,.88))continue;
      const P=frame(p.x,p.z,p.angle),c=side<0?cyan:pink;
      P.box(0,3.16,0,.22,6.91,.24,steel);
      P.box(0,.44,0,.53,1.4,.53,ink);
      P.box(side*.92,6.56,0,2.24,.25,.46,steel,0,side*.22);
      light(()=>{
        P.box(side*.93,6.43,0,2.11,.13,.461,c,0,side*.22);
        P.box(0,3.54,-.14,.131,4.65,.078,c);
        P.box(0,1.1,0,.54,.13,.54,c);
      });
    }
  }
  if(id===1)canyon();
  if(id===2)alpine();
  if(id===3)city();
  m.kind=0;
};
