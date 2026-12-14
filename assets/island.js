/* The Riviera circuit. Static geometry is batched once, in metres. */
window.buildIsland = function (m, Sim) {
  'use strict';
  const {cos, sin, PI, max, min, abs} = Math, TAU = 2*PI;
  let seed=0x7b714;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const vary=(a,b)=>a+(b-a)*random(), pick=a=>a[Math.floor(random()*a.length)];
  const pos=(s,d,y=0)=>{const p=Sim.at(s,d); return [p.x,y,p.z]};
  const rock=[0xd0ae89,0xebc899,0xd2b495,0xdcbc91,0xf6e1ba];
  const grass=[0x89b735,0xa6c845,0x8fbe39,0x80b342,0x8dba3c];
  const shrub=[0x458239,0x61a535,0x80ac26,0x3c8f36,0x4f9726];
  const stucco=[0xfff7e3,0xffe9c8,0xfff8ed,0xfffbf4,0xffd8a4,0xf8fbf5,0xffe5cf];
  const terracotta=[0xe75b31,0xe14a1f,0xd34c2d,0xf0773e,0xf88540];
  const cream=0xfffae9, red=0xff3729, teal=0x207f8f;
  // Ring profiles run clockwise in plan view. All normals face outwards.
  function profile(x,y,z,rx,rz,rows,n,phase=0,wobble=0){
    let prev;
    const jitter=Array.from({length:n},()=>vary(1-wobble,1+wobble));
    for(const [h,r,color,shift=0] of rows){
      const ring=[];
      for(let i=0;i<n;i++){
        const a=i*TAU/n+phase;
        ring.push([x+cos(a)*rx*r*jitter[i]+shift,y+h,z+sin(a)*rz*r*jitter[i]]);
      }
      if(prev)for(let i=0;i<n;i++){
        const j=(i+1)%n;
        if(!r)m.tri(prev[i],ring[i],prev[j],color);
        else m.quad(prev[i],ring[i],ring[j],prev[j],color);
      }
      prev=ring;
    }
  }
  function crag(x,y,z,r,h,c=pick(rock),grassTop=false){
    profile(x,y,z,r,r*vary(.69,1.19),[
      [-.55*h,1.12], [h*.50,.92,c,r*.12],[h*.89,.58,c,r*.04],
      [h,0,grassTop?pick(grass):c,-r*.06]
    ],7,vary(0,1),.23);
  }
  function pine(x,y,z,h=7){
    const r=h*vary(.105,.16),c=pick([0x326830,0x397531,0x246737,0x396b2c,0x277049]);
    profile(x,y,z,r,r,[[-1,.25],[h*.16,.3,0x7b5b35],[h*.33,1,c],[h*.68,.82,c],[h,0,0x498432,r*.21]],6,.32);
  }
  function bush(x,y,z,r,c=pick(shrub)){
    profile(x,y,z,r,r*.91,[[-r,.7],[.25*r,1,c],[r*.88,.68,c],[r,0,c]],6,random(),.18);
  }
  function palm(x,y,z,h){
    const a=vary(0,TAU),k=h*vary(.08,.24);
    const trunk=t=>[x+cos(a)*k*t*t,y+h*t,z+sin(a)*k*t*t];
    for(let i=0;i<6;i++){
      const t=i/6;
      m.tube(trunk(t),trunk((i+1)/6),(.043-.016*t)*h,i%2?0xa36836:0xb47d46,6,(.035-.014*t)*h);
    }
    const [u,v,w]=trunk(1);
    // Two helices of folded, tapered palm fronds with a sunlit central vein.
    for(let i=0;i<12;i++){
      const theta=i*2.40+a, c=cos(theta),s=sin(theta);
      const l=h*(i<7?.465:.358)*vary(.88,1.12),lift=i<7?.32:.52;
      const green=pick(i<7?[0x3e862d,0x3d8124,0x5c9620]:[0x87bc1c,0x8fc625,0x77b416]);
      const glint=i<7?0x72ac1c:0xa7cf2b;
      let root=[u,v,w],left=root,right=root;
      for(let j=1;j<=4;j++){
        const t=j/4, span=l*.132*sin(t*PI), drop=(i<7?.41:.16)*t*t;
        const tip=[u+c*t*l,v+(lift*sin(t*2.68)-drop)*l,w+s*t*l];
        const L=[tip[0]-s*span,tip[1]-.57*span,tip[2]+c*span];
        const R=[tip[0]+s*span,tip[1]-.49*span,tip[2]-c*span];
        if(j>1){
          m.tri(left,tip,root,green);m.tri(root,tip,right,glint);
        }
        if(j<4){
          m.tri(left,L,tip,green);m.tri(right,tip,R,glint);
          if(j>=2){
            const p=[tip[0]+c*l*.18,tip[1]-l*.16,tip[2]+s*l*.18];
            m.tri(tip,L,[p[0]-s*span,p[1],p[2]+c*span],green);
            m.tri(R,tip,[p[0]+s*span,p[1],p[2]-c*span],green);
          }
        }
        root=tip;left=L;right=R;
      }
    }
    for(let j=-1;j<=1;j++)bush(u+j*.18,v-.22,w+j*.07,.23,0x93622a);
  }

  // Signed centreline distance controls the inland slope. Keep the roadbed flat.
  const centers=Sim.track.filter((_,i)=>!(i%4));
  function field(x,z){
    let nearest=Infinity,s=0;
    for(let i=0;i<centers.length;i++){
      const p=centers[i],d=(p.x-x)**2+(p.z-z)**2;
      if(d<nearest){s=i;nearest=d}
    }
    const p=centers[s],d=(x-p.x)*cos(p.angle)-(z-p.z)*sin(p.angle);
    const slope=.68+.18*sin(s*.083)+.13*sin(x*.137+z*.11);
    const y=-.18+max(0,d-13)*slope*(1+.14*sin(x*.44+z*.09));
    return {x,y,z,d,angle:p.angle};
  }
  const terrain=(x,z)=>{const p=field(x,z);return [x,p.y,z,p.d]};
  let prev;
  for(let x=-5;x<=215;x+=5){
    const col=[];
    for(let z=-155;z<=160;z+=5){
      const p=terrain(x,z),j=col.length;
      if(prev && j && max(p[3],prev[j][3],col[j-1][3],prev[j-1][3])>=1){
        const [a,b,c,d]=[prev[j-1],prev[j],p,col[j-1]];
        const steep=max(a[1],b[1],c[1],d[1])-min(a[1],b[1],c[1],d[1])>5.25;
        const tint=steep?pick(rock):pick(grass);
        m.tri(a.slice(0,3),b.slice(0,3),c.slice(0,3),tint);
        m.tri(a.slice(0,3),c.slice(0,3),d.slice(0,3),tint);
      }
      col.push(p);
    }
    prev=col;
  }
  // A continuously closed shoreline, clear of the racing surface.
  function coast(s){
    const beach=(s<85||s>915||s>430&&s<520||s>690&&s<805);
    const extra=beach?7+2*cos(s*.18):1.6+sin(s*.33);
    return [pos(s,-8,-.13),pos(s,4,-.13),pos(s,10.3,-.11),
      pos(s,10.9+extra,-.48),pos(s,14+extra,-2.3)];
  }
  const first=coast(0);
  prev=first;
  for(let i=1;i<=320;i++){
    const s=i*Sim.length/320,cur=i===320?first:coast(s);
    const sand=(s<85||s>915||s>430&&s<520||s>690&&s<805);
    for(let j=0;j<4;j++){
      const tint=j<2?0xf2d7a6:sand?0xffde9c:pick(rock);
      m.quad(prev[j],prev[j+1],cur[j+1],cur[j],tint);
    }
    if(!sand&&random()<.53){
      const p=Sim.at(s,vary(13,16));
      crag(p.x,-2.07,p.z,vary(1.6,4),vary(1.3,3.9));
    }
    prev=cur;
  }

  // Small whitewashed hillside houses. Local +Z faces the promenade.
  function villa(p,near){
    const {x,z,angle}=p, y=p.y+.38, a=angle-PI/2+vary(-.25,.25),c=cos(a),s=sin(a);
    const w=vary(6.4,10.6),d=vary(5.2,8),floors=random()<.62?2:1,h=floors*3.18;
    const wall=pick(stucco),roof=pick(terracotta),shutter=pick([0x347ea3,0x2a9282,0x15778e,0x2771c6]);
    const P=(u,v,t)=>[x+c*u+s*t,y+v,z+c*t-s*u];
    const B=(u,v,t,b,g,l,col)=>m.box(...P(u,v,t),b,g,l,col,0,a);
    const foundation=near?8:17;
    B(0,-foundation/2,0,w+1.2,foundation,d+1.1,0xe5c69c);
    B(0,h/2,0,w,h,d,wall);
    B(0,h-.12,0,w+.36,.22,d+.36,cream);
    const u=w/2+.48, t=d/2+.38;
    for(const sign of [-1,1]){
      m.tri(P(-sign*u,h,sign*t),P(sign*u,h,sign*t),P(0,h+1.6,sign*t),wall);
      m.quad(P(0,h+1.6,-sign*t),P(0,h+1.6,sign*t),P(sign*u,h,sign*t),P(sign*u,h,-sign*t),roof);
      B(sign*u,h-.05,0,.12,.21,2*t,roof);
    }
    B(-w*.31,h+1,-d*.26,.86,2.26,.84,cream);
    B(-w*.31,h+2.1,-d*.26,1,.24,.98,roof);
    for(let f=0;f<floors;f++){
      const v=1.62+3.18*f;
      for(const j of [-1,0,1]){
        const X=j*w*.302,front=d/2;
        B(X,v,front,1.15,1.83,.09,0x174368);
        if(near){
          for(const sign of [-1,1])B(X+sign*.79,v,front,.39,1.78,.14,shutter);
          B(X,v-.98,front,1.68,.16,.44,cream);
        }
      }
      for(const side of [-1,1])for(const j of [-1,1]){
        B(side*w/2,v,j*d*.217,.11,1.74,1.13,shutter);
      }
    }
    if(near){
      const awning=pick([red,teal,0xffa51c,0x3693ea]);
      for(let j=-4;j<=4;j++)
        m.box(...P(j*w*.099,2.75,d/2+.54),w*.099,.14,1.35,j%2?cream:awning,.28,a);
      if(floors===2)B(0,3.32,d/2+.36,w-.84,.25,.86,0xfff9ed);
      if(random()<.5){
        for(const j of [-1,0,1])bush(...P(.37*w+j*.53,2.4-j*.8,d/2+.12),.93,0xfa4381);
      }
    }
  }
  const lots=[];
  for(const row of [22.5,36.5,51]){
    for(let s=8;s<Sim.length;s+=vary(11,17)){
      const q=Sim.at(s,-row+vary(-1.5,1.5)),p=field(q.x,q.z);
      if(p.d<row-3.8||lots.some(l=>(p.x-l.x)**2+(p.z-l.z)**2<146))continue;
      // Preserve wild headlands between clusters of villas.
      if((s>96&&s<178)||(s>311&&s<398)||(s>562&&s<660)||(s>796&&s<900)){
        crag(p.x,p.y-4,p.z,7,vary(6,13),pick(rock),true);
      }else if(random()<.91) villa(p,row<31);
      else continue;
      lots.push(p);
    }
  }
  for(let i=0;i<360;i++){
    const q=Sim.at(vary(0,Sim.length),-vary(15,61)),p=field(q.x,q.z);
    if(p.d<14 || lots.some(l=>(p.x-l.x)**2+(p.z-l.z)**2<39))continue;
    if(i%4)pine(p.x,p.y-.75,p.z,vary(5,12));
    else crag(p.x,p.y-2,p.z,3,5,pick(shrub));
  }
  for(let s=4;s<Sim.length;s+=vary(4,9)){
    const q=Sim.at(s,-vary(10,13)),r=vary(.77,2.3);
    if(s>304&&s<395||s>562&&s<640||s>809&&s<889){
      if(s%9<4)crag(q.x,-.5,q.z,2.1,r*1.6);
      else pine(q.x,-.5,q.z,3.5*r);
    }else{
      bush(q.x,-.3,q.z,r);
      if(random()<.34)bush(q.x-.33,-.24+r*.76,q.z,.77,pick([0xf33779,0xff6d56,0xff69aa]));
    }
  }
  for(const s of [-67,-48,-27,-10,10,28,48,65,91,152,181,211,251,289,390,419,451,482,500,547,671,703,733,765,793])
    palm(...pos(s,-11.8,-.24),vary(6.7,10.8));
  for(const s of [-46,-23,14,39,73,168,272,326,432,453,505,592,688,719,770,849])
    palm(...pos(s,10.7,-.22),vary(6.8,10.2));

  // Parasols along the sand and a wind-filled fleet outside the circuit.
  function parasol(x,y,z){
    const color=pick([red,0xffa800,0x30bde0,0xff5c2a]);
    m.tube([x,y-.4,z],[x,y+2.3,z],.048,cream,6);
    const rim=j=>[x+1.68*cos(j*PI/6),y+1.94,z+1.68*sin(j*PI/6)];
    for(let j=0;j<12;j++){
      const u=rim(j),v=rim(j+1),c=j%2?color:cream;
      m.tri([x,y+2.58,z],v,u,c);
      m.quad(u,v,[v[0],v[1]-.16,v[2]],[u[0],u[1]-.16,u[2]],c);
    }
  }
  for(const s of [-32,21,29,50,60,66,440,448,462,489,724,732,742,751,789])
    parasol(...pos(s,13.5,-.4));

  function yacht(x,z,a,k){
    const c=cos(a),s=sin(a),P=(u,h,t)=>[x+k*(u*c+t*s),h*k-2,z+k*(t*c-u*s)];
    const accent=pick([0xf44827,0xffa409,0x139feb,0xff6f13,0x09b4ae]);
    m.box(...P(0,.35,0),2.9*k,.96*k,7*k,cream,0,a);
    for(const side of [-1,1]){
      m.tri(P(side*1.45,.83,3.5),P(0,.88,6),P(0,0,3.5),cream);
      m.tri(P(side*1.45,.83,3.5),P(0,0,3.5),P(side*1.45,0,3.5),cream);
      m.box(...P(side*1.45,.28,0),.05*k,.31*k,7*k,accent,0,a);
    }
    m.box(...P(0,.94,-.65),2.14*k,.54*k,3.9*k,teal,0,a);
    m.tube(P(0,1,0),P(0,14,0),.074*k,0x334964,6);
    m.tri(P(0,14,0),P(0,13.2,0),P(0,13.49,-1.7),red);
    for(const side of [-1,1]){
      const h=side>0?10:13,w=side>0?5:-5.1;
      const edge=(t,f)=>P(sin(f*PI)*(1-t)*1.32,1.55+t*h,w*(1-t)*f+side*.1);
      for(let j=0;j<4;j++)for(const [lo,hi,color] of [[0,.68,cream],[.68,.80,accent],[.8,1,cream]]){
        const f=j*.25,g=f+.25;
        if(hi===1)m.tri(edge(lo,f),edge(lo,g),edge(hi,f),color);
        else m.quad(edge(lo,f),edge(lo,g),edge(hi,g),edge(hi,f),color);
      }
    }
  }
  for(const [s,d] of [[-54,44],[36,43],[70,74],[91,48],[149,64],[192,41],[259,56],[289,43],[321,88],[377,38],[474,53],[538,41],[601,78],[658,38],[731,55],[770,36],[808,68],[860,40]]){
    const q=Sim.at(s,d);
    yacht(q.x,q.z,q.angle+.58,vary(.81,1.36));
  }

  // The red lantern is visible from the grid and on the return straight.
  function lighthouse(x,z,k){
    const P=(a,r,h)=>[x+k*r*cos(a),k*h,z+k*r*sin(a)];
    crag(x,-2,z,13*k,4.6*k,0xe7c599,true);
    for(let i=0;i<9;i++){
      const q=P(.7*i,10,-2);
      crag(...q,vary(2,5)*k,vary(2,4)*k,pick(rock),true);
    }
    const rows=[[.4,4.6],[2.9,4.6,0xc7a481],[2.9,3.43,cream],[4.1,3.43,red],[4.1,3.15,cream],
      [8,2.96,cream],[11,2.81,red],[15,2.6,cream],[18,2.45,red],[22,2.24,cream],
      [22.6,3.16,0xef3128],[23,3.16,0xb82524],[23,1.85,cream],[23.6,1.85,red],
      [25.81,1.85,0x1f708c],[25.81,2.18,0xea3825],[26.3,2.18,red],[27.9,0,red]];
    profile(x,0,z,k,k,rows.map(([h,r,c])=>[h*k,r,c]),20);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      m.tube(P(a,2.98,23),P(a,2.98,24.15),.066*k,cream,4);
      m.tube(P(a,2.98,24.15),P(a+PI/6,2.98,24.15),.072*k,cream,4);
      m.tube(P(a,1.84,23.6),P(a,1.84,25.84),.072*k,cream,4);
      if(i%3===0)for(const [h,r] of [[6,3.06],[13,2.7],[20,2.35]])
        m.box(...P(a,r,h),.26*k,1.5*k,.8*k,0x153344,0,-a);
    }
    m.tube(P(0,0,27.7),P(0,0,30.25),.08*k,0x354556,6);
    m.tri(P(0,0,30.25),P(0,0,28.75),P(.37,2.62,29.5),red);
  }
  lighthouse(-9,153,1.13);
  lighthouse(-12,-176,.9);
  // Irregular distant headlands leave open sea around the focal points.
  for(const [x,z,w,h] of [[-190,170,58,41],[113,349,53,31],[340,202,71,46],
    [375,5,66,36],[383,-245,95,77],[75,-394,85,45],[-180,-214,65,53]]){
    for(let j=-3;j<=3;j++){
      const r=w*vary(.37,.75),H=h*(1-abs(j)*.19)*vary(.82,1.23);
      const u=x+j*w*.41,v=z+j*w*.23+vary(-10,10);
      profile(u,-2.28,v,r,r,[[0,1.19],[H*.54,.8,0xd8c79f],[H*.89,.56,0x85ad46],
        [H,0,0x86b742,-r*.15]],9,random(),.37);
    }
  }
  // Striped hot-air balloons above the bay.
  for(const [x,y,z,k,tint] of [[-66,40,156,1,red],[254,56,-141,1.3,0xff9922],[-41,40,-263,1.24,0x237bad]]){
    const ring=(i,h,r)=>[x+k*r*cos(i*PI/8),y+h*k,z+k*r*sin(i*PI/8)];
    const rings=[[0,1.13],[4,3.96],[7,4.55],[9.6,3.85],[11.3,2.2],[11.8,0]];
    for(let i=0;i<16;i++){
      for(let j=1;j<rings.length;j++){
        const a=ring(i,...rings[j-1]),b=ring(i,...rings[j]),c=ring(i+1,...rings[j]),d=ring(i+1,...rings[j-1]);
        if(j===5)m.tri(a,b,d,i%2?tint:cream);
        else m.quad(a,b,c,d,i%2?tint:cream);
      }
      if(i%4===0)m.tube(ring(i,0,1),ring(i,-1.7,.74),k*.05,0x573521,4);
    }
    m.box(x,y-2*k,z,1.35*k,k,1.35*k,0xb67432);
  }
};
