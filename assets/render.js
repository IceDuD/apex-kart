// A small WebGL 2 renderer shared between the studio, tour, replay and race.
(() => {
'use strict';
const {sin,cos,sqrt,hypot,min,max,abs,atan2,PI,exp}=Math;
const wrap=a=>atan2(sin(a),cos(a)), clamp=(x,l,h)=>min(h,max(l,x));
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=hypot(...a)||1;return a.map(v=>v/l)};
const mul=(a,b)=>Float32Array.from({length:16},(_,i)=>{let j=i%4,k=i-j;return a[j]*b[k]+a[j+4]*b[k+1]+a[j+8]*b[k+2]+a[j+12]*b[k+3]});
const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function view(eye,aim,tilt=0){
 const z=norm(sub(eye,aim)), x=norm(cross([sin(tilt),cos(tilt),0],z)), y=cross(z,x);
 return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(eye,x),-dot(eye,y),-dot(eye,z),1]
}
function projection(fov,aspect,n=.09,f=1350){
 const k=1/Math.tan(fov*PI/360);
 return [k/aspect,0,0,0,0,k,0,0,0,0,(f+n)/(n-f),-1,0,0,2*n*f/(n-f),0]
}
function kartPose(sim,k){
 const {x,z,angle}=k,s=sin(angle),c=cos(angle),height=sim.height;
 const y=.004+.035*k.impact,r=k.roll*.77;
 if(sim.id<2){
  const b=cos(r),d=sin(r);
  return [c*b,d,-s*b,0,-c*d,b,s*d,0,s,0,c,0,x,y,z,1];
 }
 // Sample across the wheelbase and track width. Construct an orthonormal
 // chassis frame, then roll it about its pitched longitudinal axis.
 const pitch=atan2(height(x+s*.75,z+c*.75)-height(x-s*.75,z-c*.75),1.5);
 const h=cos(pitch),v=sin(pitch);
 const bank=atan2((height(x+c*.7,z-s*.7)-height(x-c*.7,z+s*.7))*h,1.4);
 const b=cos(bank+r),d=sin(bank+r);
 return [c*b-s*v*d,h*d,-s*b-c*v*d,0,-c*d-s*v*b,h*b,s*d-c*v*b,0,
         s*h,v,c*h,0,x,height(x,z)+y,z,1];
}
const colour=c=>typeof c==='string'?parseInt(c.replace('#',''),16):c;
class Mesh{
 constructor(sim){this.data=new Float32Array(300000);this.size=0;this.kind=0;this.height=sim?.id>=2?sim.height:null}
 // Rigid structures like a railway viaduct use a common foundation height.
 anchor(x,z,build){
  if(!this.height)return build();
  const old=this.base;this.base=this.height(x,z);
  try{return build()}finally{this.base=old}
 }
 lift(p){return [p[0],p[1]+(this.base??this.height(p[0],p[2])),p[2]]}
 v(p,n,c){
  let i=this.size,a=this.data;
  if(i+10>a.length){const old=a;a=this.data=new Float32Array(a.length*2);a.set(old)}
  a[i]=p[0];a[i+1]=p[1];a[i+2]=p[2];a[i+3]=n[0];a[i+4]=n[1];a[i+5]=n[2];
  a[i+6]=((c>>16)&255)/255;a[i+7]=((c>>8)&255)/255;a[i+8]=(c&255)/255;a[i+9]=this.kind;this.size+=10;
 }
 smooth(a,b,c,na,nb,nc,col){col=colour(col);this.v(a,na,col);this.v(b,nb,col);this.v(c,nc,col)}
 tri(a,b,c,col){
  // Bake terrain once so the colour and shadow passes share the same mesh.
  if(this.height){a=this.lift(a);b=this.lift(b);c=this.lift(c)}
  const n=norm(cross(sub(b,a),sub(c,a)));this.smooth(a,b,c,n,n,n,col)
 }
 quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(c,d,a,col)}
 // Positions stay fixed as rubber fades. Reuse both face normals for its lifetime.
 skid(t,col){
  const [,a,b,c,d,n,m]=t;
  this.smooth(a,b,c,n,n,n,col);this.smooth(c,d,a,m,m,m,col)
 }
 box(x,y,z,w,h,d,col,rx=0,ry=0,rz=0){
  const p=Array.from({length:8},(_,i)=>{
   const a=(i&1?.5:-.5)*w,b=(i&2?.5:-.5)*h,e=(i&4?.5:-.5)*d;
   const l=a*cos(rz)-b*sin(rz),k=b*cos(rz)+a*sin(rz),v=k*cos(rx)-e*sin(rx),m=k*sin(rx)+e*cos(rx);
   return [x+l*cos(ry)+m*sin(ry),y+v,z+m*cos(ry)-l*sin(ry)]
  });
  for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])this.quad(p[a],p[b],p[c],p[d],col);
 }
 ball(x,y,z,rx,ry,rz,col,N=20,M=12){
  let last;
  for(let j=0;j<=M;j++){
   const a=PI*(j/M-.5);
   const row=Array.from({length:N},(_,i)=>{
    const u=2*PI*i/N,l=cos(u)*cos(a),b=sin(a),d=sin(u)*cos(a);
    return [[x+rx*l,y+ry*b,z+rz*d],norm([l/rx,b/ry,d/rz])];
   });
   if(last)for(let k=0;k<N;k++){
    const t=(k+1)%N,A=last[k],B=last[t],C=row[t],D=row[k];
    if(j>1)this.smooth(A[0],B[0],C[0],A[1],B[1],C[1],col);
    if(j<M)this.smooth(C[0],D[0],A[0],C[1],D[1],A[1],col)
   }
   last=row;
  }
 }
 tube(a,b,r,col,N=16,r2=r){
  const z=norm(sub(b,a)),x=norm(cross(z,abs(z[1])>.85?[1,0,0]:[0,1,0])),y=cross(x,z);
  let u,v;
  for(let i=0;i<=N;i++){
   const t=i*2*PI/N,n=x.map((l,k)=>l*cos(t)+y[k]*sin(t)),p=a.map((e,k)=>e+n[k]*r),q=b.map((e,k)=>e+n[k]*r2);
   if(i){this.tri(a,u,p,col);this.tri(b,q,v,col);this.quad(u,v,q,p,col)}u=p;v=q
  }
 }
}
const vert=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 colorKind;
uniform mat4 matrix,model;
uniform vec2 motion;
out vec3 point,n;
out vec4 col;
void main(){
 vec3 v=pos,N=normal; col=colorKind;
 if(col.a>4.5 && col.a<6.5){
   bool front=col.a<5.5;
   float r=front?.274:.313;
   vec3 hub=vec3(sign(pos.x)*(front?.698:.673),r,front?.737:-.755);
   float a=motion.x/r,b=front?motion.y:0.;
   mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a)),turn=mat2(cos(b),-sin(b),sin(b),cos(b));
   v-=hub;v.yz=spin*v.yz;v.xz=turn*v.xz;v+=hub;N.yz=spin*N.yz;N.xz=turn*N.xz;col.a=2.;
 }
 vec4 p=model*vec4(v,1.);point=p.xyz;n=mat3(model)*N;gl_Position=matrix*p;
}`;
const frag=(aerial=false)=>`#version 300 es
${aerial?'#define AERIAL':''}
precision highp float;
in vec3 point,n;
in vec4 col;
out vec4 pixel;
uniform vec3 eye;
uniform mat4 sunSpace,model;
uniform highp sampler2DShadow shade;
uniform sampler2D grain;
uniform float time;
uniform vec4 tires[2];
uniform vec2 shadowFade,ground;
uniform vec4 phase;
uniform bool studio;
uniform bool multisampled;
uniform int venue;
float noise(vec2 uv){return texture(grain,uv/256.).x;}
float cloud(vec2 uv){return noise(uv)*.56+noise(uv*2.22)*.26+noise(uv*4.3)*.12+noise(uv*9.2)*.06;}
const vec3 light=vec3(-.4714,.82496,.312);
vec3 heavens(vec3 v){
 float h=max(v.y,0.);
 if(venue==3){
   vec3 a=mix(vec3(.56,.225,.66),vec3(.093,.064,.27),smoothstep(0.,.4,h));
   a=mix(a,vec3(.028,.022,.124),smoothstep(.34,.83,h));
   vec2 sc=v.xz/(.35+h);
   float r=noise(floor(sc*135.)+.5);
   float stars=smoothstep(.977,1.,r)*(1.-smoothstep(.02,.34,length(fract(sc*135.)-.5)));
   vec3 moon=normalize(vec3(-.32,.45,1.));
   return a+.054*cloud(sc*3.)+stars*.76+vec3(.64,.85,1.)*(.23*pow(max(dot(v,moon),.0),140.)+.94*smoothstep(.9984,.9987,dot(v,moon)));
 }
 vec3 air=mix(vec3(.84,.955,1.),vec3(.085,.495,.98),smoothstep(0.,.52,h));
 air=mix(air,vec3(.016,.252,.73),smoothstep(.48,1.,h));
 if(venue==1)air=mix(vec3(1.,.79,.565),mix(vec3(.3,.65,.91),vec3(.075,.34,.75),h),smoothstep(0.,.54,h));
 if(venue==2)air=mix(vec3(.96,.98,1.),vec3(.105,.49,1.),smoothstep(0.,.63,h));
 vec2 sky=v.xz*4./(h+.095)+time*.012;
 float amount=smoothstep(.492,.66,cloud(sky)+.04*noise(sky*14.))*(1.-smoothstep(.2,.74,h));
 air=mix(air,(venue==1?vec3(1.,.889,.716):vec3(.99,1.,1.))-.09*(1.-smoothstep(.43,.63,cloud(sky))),amount);
 float sun=max(0.,dot(v,light));
 return air+vec3(1.,.89,.72)*(.27*pow(sun,16.)+2.*pow(sun,800.));
}
float shadow(){
 vec3 p=(sunSpace*vec4(point,1.)).xyz*.5+.5;
 if(p.x<=0.||p.x>=1.||p.y<=0.||p.y>=1.) return 1.;
 p.z-=.00023;
 vec2 e=vec2(.00015,0.);
 return .25*(texture(shade,p+e.xyy)+texture(shade,p-e.xyy)+texture(shade,p+e.yxy)+texture(shade,p-e.yxy));
}
float kartAO(vec4 t,float h){
 if(point.y-h>(venue>=2?.42:.1))return 1.;
 vec2 v=point.xz-t.xy;
 vec2 s=vec2(v.x*t.z-v.y*t.w,dot(v,t.wz))*vec2(1.,.68);
 return 1.-.92*(1.-smoothstep(.54,1.53,length(s)));
}
#ifdef AERIAL
float sightline(vec4 t,float h){
 if(point.y<=h+1.25)return 1e4;
 vec2 p=eye.xz+(point.xz-eye.xz)*(eye.y-h-.7)/(eye.y-point.y);
 return distance(p,t.xy);
}
#endif
void main(){
 vec3 V=normalize(eye-point);
 float dist=distance(eye,point);
 float coverage=1.;
#ifdef AERIAL
 // Fade layers close to the lens, especially from inside a city block.
 // Widen the clear area around each kart as the camera backs away.
 if(point.y>min(ground.x,ground.y)+1.25 && point.y<eye.y && (col.a<.5 || col.a>6.5)){
   float gap=min(sightline(tires[0],ground.x),sightline(tires[1],ground.y));
   float altitude=max(1.,eye.y-.5*(ground.x+ground.y));
   float depth=.559/((altitude-.7)*gl_FragCoord.w);
   float radius=1.9+max(0.,altitude-12.)*.32;
   coverage=smoothstep(.42,.65,depth)*smoothstep(radius,radius+1.8,gap);
   if(coverage<=0. || (!multisampled && coverage<texelFetch(grain,ivec2(gl_FragCoord.xy)&255,0).r))discard;
 }
#endif
 if(col.a>6.5){
   vec3 c=col.rgb*(1.05+.19*sin(time*2.3+point.y*.42));
   pixel=vec4(mix(c,vec3(.185,.107,.38),smoothstep(55.,320.,dist)),coverage);return;
 }
 if(col.a>3.5){pixel=vec4(heavens(-V),1.);return;}
 if(col.a>2.5){
   vec2 p=point.xz; float ripple=cloud(p*vec2(1.,3.)+time*.6);
   vec3 sea=mix(vec3(.01,.78,.84),vec3(.01,.38,.78),smoothstep(20.,230.,dist));
   sea+=.11*(ripple-.4)+smoothstep(.73,.86,ripple)*.82;
   pixel=vec4(mix(sea,vec3(.86,.962,1.),smoothstep(160.,830.,dist)),1.);return;
 }
 vec3 N=normalize(n); if(dot(N,V)<0.)N=-N;
 vec3 base=col.rgb;
 bool car=col.a>1.5;
 float lam=max(dot(N,light),0.);
 float sh=studio?1.:shadow();
 vec3 lighting=vec3(.58,.64,.75)+.095*N.y+vec3(.48,.435,.344)*lam*sh;
 if(venue==3)lighting=car?vec3(.81,.81,1.)+.32*lam:vec3(.42,.46,.74)+.34*lam*sh;
 if(venue==1)lighting*=vec3(1.085,.99,.902);
 if(venue==2)lighting*=vec3(.94,.99,1.04);
 vec3 color=base*lighting;
 if(car){
   float gloss=smoothstep(.18,.42,max(max(base.r,base.g),base.b));
   vec3 refl=reflect(-V,N);
   float fresnel=pow(1.-max(0.,dot(N,V)),3.);
   vec3 reflection=heavens(refl);
   reflection=mix(vec3(.23,.26,.32),reflection,smoothstep(-.1,.035,refl.y));
   float shine=max(0.,dot(refl,light));
   float localY=venue>=2?point.y-model[3].y:point.y;
   color*=smoothstep(-.52,.75,localY)*.43+.62;
   color+=pow(shine,72.)*.36+pow(shine,650.)*.97;
   color+=reflection*(.047+.093*gloss+fresnel*.36)*smoothstep(.08,.80,localY);
   color+=vec3(.7,.91,1.)*.115*smoothstep(.14,.22,refl.y)*(1.-smoothstep(.25,.32,refl.y))*gloss;
   if(base.r<.13 && base.b>base.r*1.9 && localY>.83) color+=reflection*.24;
   if(phase.a>0.){
     float rim=pow(1.-clamp(dot(N,V),0.,1.),2.);
     color=mix(color,phase.rgb,phase.a*(.24+.83*rim));
     coverage=1.-phase.a*(1.-.53*rim);
   }
 }else if(col.a>.5){
   vec2 uv=point.xz;
   float grit=noise(uv*72.)*.6+noise(uv*9.)*.3+noise(uv*1.82)*.1;
   color+=.14*(grit-.5);
   color+=.14*pow(1.-abs(V.y),6.);
   if(venue==3){
     vec2 surf=uv+reflect(-V,N).xz*4.;
     float flow=noise(surf*vec2(.58,.18))*.64+noise(surf*vec2(.17,.7))*.36;
     vec3 tint=mix(vec3(.065,.52,.94),vec3(.78,.11,.8),.5+.5*sin(.18*uv.x+.09*uv.y));
     color=color*.7+(flow*flow+.17)*tint*.62+grit*.04;
   }
 }
 if(!car)color*=mix(kartAO(tires[0],ground.x),1.,shadowFade.x)*mix(kartAO(tires[1],ground.y),1.,shadowFade.y);
 if(!studio){
   vec3 fog=venue==1?vec3(1.,.786,.58):venue==2?vec3(.885,.946,1.):venue==3?vec3(.20,.116,.40):vec3(.80,.927,1.);
   color=mix(color,fog,1.-exp(-dist*dist*(venue==3?.000024:.000009)));
   if(venue==3&&car)color+=vec3(.40,.055,.60)*pow(1.-max(0.,dot(N,V)),2.)*.4;
 }
 pixel=vec4(color,coverage);
}`;
const ghostF=`#version 300 es
precision highp float;
in vec3 point,n;
in vec4 col;
out vec4 pixel;
uniform vec3 eye;
void main(){
 // The tyre ribbons use the mesh's material slot for their remaining alpha.
 if(col.a<=1.){pixel=col;return;}
 vec3 N=normalize(n),V=normalize(eye-point);
 float rim=pow(max(0.,1.-abs(dot(N,V))),2.);
 float lum=dot(col.rgb,vec3(.45,.36,.19));
 float shade=abs(dot(N,normalize(vec3(-.46,.84,.3))));
 vec3 color=mix(vec3(.015,.32,.56),vec3(.44,1.,1.),clamp(1.22*lum+.24*shade,0.,1.));
 pixel=vec4(color+vec3(.58,.63,.59)*rim,.51+.27*rim);
}`;
// Dilate a cropped depth silhouette, so the helmet, tyres and wing get one
// continuous gold rim without drawing lines across the bodywork or numbers.
const rimV=`#version 300 es
precision highp float;
uniform vec4 box;
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 gl_Position=vec4(box.xy+(2.*uv-1.)*box.zw,0.,1.);
}`;
const rimF=`#version 300 es
precision highp float;
uniform highp sampler2D silhouette;
uniform vec2 radius;
uniform float power;
in vec2 uv;
out vec4 pixel;
void main(){
 if(texture(silhouette,uv).r<1.)discard;
 float core=0.,halo=0.,depth=1.;
 // Stagger the sample radii to soften both the core and the amber halo.
 vec2 ray=vec2(.965926,.258819);
 for(int i=0;i<12;i++){
   float spread=float(i%3)-1.;
   float a=texture(silhouette,uv+ray*radius*(1.+spread*.19)).r;
   float b=texture(silhouette,uv+ray*radius*(2.+spread*.61)).r;
   depth=min(depth,min(a,b));
   core+=1.-step(1.,a);
   halo+=1.-step(1.,b);
   ray=mat2(.866025,.5,-.5,.866025)*ray;
 }
 if(depth>=1.)discard;
 gl_FragDepth=depth;
 vec3 gold=mix(vec3(1.,.52,.015),vec3(1.,.96,.55),min(1.,core*.16));
 pixel=vec4(gold,power*min(1.,.315*core+.067*halo));
}`;
const particlesV=`#version 300 es
precision highp float;
layout(location=0) in vec4 coord;
layout(location=1) in vec4 color;
uniform mat4 matrix;
uniform float size;
out vec4 c;
out float edge;
void main(){gl_Position=matrix*vec4(coord.xyz,1.); gl_PointSize=clamp(size*coord.w/gl_Position.w,1.,210.);c=color;edge=coord.w;}`;
const particlesF=`#version 300 es
precision highp float;
in vec4 c;
in float edge;
uniform bool ribbon;
out vec4 pixel;
void main(){
 if(ribbon){
  float d=abs(edge),core=1.-smoothstep(.04,.29,d);
  pixel=vec4(mix(c.rgb,vec3(.88,.99,1.),core),c.a*(.65*core+.35*(1.-smoothstep(0.,1.,d))));
 }else{
  float d=length(gl_PointCoord-vec2(.5))*2.;
  pixel=vec4(c.rgb,c.a*(1.-smoothstep(.1,1.,d)));
 }
}`;

// Camera-facing ribbons with a soft blue fringe. The wake is reconstructed
// from the two current poses and race timers, including when seeking a replay.
function slipstream(out,particle,eye,scale,sim,c,lead){
 const burst=c.slip>0,charge=clamp((c.draft||0)/sim.draftDuration,0,1);
 if((!burst&&!charge)||c.phased>0||c.finish!=null)return;
 // Use race distance so the blue ribbons follow corners, elevation and lap seams.
 const gap=lead?.progress-c.progress;
 if(!burst&&(!lead||lead.phased>0||lead.finish!=null||lead.slip>0||
    !(gap>=2.8&&gap<=sim.draftRange)||abs(lead.offset-c.offset)>=6.5||
    sim.inBoostLane(c.progress,c.offset)!==sim.inBoostLane(lead.progress,lead.offset)))return;
 const t=burst?clamp(1-c.slip/sim.slipDuration,0,1):charge;
 const power=burst?min(1,.45+6*t,3*(1-t)):min(1,t*8)*(.28+.58*t);
 const steps=burst?12:24;
 const path=[];
 if(!burst)for(let j=0;j<=steps;j++){
  const f=j/steps;
  path.push(sim.at(lead.progress-gap*f,lead.offset+(c.offset-lead.offset)*f))
 }
 for(const side of [-1,1])for(let band=0;band<2;band++){
  let prev,prevL,prevR;
  for(let j=0;j<=steps;j++){
   const f=j/steps,arc=sin(PI*f),anchor=burst?c:path[j],a=anchor.angle;
   const wave=f*2*PI+side*.8+band*2-t*(burst?5:16);
   const spread=burst?.9+f*(.44+band*.7):.66+.63*f+.39*arc+.1*band;
   const lateral=side*(spread+.09*sin(wave)*arc);
   // Anchor the flow to the leader's rear wing and peel around the
   // follower's outside tyres. The burst leaves both exhaust jets clear.
   const along=burst?.49-band*.71-f*(3.6+.36*band):-1.18+.72*f;
   const x=anchor.x+cos(a)*lateral+sin(a)*along;
   const z=anchor.z-sin(a)*lateral+cos(a)*along;
   const y=sim.height(x,z)+.49+.27*band+.12*arc*cos(wave)+.18*(1-f);
   const p=[x,y,z],toEye=sub(eye,p),depth=hypot(...toEye);
   const pulse=.5+.5*cos(1.5*wave);
   const strength=power*arc*(.40+.60*pulse)*clamp((depth-1.6)/2,0,1);
   // Keep the white core readable in the wide two-kart aerial view.
   const width=max(min(.27,3.6*depth/scale),(burst?.17:.122)*(.48+.52*arc)*(band?.64:1));
   const dir=prev?sub(p,prev):[-sin(a),0,-cos(a)];
   const axis=norm(cross(dir,toEye));
   const point=k=>[x+axis[0]*k*width,y+axis[1]*k*width,z+axis[2]*k*width,k,.10,.68,1,strength];
   const l=point(-1),r=point(1);
   if(prev)out.push(...prevL,...prevR,...l,...l,...prevR,...r);
   if(pulse>.91)particle(x,y,z,burst?.21:.125,.58,.92,1,strength*.6);
   prev=p;prevL=l;prevR=r;
  }
 }
}
function compile(gl,v,f){
 function shader(type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  return s
 }
 const p=gl.createProgram();
 gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
  let key=gl.getActiveUniform(p,i).name;u[key.split('[')[0]]=gl.getUniformLocation(p,key)
 }
 return {p,u}
}
// Keep the original triangle order and a single buffer for both passes. On
// touch devices store only the bounds of consecutive runs of static geometry.
const islandBlockVertices=192*3;
function islandBounds(mesh){
 const data=mesh.data,stride=islandBlockVertices*10;
 const boxes=new Float32Array(6*Math.ceil(mesh.size/stride));
 for(let first=0,i=0;first<mesh.size;first+=stride,i+=6){
  let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
  const stop=min(first+stride,mesh.size);
  for(let j=first;j<stop;j+=10){
   x=min(x,data[j]);y=min(y,data[j+1]);z=min(z,data[j+2]);
   X=max(X,data[j]);Y=max(Y,data[j+1]);Z=max(Z,data[j+2]);
  }
  boxes[i]=x;boxes[i+1]=y;boxes[i+2]=z;
  boxes[i+3]=X;boxes[i+4]=Y;boxes[i+5]=Z;
 }
 return boxes;
}
function drawIsland(gl,mesh,m){
 const boxes=mesh.boxes;
 let start=0,end=0;
 block:for(let i=0,v=0;i<boxes.length;i+=6,v+=islandBlockVertices){
  // Each clip plane is row w +/- row x, y or z. Cull only when even the
  // furthest corner is outside, with extra slack for GPU rounding.
  for(let side=0;side<6;side++){
   const row=side>>1,q=side&1?-1:1;
   const a=m[3]+q*m[row],b=m[7]+q*m[row+4],c=m[11]+q*m[row+8],d=m[15]+q*m[row+12];
   const x=boxes[i+(a>0?3:0)],y=boxes[i+(b>0?4:1)],z=boxes[i+(c>0?5:2)];
   if(a*x+b*y+c*z+d<-.5)continue block;
  }
  // Bridge short invisible gaps to avoid issuing many tiny draws.
  if(end===0||v-end>=6*islandBlockVertices){
   if(end>start)gl.drawArrays(gl.TRIANGLES,start,end-start);
   start=v;
  }
  end=min(v+islandBlockVertices,mesh.n);
 }
 if(end>start)gl.drawArrays(gl.TRIANGLES,start,end-start);
}
function tyreMark(time,a,b,c,d){
 return [time,a,b,c,d,norm(cross(sub(b,a),sub(c,a))),norm(cross(sub(d,c),sub(a,c)))];
}
class RaceView {
 constructor(canvas,studio=false,sim=window.Sim){
  const gl=this.gl=canvas.getContext('webgl2',{alpha:studio,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});
  if(!gl){
   const tr=globalThis.kartT||((zh)=>zh);
   throw Error(tr('浏览器未开启 WebGL 2，请启用图形加速后重试。','WebGL 2 is unavailable. Enable graphics acceleration in your browser and try again.'));
  }
  this.studio=studio;
  this.touchStudio=studio&&matchMedia('(pointer:coarse)').matches;
  this.touchRace=!studio&&matchMedia('(pointer:coarse)').matches;
  if(this.touchRace&&typeof ResizeObserver!=='undefined'){
   // HUD text changes every tick. Reading layout after those writes can stall WebGL.
   this.canvasObserver=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    this.raceBox=width&&height?{width,height}:null;
   });
   this.canvasObserver.observe(canvas);
  }
  this.multisampled=gl.getParameter(gl.SAMPLES)>1;
  this.reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  this.main=compile(gl,vert,frag());
  if(!studio){
   this.sun=compile(gl,vert,'#version 300 es\nprecision highp float;void main(){}');
   this.fx=compile(gl,particlesV,particlesF);
   this.fxBuf=gl.createBuffer();
  }
  this.trails=[];this.sparks=[];this.tick=0;this.history=[];this.oldImpact=[0,0];
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  this.karts=[0,1].map(i=>{const m=new Mesh();m.kind=2;buildKart(m,i);return this.upload(m)});
  gl.activeTexture(gl.TEXTURE1);
  const grain=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,grain);
  let seed=17;
  const data=Uint8Array.from({length:256*256},()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>24));
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,data);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  const stamp=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,stamp);
  const res=studio?1:min(gl.getParameter(gl.MAX_TEXTURE_SIZE),matchMedia('(pointer:coarse)').matches?2048:4096);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,res,res,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(let [key,v] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,v);
  this.sunSpace=identity;
  if(!studio){
   this.rim=compile(gl,rimV,rimF);
   this.shadowRes=res;
   const frame=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,stamp,0);
   gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
   this.shadowFrame=frame;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   const env=new Mesh();env.kind=4;env.ball(0,0,0,805,805,805,0xffffff,24,16);
   env.kind=3;env.quad([-800,-2,-800],[800,-2,-800],[800,-2,800],[-800,-2,800],0xffffff);
   this.env=this.upload(env);
  }
  gl.useProgram(this.main.p);
  gl.uniform1i(this.main.u.grain,1);gl.uniform1i(this.main.u.shade,0);gl.uniform1i(this.main.u.studio,+studio);
  gl.uniformMatrix4fv(this.main.u.sunSpace,false,this.sunSpace);
  if(!studio){
   this.marks=new Mesh();this.markBuf=gl.createBuffer();
   this.select(sim);
  }
 }
 select(sim){
  if(sim.id===this.sim?.id)return;
  const gl=this.gl,res=this.shadowRes,m=new Mesh(sim);
  if(!sim.id)buildIsland(m,sim);else buildWorld(m,sim);
  m.kind=0;buildRoad(m,sim);
  const cx=(sim.bounds.minX+sim.bounds.maxX)*.5,scale=sim.id?257:205;
  this.sunSpace=mul([1/scale,0,0,0,0,1/scale,0,0,0,0,-1/370,0,0,0,-1,1],view([cx-165,289,109],[cx,0,0]));
  if(this.island)gl.deleteBuffer(this.island.b);
  this.island=this.upload(m);
  if(this.touchRace)this.island.boxes=islandBounds(m);
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFrame);
  gl.viewport(0,0,res,res);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(this.sun.p);gl.uniformMatrix4fv(this.sun.u.matrix,false,this.sunSpace);
  this.draw(this.island,identity,this.sun);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.useProgram(this.main.p);
  gl.uniform1i(this.main.u.venue,sim.id);
  gl.uniformMatrix4fv(this.main.u.sunSpace,false,this.sunSpace);
  this.sim=sim;this.reset();
 }
 upload(m,buf){
  const gl=this.gl,b=buf||gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.bufferData(gl.ARRAY_BUFFER,m.data.subarray(0,m.size),buf?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
  return {b,n:m.size/10}
 }
 draw(mesh,model,program=this.main,clip){
  const gl=this.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);gl.uniformMatrix4fv(program.u.model,false,model);
  for(let j=0;j<3;j++){gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,j===2?4:3,gl.FLOAT,false,40,j*12)}
  if(clip&&mesh.boxes)drawIsland(gl,mesh,clip);
  else gl.drawArrays(gl.TRIANGLES,0,mesh.n);
 }
 begin(eye,aim,fov,tilt=0,program=this.main,box){
  const {gl}=this,{p,u}=program,can=gl.canvas;
  const w=box?.width??can.clientWidth,h=box?.height??can.clientHeight;
  if(!w||!h)return;
  const budget=this.touchStudio?560000:this.studio?1450000:this.touchDemo?1100000:this.liveBudget||2350000;
  const d=min(this.touchStudio?1.5:this.touchDemo?1.35:this.liveRatio||2,window.devicePixelRatio||1,Math.sqrt(budget/(w*h)));
  if(can.width!==Math.round(w*d)||can.height!==Math.round(h*d)){can.width=Math.round(w*d);can.height=Math.round(h*d)}
  gl.viewport(0,0,can.width,can.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(p);
  const proj=projection(fov,w/h,this.studio?.05:.095);
  this.matrix=mul(proj,view(eye,aim,tilt));this.size=proj[5]*can.height*.5;
  gl.uniformMatrix4fv(u.matrix,false,this.matrix);gl.uniform3fv(u.eye,eye);gl.uniform1f(u.time,this.tick);
 }
 showcase(i,a,h=.27,box){
  const can=this.gl.canvas;
  const dist=max(5.84,6.9*(box?.height??can.clientHeight)/max(1,box?.width??can.clientWidth));
  this.begin([sin(a)*dist*cos(h),.78+sin(h)*dist,cos(a)*dist*cos(h)],[0,.7,0],29,0,this.main,box);
  this.draw(this.karts[i],identity)
 }
 reset(){
  this.sparks=[];this.trails=[];this.history=[];this.yaw=null;this.oldImpact=[0,0];
  this.phasing=[0,0];this.phaseFade=[0,0];
  this.boostMix=0;this.boostRate=0;this.drone=null;this.dualActive=false;
  this.ghostTrails=[];this.lastGhost=null;
  this.liveBudget=this.liveRatio=this.frameWindow=this.slowTime=this.tier=this.slowWindows=0;
 }
 liveFrame(dt){
  if(!this.touchRace)return;
  // One-way steps within a run. Ignore isolated hitches and tab switches.
  // A fresh race resets the budget. Replays and video capture never enter here.
  if(!this.liveBudget){this.liveBudget=1350000;this.liveRatio=1.75}
  if(this.tier>=2||dt<=0||dt>=.115)return;
  this.frameWindow+=dt;
  if(dt>.021)this.slowTime+=dt;
  if(this.frameWindow<1.5)return;
  this.slowWindows=this.slowTime>this.frameWindow*.45?this.slowWindows+1:0;
  this.frameWindow=this.slowTime=0;
  if(this.slowWindows<2)return;
  this.slowWindows=0;this.tier++;
  this.liveBudget=this.tier===1?990000:760000;
  this.liveRatio=this.tier===1?1.5:1.25;
 }
 effects(cars,dt,program,poses,strip,eye){
  const {gl,fx,marks,sim}=this,height=sim.height;
  const rnd=Math.random;
  const points=[];
  const particle=(x,y,z,size,r,g,b,a)=>points.push(x,y,z,size,r,g,b,a);
  this.trails=this.trails.filter(t=>t[0]>this.tick-3.8);
  cars.forEach((c,i)=>{
   const s=sin(c.angle),l=cos(c.angle);
   const pos=(x,z,y)=>{
    if(y!==undefined && sim.id>=2){
     const p=poses[i];
     return [p[12]+x*p[0]+y*p[4]+z*p[8],p[13]+x*p[1]+y*p[5]+z*p[9],p[14]+x*p[2]+y*p[6]+z*p[10]];
    }
    const u=c.x+x*l+z*s,v=c.z-x*s+z*l;
    return [u,y??(height(u,v)+.021),v]
   };
   const slide=abs(c.drift),stress=slide>.2||(c.brake&&hypot(c.vx,c.vz)>10);
   if(dt>0 && c.impact>this.oldImpact[i]+.06){
    for(let j=0;j<c.impact*28+5;j++){
     this.sparks.push({x:c.x+c.hitX,y:height(c.x+c.hitX,c.z+c.hitZ)+.36,z:c.z+c.hitZ,vx:c.vx*.32+(rnd()-.5)*10,vy:rnd()*5.4,vz:c.vz*.32+(rnd()-.5)*10,life:.12+rnd()*.38,hot:true})
    }
   }
   this.oldImpact[i]=c.impact;
   const last=this.history[i];
   // The simulation steps at 60 Hz even on 120/144 Hz panels. Sampling by
   // distance keeps the last real contact until there is a new segment.
   const travel=last?hypot(c.x-last.x,c.z-last.z):Infinity;
   const sample=stress&&dt>0&&travel>=(this.touchRace?1.03:.12);
   const marksNow=sample?{x:c.x,z:c.z,tyres:[]}:null;
   for(const k of [-1,1]){
    if(sample){
     const p=pos(.66*k,-.79),a=pos(.66*k-.095,-.79),b=pos(.66*k+.095,-.79);
     const prev=last?.tyres[marksNow.tyres.length];
     if(prev&&travel<4&&hypot(...sub(prev[0],a))<4.5)this.trails.push(tyreMark(this.tick,prev[0],prev[1],b,a));
     marksNow.tyres.push([a,b]);
     this.sparks.push({x:p[0],y:p[1]+.149,z:p[2],vx:(rnd()-.5)*2,vy:.45+rnd(),vz:(rnd()-.5)*2,life:.45+rnd()*.28})
    }
    if(c.gold>0&&c.boost>0){
     // Drive the longer amber jets from simulation time so they freeze on pause.
     const wave=c.gold*18+k,length=1.73+.1*sin(wave);
     particle(...pos(.18*k,-2.05,.1),1.45,1,.59,.02,.15);
     for(let layer=0;layer<2;layer++)for(let j=0;j<20;j++){
      const t=j/20,q=pos(k*(.155+.05*t)+.019*t*sin(wave+8*t),-1.28-t*length,.36+t*.08);
      if(!layer)particle(...q,.55-t*.36,1,.74-.17*t,.02,.73*(1-t*t));
      else particle(...q,.27-t*.21,1,.99-.18*t,.82-.73*t,.98*(1-t))
     }
    }else if(c.boost>0){
     for(let j=0;j<15;j++){
      const t=j/15,q=pos(k*.155,-1.28-t*(1+rnd()*.64),.36+t*.06);
      particle(...q,.53-t*.24,.1,.66,1,.9-t*.75);
      particle(...q,.24-t*.17,.63,1,1,.94-t*.82)
     }
    }else if(strip[i]){
     // Short mint jets distinguish strip power from regular and gold nitro.
     // Link the pulse to distance so a paused or scrubbed replay stays still.
     const length=1.14+.07*sin(c.progress*.51+k);
     particle(...pos(k*.24,-1.82,.32),.88,.02,1,.66,.19);
     for(let layer=0;layer<2;layer++)for(let j=0;j<14;j++){
      const t=j/14,q=pos(k*(.155+.12*t),-1.28-t*length,.36+.025*t);
      if(!layer)particle(...q,.44-t*.25,.02,1,.61,.73*(1-t*t));
      else particle(...q,.20-t*.15,.84-.55*t,1,.95-.25*t,.92*(1-t))
     }
    }
    if(c.brake)particle(...pos(k*.46,-1.18,.52),.63,1,.015,0,.85)
   }
   if(sample||!stress)this.history[i]=marksNow
  });
  marks.size=0;
  for(const t of this.trails){
   const fade=Math.round(36+min(1,(this.tick-t[0])/3.8)*42);marks.skid(t,fade*0x010101+0x0509)
  }
  if(marks.size)this.draw(this.upload(marks,this.markBuf),identity,program);
  this.sparks=this.sparks.filter(p=>p.life>0);
  for(const p of this.sparks){
   p.life-=dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y=max(height(p.x,p.z)+.06,p.y+p.vy*dt);
   if(p.hot){p.vy-=12*dt;particle(p.x,p.y,p.z,.22,1,.39,.025,.96);particle(p.x,p.y,p.z,.094,1,.95,.58,1)}
   else particle(p.x,p.y,p.z,1.95-p.life*2,.96,.977,1,p.life*.52)
  }
  const ribbons=[];
  if(!this.reducedMotion?.matches){
   for(let i=0;i<cars.length;i++)slipstream(ribbons,particle,eye,this.size,sim,cars[i],cars[1-i]);
  }
  const count=points.length/8;
  if(ribbons.length)points.push(...ribbons);
  if(!points.length)return;
  gl.useProgram(fx.p);gl.bindBuffer(gl.ARRAY_BUFFER,this.fxBuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.DYNAMIC_DRAW);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);
  gl.disableVertexAttribArray(2);
  gl.uniformMatrix4fv(fx.u.matrix,false,this.matrix);gl.uniform1f(fx.u.size,this.size);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  if(count)gl.drawArrays(gl.POINTS,0,count);
  if(ribbons.length){
   gl.uniform1i(fx.u.ribbon,1);
   gl.drawArrays(gl.TRIANGLES,count,ribbons.length/8);
   gl.uniform1i(fx.u.ribbon,0);
  }
  gl.depthMask(true);gl.disable(gl.BLEND);
 }
 ghostSkids(g,program){
  // Project both recorded rear wheels onto the road. Never join a new lap,
  // a seek or an interrupted drift to the previous pair of contact patches.
  const prev=this.lastGhost,life=4.8;
  if(abs(g.drift)>.2){
   const travel=prev?hypot(g.x-prev.x,g.z-prev.z):Infinity;
   if(travel>=(this.touchRace?1.03:.12)){
    const s=sin(g.angle),l=cos(g.angle);
    const wheel=x=>{
     const u=g.x+x*l-.755*s,v=g.z-x*s-.755*l;
     return [u,this.sim.height(u,v)+.026,v]
    };
    const xy=[-.79,-.556,.556,.79].map(wheel);
    if(travel<6.5&&abs(g.progress-prev.progress)<8){
     for(const i of [0,2])this.ghostTrails.push(tyreMark(this.tick,prev.xy[i],prev.xy[i+1],xy[i+1],xy[i]));
    }
    this.lastGhost={x:g.x,z:g.z,progress:g.progress,xy};
   }
  }else this.lastGhost=null;
  if(!this.ghostTrails.length)return;
  const {gl,marks}=this;
  marks.size=0;
  this.ghostTrails=this.ghostTrails.filter(t=>this.tick-t[0]<life);
  for(const t of this.ghostTrails){
   marks.kind=.78*min(1,(life-this.tick+t[0])/2);
   marks.skid(t,0x62f4ff);
  }
  marks.kind=0;
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  this.draw(this.upload(marks,this.markBuf),identity,program);
  gl.depthMask(true);gl.disable(gl.BLEND);
 }
 drawGhost(g,eye){
  const gl=this.gl,program=this.ghostProgram??=compile(gl,vert,ghostF);
  const {p,u}=program,kart=this.karts[0],pose=kartPose(this.sim,g);
  gl.useProgram(p);gl.uniformMatrix4fv(u.matrix,false,this.matrix);gl.uniform3fv(u.eye,eye);
  gl.uniform2f(u.motion,g.progress,-.34*g.steer);
  this.ghostSkids(g,program);
  this.drawTranslucent(kart,pose,program);
 }
 drawTranslucent(kart,pose,program){
  const gl=this.gl;
  // Only blend the front surface. Accumulating alpha from the interior of
  // the helmet, wheels and chassis would turn the kart opaque.
  gl.colorMask(false,false,false,false);
  this.draw(kart,pose,program);
  gl.colorMask(true,true,true,true);gl.depthFunc(gl.EQUAL);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  this.draw(kart,pose,program);
  gl.disable(gl.BLEND);gl.depthFunc(gl.LEQUAL);
 }
 prepareRim(i,k,pose){
  const {gl,rim}=this,{width:w,height:h}=gl.canvas;
  // Project just the eight corners of the kart's bounds. A fixed-size mask
  // retains its detail even when the two-kart drone camera zooms far out.
  const m=mul(this.matrix,pose);
  let l=1,r=-1,b=1,t=-1;
  for(const x of [-.94,.94])for(const y of [-.02,1.7])for(const z of [-1.32,1.32]){
   const d=max(.095,m[3]*x+m[7]*y+m[11]*z+m[15]);
   const u=(m[0]*x+m[4]*y+m[8]*z+m[12])/d,v=(m[1]*x+m[5]*y+m[9]*z+m[13])/d;
   l=min(l,u);r=max(r,u);b=min(b,v);t=max(t,v);
  }
  if(r<=l||t<=b||m[15]<-2)return;
  // Drive the flash entirely from the recorded timer, even on replay seeks.
  const left=clamp(k.slip/this.sim.slipDuration,0,1);
  const flash=this.reducedMotion?.matches?0:max(0,5*left-4);
  const px=max(1.9,h*.0038)*clamp(.68+2.3/max(1,m[15]),.73,1.16)*(1+.32*flash);
  const cx=(l+r)*.5,cy=(b+t)*.5,sx=(r-l)*.5+6*px/w,sy=(t-b)*.5+6*px/h;
  const crop=[1/sx,0,0,0,0,1/sy,0,0,0,0,1,0,-cx/sx,-cy/sy,0,1];
  const res=512;
  if(!rim.frame){
   rim.frame=gl.createFramebuffer();
   gl.bindFramebuffer(gl.FRAMEBUFFER,rim.frame);
   gl.activeTexture(gl.TEXTURE2);
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,res,res);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);
   gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
   gl.activeTexture(gl.TEXTURE0);
  }else gl.bindFramebuffer(gl.FRAMEBUFFER,rim.frame);
  gl.viewport(0,0,res,res);gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(this.sun.p);
  gl.uniformMatrix4fv(this.sun.u.matrix,false,mul(crop,this.matrix));
  gl.uniform2f(this.sun.u.motion,k.progress,-.34*k.steer);
  this.draw(this.karts[i],pose,this.sun);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);
  gl.useProgram(rim.p);gl.uniform1i(rim.u.silhouette,2);
  gl.uniform4f(rim.u.box,cx,cy,sx,sy);gl.uniform2f(rim.u.radius,px/(w*sx),px/(h*sy));
  gl.uniform1f(rim.u.power,min(1,left*6));
  return true;
 }
 drawRim(scene){
  const {gl,rim}=this;
  gl.useProgram(rim.p);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(scene.p);
 }
 aerial(c,other,dt,zoom=1){
  // Check lap progress as well as world distance, so an adjacent hairpin
  // or a lapped opponent cannot unexpectedly take over the camera.
  const dx=other?other.x-c.x:0,dz=other?other.z-c.z:0,ds=other?other.progress-c.progress:0;
  this.dualActive=!!other&&max(hypot(dx,dz),abs(ds))<=(this.dualActive?36:32);
  const pair=+this.dualActive;
  const cam=this.drone??={x:c.x+dx*.5*pair,z:c.z+dz*.5*pair,weight:pair};
  cam.weight+=(pair-cam.weight)*(1-exp(-dt*5));
  const w=cam.weight*.5;
  const progress=c.progress+clamp(ds,-36,36)*w;
  const from=this.sim.at(progress-9),to=this.sim.at(progress+16);
  const heading=atan2(to.x-from.x,to.z-from.z)+.28+.84*w;
  cam.heading??=heading;
  cam.heading+=wrap(heading-cam.heading)*(1-exp(-dt*4.4));
  const move=1-exp(-dt*15),x=clamp(dx,-36,36)*w,z=clamp(dz,-36,36)*w;
  cam.x+=(c.x+x-cam.x)*move;cam.z+=(c.z+z-cam.z)*move;
  const s=sin(cam.heading),l=cos(cam.heading),canvas=this.gl.canvas;
  const aspect=this.raceBox?this.raceBox.width/this.raceBox.height:canvas.clientWidth/max(1,canvas.clientHeight);
  // A 34 degree camera, offset toward the nearer kart to compensate for
  // perspective. Reserve vertical space for the replay controls at both ends.
  const depth=abs(x*s+z*l),side=abs(x*l-z*s);
  const fit=max(2.25*depth+7,(side+2)/(.35*max(.5,aspect))+.5*depth+2);
  const extra=max(0,fit-17);
  cam.extra??=extra;cam.extra+=(extra-cam.extra)*(1-exp(-dt*6));
  const r=29*clamp(1/aspect,1,2)/zoom+cam.extra;
  const bias=.42*depth;
  const height=this.sim.height;
  const y=height(c.x,c.z),dy=other?height(other.x,other.z)-y:0;
  cam.y??=y+dy*w;
  cam.y+=(y+dy*w-cam.y)*move;
  const target=[cam.x-s*bias,cam.y+.7,cam.z-l*bias];
  return {eye:[target[0]-s*r*.829,target[1]+r*.559,target[2]-l*r*.829],target};
 }
 race(state,index,dt,shot=0,ghost=null,zoom=1){
  const {gl}=this,cars=state.cars,c=cars[index];
  const air=shot===5||shot===6;
  if(!air)this.dualActive=false;
  zoom=clamp(zoom,.65,1.65);
  let scene=this.main;
  this.tick+=dt;
  const Sim=this.sim,t=this.tick,road=Sim.at(c.progress+3),speed=hypot(c.vx,c.vz);
  const fade=this.phaseFade;
  cars.forEach((k,i)=>{
   const remaining=k.phased||0;
   if(remaining>this.phasing[i]+.5){
    this.history[i]=null; // Do not connect tire marks across a reset.
    if(i===index)this.yaw=null;
   }
   this.phasing[i]=remaining;
   // A gentle pulse during recovery, fading back to solid over the last 180 ms.
   fade[i]=0;
   if(remaining>0){
    const pulse=this.reducedMotion?.matches ? .48 : .52+.16*cos(remaining*PI*2.5);
    fade[i]=min(1,remaining/.18)*pulse;
   }
  });
  // At a fork, favour the kart's heading as its lane diverges from the
  // centreline. Keep the lens inside the actual outer rail on both paths.
  const wall=Sim.width/2,fork=Sim.shortcutAt(c.progress);
  const branch=fork?clamp((fork.side*c.offset-wall+1.2)/3.4,0,1):0;
  const strip=cars.map(k=>Sim.boostingInLane(k));
  const head=road.angle+wrap(c.angle-road.angle)*(.56+.28*branch);
  if(this.yaw==null||abs(wrap(this.yaw-head))>1.9)this.yaw=head;
  this.yaw+=wrap(head-this.yaw)*(1-exp(-dt*8.6));
  const a=this.yaw,v=min(speed/43,1),shake=c.impact*(strip[index] ? .04 : .11);
  const box=this.raceBox;
  const dist=(box?box.width/box.height:gl.canvas.clientWidth/gl.canvas.clientHeight)<.92?6.6:5.2;
  let eye=[c.x-sin(a)*dist+shake*sin(t*120),2.46+.26*v+shake*sin(t*136),c.z-cos(a)*dist],
  target=[c.x+sin(a)*4,.76+v*.24,c.z+cos(a)*4],fov=57+v*5+(state.section?0:clamp(1.-state.time*.65,0,1)*7);
  // Exact critically damped response. Base the goal on whether the jet is
  // burning, so extending a burst never restarts the camera transition.
  const slip=c.slip>0 ? min(1,c.slip/.22) : 0;
  const goal=this.reducedMotion?.matches ? 0 : max(c.boost>0?1:strip[index]?.64:0,slip*.83);
  const w=10.8, decay=exp(-w*dt), delta=this.boostMix-goal;
  const slope=this.boostRate+w*delta;
  this.boostMix=goal+(delta+slope*dt)*decay;
  this.boostRate=(this.boostRate-w*slope*dt)*decay;
  if(!shot){
   // Keep the chase lens inside the rail when turning away from a wall.
   const behind=Sim.at(c.progress-dist);
   const dx=eye[0]-behind.x,dz=eye[2]-behind.z;
   const side=-dx*cos(behind.angle)+dz*sin(behind.angle);
   const path=Sim.shortcutAt(c.progress-dist);
   const edge=wall-.45;
   const limit=path?path.side*clamp(path.side*side,-edge,path.outer-.45):clamp(side,-edge,edge);
   const correction=limit-side;
   eye[0]-=cos(behind.angle)*correction;eye[2]+=sin(behind.angle)*correction;
  }
  if(!shot&&!state.section&&state.time<1.6){
   const amount=clamp(1-state.time/1.6,0,1);
   target[0]-=amount*c.x*.64;eye[0]-=amount*c.x*.22;
  }
  const height=Sim.height;
  if(!shot){
   eye[1]+=height(eye[0],eye[2]);target[1]+=height(target[0],target[2]);
  }
  if(!shot&&this.boostMix>1e-6){
   // Widen the view of the road, keeping the rear axle at the same apparent
   // scale. Move the eye and aim together along the lens axis to avoid pitch.
   const wide=fov+2.5*this.boostMix;
   const forward=norm(sub(target,eye));
   const axle=[c.x-.755*sin(c.angle),.317,c.z-.755*cos(c.angle)];
   axle[1]+=height(axle[0],axle[2]);
   const depth=dot(sub(axle,eye),forward);
   const push=depth*(1-Math.tan(fov*PI/360)/Math.tan(wide*PI/360));
   for(let j=0;j<3;j++){
    eye[j]+=forward[j]*push;
    target[j]+=forward[j]*push;
   }
   fov=wide;
  }
  if(shot===1){
   // A station advances fewer metres on the inside of a tight turn.
   // Compensate for the smaller radius to keep the front camera clear.
   const bend=branch?wrap(Sim.at(c.progress+6).angle-Sim.at(c.progress).angle)/6:0;
   const ahead=c.progress+6.4/clamp(1+branch*bend*c.offset,.5,1.25);
   const path=Sim.shortcutAt(ahead);
   const edge=wall-2.6;
   const d=path?path.side*clamp(path.side*(c.offset-.7),-edge,path.outer-2.6):clamp(c.offset-.7,-edge,edge);
   const f=Sim.at(ahead,d);
   eye=[f.x,1.1,f.z];target=[c.x,.88,c.z];fov=41;
  }else if(shot===2){
   const f=Sim.at(c.progress-8,4+branch*c.offset);
   eye=[f.x,6.8,f.z];target=[c.x,.1,c.z];fov=48;
  }else if(shot===3){
   const f=Sim.at(c.progress+1,-5.8+branch*c.offset);
   eye=[f.x,1.45,f.z];target=[c.x,.94,c.z];fov=42;
  }else if(shot===4){
   const f=Sim.at(c.progress-19,Sim.id===3?3:Sim.id?8:17);
   // A distant uphill target would put the kart below the frame.
   const look=Sim.at(c.progress+(Sim.id>=2?9:23));
   eye=[f.x,Sim.id===3?12:19.5,f.z];target=[look.x,Sim.id>=2?1.15:3,look.z];fov=47;
  }else if(air){
   const drone=this.aerial(c,shot===6?cars[1-index]:null,dt,zoom);
   eye=drone.eye;target=drone.target;fov=49;
   scene=this.airProgram??=compile(gl,vert,frag(true));
  }
  if(shot&&!air){
   eye[1]+=height(eye[0],eye[2]);target[1]+=height(target[0],target[2]);
  }
  if(!air&&zoom!==1){
   // Optical zoom keeps the low cameras clear of the barriers.
   fov=Math.atan(Math.tan(fov*PI/360)/zoom)*360/PI;
   if(!shot&&zoom>1){
    const focus=[c.x,.58+height(c.x,c.z),c.z];
    target=target.map((v,i)=>v+(focus[i]-v)*(zoom-1)/.65);
   }else if(shot===1&&zoom>1)target[1]-=(zoom-1)*.31;
  }
  this.begin(eye,target,fov,shot?0:c.roll*.53,scene,box);
  const poses=cars.map(k=>kartPose(Sim,k));
  // Only one driver can have completed a two-second tow in the last .65 s.
  const tow=cars.findIndex(k=>k.slip>0&&!k.phased&&k.finish==null);
  const rim=tow>=0&&this.prepareRim(tow,cars[tow],poses[tow]);
  if(tow>=0)gl.useProgram(scene.p);
  const {u}=scene;
  if(air){
   gl.uniform1i(u.grain,1);gl.uniform1i(u.venue,Sim.id);
   gl.uniform1i(u.multisampled,+this.multisampled);
   gl.uniformMatrix4fv(u.sunSpace,false,this.sunSpace);
   gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  const ground=cars.map(k=>Sim.height(k.x,k.z));
  gl.uniform2f(u.ground,ground[0],ground[1]??ground[0]);
  const footprints=cars.flatMap(k=>[k.x,k.z,cos(k.angle),sin(k.angle)]);
  if(cars.length===1)footprints.push(1e4,1e4,1,0);
  gl.uniform4fv(u.tires,footprints);
  gl.uniform2f(u.shadowFade,fade[0],fade[1]);
  this.draw(this.island,identity,scene,this.matrix);
  if(air)gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  this.draw(this.env,identity,scene);
  // Opaque karts first, then recovering karts from far to near.
  const distance=k=>hypot(k.x-eye[0],k.z-eye[2]);
  const reverse=cars.length===2&&fade[0]&&(!fade[1]||distance(cars[0])<distance(cars[1]));
  for(let j=0;j<cars.length;j++){
   const i=reverse?1-j:j;
   const k=cars[i],pose=poses[i];
   gl.uniform2f(u.motion,k.progress,-.34*k.steer);
   if(fade[i]){
    if(i)gl.uniform4f(u.phase,.46,.78,1,fade[i]);
    else gl.uniform4f(u.phase,1,.54,.61,fade[i]);
    this.drawTranslucent(this.karts[i],pose,scene);
   }else this.draw(this.karts[i],pose,scene)
  }
  if(fade[0]||fade[1])gl.uniform4f(u.phase,0,0,0,0);
  if(rim)this.drawRim(scene);
  this.effects(cars,dt,scene,poses,strip,eye);
  if(ghost&&cars.length===1)this.drawGhost(ghost,eye);
  else if(this.lastGhost||this.ghostTrails.length){this.ghostTrails=[];this.lastGhost=null}
 }
}
window.RaceView=RaceView;
})();
