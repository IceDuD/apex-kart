// All motion uses elapsed seconds. The film survives viewport changes without
// restarting and the five lamps share their cue times with launch-sound.js.
(() => {
 'use strict';
 const sat=x=>Math.min(1,Math.max(0,x));
 const mix=(a,b,v)=>a+(b-a)*v;
 const smooth=(a,b,t)=>{const x=sat((t-a)/(b-a));return x*x*(3-2*x)};
 const pulse=(t,w)=>Math.exp(-t*t/(w*w));
 const frac=n=>n-Math.floor(n);
 const hash=n=>frac(Math.sin(n*45.731+3)*41392.321);
 const tint=(a,b,v)=>'#'+[1,3,5].map(i=>Math.round(mix(parseInt(a.slice(i,i+2),16),
  parseInt(b.slice(i,i+2),16),v)).toString(16).padStart(2,'0')).join('');
 const glyphs=[[0,0],[1,0],[2,0],[3,0],[4,606],[0,756],[5,626],[6,627]];
 const lamps=[2.12,2.48,2.84,3.20,3.56];

 globalThis.drawKartIntro=function drawKartIntro(c,width,height,elapsed,paths){
  // Retain the original cue sheet at half speed. Elapsed time stays in
  // real seconds for the player, audio offsets and tap-to-skip.
  const t=elapsed*.5,h=864,w=width/height*h,x=w/2,rise=t-3.94;
  // Cubic Bezier timing in seconds. Solve for x so the motion follows
  // the time handles at both 60 and 120 Hz, independent of frame rate.
  function curve(start,end,x1,y1,x2,y2){
   const u=sat((elapsed-start)/(end-start));
   if(u===0||u===1)return u;
   const sample=(v,a,b)=>3*(1-v)*v*((1-v)*a+v*b)+v*v*v;
   let low=0,high=1;
   for(let i=0;i<15;i++){
    const mid=(low+high)*.5;
    if(sample(mid,x1,x2)<u)low=mid;
    else high=mid
   }
   return sample((low+high)*.5,y1,y2)
  }
  const day=.20*smooth(1.75,3.9,t)+.80*smooth(3.73,4.36,t);
  const ignite=pulse(rise-.19,.22),reveal=curve(11.54,12.4,.38,0,.33,1);
  const run=1.43*Math.pow(smooth(3.94,5.48,t),1.45);
  c.save();c.scale(height/h,height/h);
  function gradient(a,b,d,e,stops){
   const g=c.createLinearGradient(a,b,d,e);
   for(const [offset,color] of stops)g.addColorStop(offset,color);
   return g
  }
  function rect(a,b,d,e,ink,alpha=1){
   c.fillStyle=ink;c.globalAlpha=alpha;c.fillRect(a,b,d,e)
  }
  function dot(a,b,r,ink,alpha=1){
   c.globalAlpha=alpha;c.fillStyle=ink;c.beginPath();c.arc(a,b,r,0,2*Math.PI);c.fill()
  }
  function glow(a,b,rx,ry,color,alpha){
   if(alpha<.004)return;
   c.save();c.translate(a,b);c.scale(rx,ry);
   const g=c.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,color);g.addColorStop(.34,color+'82');g.addColorStop(1,color+'00');
   rect(-1,-1,2,2,g,Math.min(alpha,1));c.restore()
  }
  function poly(points,color,alpha,weight=0){
   if(alpha<.002)return;
   c.globalAlpha=Math.min(1,alpha);c.beginPath();c.moveTo(points[0],points[1]);
   for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
   if(weight){c.strokeStyle=color;c.lineWidth=weight;c.stroke()}
   else{c.closePath();c.fillStyle=color;c.fill()}
  }

  // An unbroken colour field. Both ribbons light the space around the type.
  rect(0,0,w,h,gradient(w*.14,0,w*.86,h,[
   [0,tint('#071334','#74bcff',day)],[.44,tint('#0c1030','#e5f6ff',day)],
   [.68,tint('#131332','#f7fbff',day)],[1,tint('#200e32','#bbcafa',day)]]));
  const wake=smooth(0,.85,t),charge=smooth(1.5,3.85,t);
  glow(x*.18,h*.81,w*.65,h*.97,'#075dff',wake*(.54+.16*charge)*(1-day));
  glow(w*.94,h*.1,w*.6,h*.86,'#f51b50',wake*(.29+.21*charge)*(1-day));
  glow(x,406,w*.42,360,'#2763cf',wake*.31*(1-day));
  glow(x*.32,h*.98,w*.55,500,'#59e5ff',charge*.39);
  glow(w*.86,40,w*.55,520,'#ffbfdd',.47*day);
  // Soft, overlapping streaks keep the scene in motion during the five lamps.
  for(const side of [-1,1]){
   const base=side<0?'#49cfff':'#ff7189';
   for(let i=0;i<12;i++){
    const u=frac(hash(i+side*34)+.085*t),dx=(.08+.95*u)*x;
    const a=x+side*dx,b=432+side*((hash(i+41)*.96-.52)*h-dx*.36);
    const len=dx*(.07+.35*hash(i-20));
    const opacity=wake*(1-day)*Math.sin(Math.PI*u)*(.02+.10*charge);
    poly([a,b,a+side*len,b-side*len*.36],base,opacity,1+i%3)
   }
  }
  for(let i=0;i<84;i++){
   const v=hash(i+183),a=x+(hash(i)-.5)*w*(1+t*.034),b=v*h-t*hash(i-31)*6;
   dot(a,b,hash(i+92)*1.52+.5,'#d1f1ff',wake*(1-day)*(.23+.19*Math.sin(i+3*t)))
  }
  // Red and blue racing lines meet at the wordmark, then swing back out.
  for(const s of [-1,1]){
   const ink=s<0?'#0085ff':'#ff1345',core=s<0?'#56f7ff':'#ff9660';
   const p=.5+(t-(s<0?.84:1.24))/1.04;
   if(p<0||p>1.9)continue;
   const track=(v,dy)=>{
    const z=2*v-1;
    return [x-s*x*1.17*z,380-Math.sin(z*3.83)*151-z*133+dy]
   };
   const strength=smooth(.01,.16,p)*(1-smooth(.92,1.65,p));
   for(let j=0;j<9;j++){
    const points=[],tail=p-[.64,.64,.6,.5,.42,.73,.78,.68,.59][j];
    for(let i=0;i<=40;i++){
     const u=i/40;
     points.push(...track(mix(tail,p,u),[0,0,0,0,0,22,-18,47,-38][j]*s*(1-u*u)))
    }
    poly(points,[ink,ink,ink,core,'#ffffff',core,ink,ink,core][j],
     strength*[.055,.12,.48,.98,1,.86,.9,.48,.4][j],[93,45,19,9,3.5,2.7,3,2,1.2][j])
   }
   const [a,b]=track(p,0);
   glow(a,b,340,151,ink,strength);glow(a,b,183,14,core,strength);glow(a,b,49,38,'#fff6ec',strength);
   for(let i=0;i<27;i++){
    const q=frac(hash(i)+p*3),[j,k]=track(p-q*.33,(hash(i+81)-.5)*193*q);
    poly([j,k,j-s*hash(i)*30,k-2],i%3?core:'#ffffff',strength*(1-q),1+hash(i)*2.6)
   }
  }
  // Launch burst streams outward in perspective rather than wiping sideways.
  const rush=smooth(3.93,4.22,t)*(1-.8*smooth(4.55,5.38,t));
  if(rush>0)for(let i=0;i<75;i++){
   const a=i*2.39996,d=frac(hash(i)+run*.84),r=82+1040*d*d;
   const dx=Math.cos(a)*1.36,dy=Math.sin(a),k=r*(1+hash(i+21)*.74);
   poly([x+dx*r,448+dy*r,x+dx*k,448+dy*k],i%3?'#ffffff':'#7cc5ff',rush*(.24+.73*d),.8+6*d*hash(i))
  }
  const impact=pulse(t-1.72,.102);
  glow(x,380,x*.96,297,'#5185ff',impact*.73);
  glow(x,380,x*.68,22,'#f2ffff',impact);
  glow(x,430,x*1.5,625,'#bce7ff',ignite);
  glow(x,480,x,530,'#ffffff',ignite);
  rect(0,0,w,h,'#e1f8ff',day*.18);
  rect(0,0,w,h,'#0c1328',1-smooth(0,.73,t));

  // Move the optical centre from the wordmark to the A in KART.
  // The letter is continuous: both its outline and its counter are tweened
  // into the geometry of the installed 512px icon, not swapped at the cut.
  const mark=smooth(.97,1.67,t);
  if(mark>0){
   // Separate the exit, the horizontal move and the hand-off. Leave KART
   // unobstructed at the optical centre before moving the focus to its A.
   const exit=curve(7.89,8.30,.40,0,.81,.54);
   const align=curve(8.13,8.84,.34,0,.18,1);
   const grow=curve(9.23,10.61,.38,0,.21,1);
   const focus=curve(9.27,10.51,.37,0,.20,1);
   const fade=1-curve(9.40,9.98,.45,0,.66,1);
   const shape=curve(9.65,10.75,.47,0,.20,1);
   const plate=curve(9.81,10.34,.35,0,.34,1);
   const size=Math.min(w*.74,1120)*(.69+.31*mark+.028*pulse(t-1.68,.10)+
    .035*smooth(1.74,3.9,t)+.43*align+.26*grow);
   const sx=size/1192,sy=size/935,mid=378+54*curve(8.01,8.82,.38,0,.18,1);
   const skew=.26794919,anchor=756+72.5+29-52*skew-596;
   const kartAnchor=(606+627+532)/2+29-52*skew-596;
   const wordX=x-sx*mix(kartAnchor*align,anchor,focus),ax=wordX+anchor*sx;
   const dark=curve(7.83,8.17,.30,0,.36,1);
   const solid=smooth(1.24,1.71,t),sweep=(t-1.75)*1550;
   const steel=gradient(0,0,0,110,[[0,tint('#cfe7ff','#243d83',dark)],
    [.31,tint('#ffffff','#152b5e',dark)],[.62,tint('#f2fbff','#0c193e',dark)],[1,tint('#b3daff','#1253ad',dark)]]);
   if(fade>0){
    c.save();c.translate(wordX,mid);c.scale(sx,sy);c.translate(-596,-55);
    c.transform(1,0,-skew,1,29,3);
    for(const [id,offset] of glyphs){
     const apex=offset===0;
     const alpha=apex?1-exit:offset===756?1:fade;
     if(!alpha||(offset===756&&shape>0))continue;
     const spread=apex?-32*exit:(1-fade)*(id===4?-28:offset===756?0:29);
     c.save();c.translate(offset+spread,0);
     const path=paths[id];
     c.globalAlpha=mark*alpha*(1-dark)*.52;c.strokeStyle='#63ddff';c.lineWidth=1.9;c.stroke(path);
     if(solid>.001){
      c.save();c.translate(0,3.6);c.globalAlpha=.57*solid*alpha*(1-dark);c.fillStyle='#002760';c.fill(path,'evenodd');c.restore();
      c.globalAlpha=solid*alpha;c.fillStyle=steel;c.fill(path,'evenodd');
      if(sweep>-210&&sweep<1350){
       const f=sweep-offset;
       c.fillStyle=gradient(f-160,0,f+160,0,[[0,'#ffffff00'],[.46,'#ffffff'],[.54,'#ffffff'],[1,'#ffffff00']]);
       c.fill(path,'evenodd')
      }
     }
     c.restore()
    }
    c.restore()
   }
   if(shape>0){
    const side=424+96*curve(9.78,10.85,.32,0,.21,1)+16*smooth(10.85,11.65,elapsed)
     +660*curve(11.55,12.4,.58,0,.92,.56);
    const unit=side/512;
    if(plate>0){
     // The tile opens behind the growing A. Its two speed stripes draw
     // along the same angle as the original Home Screen artwork.
     const extent=unit*(.72+.28*curve(9.81,10.62,.31,0,.16,1));
     glow(ax,mid+side*.36,side*.8,side*.35,'#416dd6',.42*plate);
     c.save();c.translate(ax,mid);c.scale(extent,extent);c.translate(-256,-256);
     const tile=[];
     for(let j=0;j<80;j++){
      const a=j*Math.PI/40,curve=u=>Math.sign(u)*Math.pow(Math.abs(u),.4);
      tile.push(256+256*curve(Math.cos(a)),256+256*curve(Math.sin(a)))
     }
     poly(tile,gradient(24,0,427,512,[[0,'#253254'],[.50,'#10182e'],[1,'#060712']]),plate);
     const streak=curve(10.03,10.79,.39,0,.16,1);
     // Sample the left edge of the squircle where each stripe starts.
     const edge=v=>256*(1-Math.pow(1-Math.pow(Math.abs(v-256)/256,5),.2));
     function slash(bottom,top,tip,cap,ink){
      const a=edge(bottom),b=edge(top);
      poly([a,bottom,b,top,mix(b,tip[0],streak),mix(top,tip[1],streak),
       mix(a,cap[0],streak),mix(bottom,cap[1],streak)],ink,plate*streak)
     }
     slash(328,272,[185,21],[236,5],'#21326d');
     slash(426,387,[217,90],[248,90],gradient(0,420,233,90,[[0,'#4260ff'],[1,'#52e4ff']]));
     c.restore()
    }
    const from=(u,v)=>[sx*(u-72.5-skew*(v-52)),sy*(v-52)];
    c.save();c.translate(ax,mid);c.beginPath();
    function contour(points){
     for(let j=0;j<points.length;j++){
      const [u,v,i,k]=points[j],[a,b]=from(u,v);
      const px=mix(a,(i-256)*unit,shape),py=mix(b,(k-256)*unit,shape);
      if(j===0)c.moveTo(px,py);else c.lineTo(px,py)
     }
     c.closePath()
    }
    contour([[0,104,100,365],[39,9,246,166],[41.44,5.06,252,158],[44.75,2.25,256,152.5],
     [48.94,.56,259,148.5],[54,0,260,147],[103,0,380,147],[145,104,423,365],
     [104,104,334,365],[98,87,330,330],[46,87,225,330],[39,104,201,365]]);
    contour([[57,60,267.5,272],[88,60,325.8,272],[74,21,314,202]]);
    // A narrow rim keeps the letter readable while the two tones invert.
    const white=smooth(9.945,10.047,elapsed),rim=pulse(elapsed-9.996,.117);
    if(rim>.01){
     c.lineWidth=6*rim;c.globalAlpha=.95*rim;c.strokeStyle='#a2e9ff';c.stroke()
    }
    c.fillStyle=gradient(0,-100,0,100,[[0,tint('#243d83','#ffffff',white)],
     [.62,tint('#0c193e','#ffffff',white)],[1,tint('#1253ad','#ffffff',white)]]);
    c.globalAlpha=1;c.fill();c.restore()
   }
  }

  const rig=smooth(1.68,2.06,t)*(1-smooth(3.94,4.08,t));
  for(let i=0;i<5&&rig>0;i++){
   const a=x+(i-2)*68,b=519,age=t-lamps[i],light=smooth(0,.04,age)*(1-smooth(3.93,3.97,t));
   dot(a,b,22,'#c6e4ff',rig*.6);dot(a,b,20.5,'#0d192c',rig);
   dot(a,b,15,'#364662',rig);
   if(!light)continue;
   const bloom=pulse(age-.053,.065);
   glow(a,b,66+bloom*47,63+bloom*29,'#ff1226',.74*light);
   dot(a,b,17,'#ff1330',light);dot(a,b-2,13,'#ff5141',light);
   dot(a,b-4,10,'#ff9473',light*.8);dot(a,b-6,6,'#ffede3',light*(.73+bloom*.27));
   glow(a,b,92,6,'#ffc696',light*bloom);
  }
  c.globalAlpha=.52*smooth(.62,1.43,t)*(1-smooth(3.8,4.16,t));
  c.font='italic bold 24px Arial';c.fillStyle='#dfe9ff';c.textAlign='center';c.fillText('IceDuD',x,804);
  c.restore();
  return 1-reveal
 };
})();
