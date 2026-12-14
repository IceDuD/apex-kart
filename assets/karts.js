/* APEX 01 / 02. Local +Z is the nose, +Y is up. All dimensions in metres.
   Both the showroom turntable and the circuit use this same mesh. */
(() => {
  'use strict';
  const {cos, sin, sqrt, PI, hypot} = Math, TAU = 2*PI;
  const range = (n,f) => Array.from({length:n},(_,j)=>f(j));
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const norm = v => { const l=hypot(...v)||1; return v.map(c=>c/l); };

  window.buildKart = function buildKart(m,i) {
    const red = i ? 0x0a64fa : 0xf21323, dark = i ? 0x083da7 : 0xaf0815;
    const scarlet = i ? 0x1486ff : 0xff2634, pearl = 0xfafcff, steel = 0x87929f;
    const black = 0x10131a, rubber = 0x232630, carbon = 0x292f3a, alloy = 0xc1cfdb, soot = 0x080b10;
    const box = (...a) => m.box(...a), ball = (...a) => m.ball(...a);
    const tube = (a,b,r,c,n=10,r2=r) => m.tube(a,b,r,c,n,r2);
    const quad = (a,b,c,d,col) => m.quad(a,b,c,d,col);
    const tri = (a,b,c,col) => m.tri(a,b,c,col);
    function smooth(a,b,c,col) {
      if(!m.smooth) return tri(a.p,b.p,c.p,col);
      if(dot(cross(sub(b.p,a.p),sub(c.p,a.p)),a.n)<0) [b,c]=[c,b];
      m.smooth(a.p,b.p,c.p,a.n,b.n,c.n,col);
    }
    function join(a,b,col,closed=false) {
      for(let k=0;k<a.length-(closed?0:1);k++) {
        const j=(k+1)%a.length;
        smooth(a[k],a[j],b[j],col); smooth(a[k],b[j],b[k],col);
      }
    }
    // A body panel is a sequence of cross-sections, each with the same perimeter.
    function panels(sections,colors,cap=colors[0]) {
      for(let j=0;j<sections.length;j++) {
        const p=sections[j], q=sections[j+1], len=p.length;
        if(q) for(let k=0;k<len;k++) {
          const l=(k+1)%len; quad(p[k],p[l],q[l],q[k],colors[k%colors.length]);
        }
        if(!j||!q) {
          const o=[0,1,2].map(t=>p.reduce((s,v)=>s+v[t],0)/len);
          for(let k=0;k<len;k++) tri(o,p[k],p[(k+1)%len],cap);
        }
      }
    }
    // Hand-drawn racing numerals, mapped to the slope of the front cowling or rear wing.
    function raceNumber(pos,ink) {
      const bar=(x,y,u,v,a,b,c,d)=>{
        quad(pos(x,y),pos(u,v),pos(a,b),pos(c,d),ink);
      };
      bar(-.46,.40,-.365,.5,-.095,.5,-.004,.40);
      bar(-.46,.40,-.004,.40,-.004,.294,-.46,.294);
      bar(-.46,.294,-.299,.294,-.299,-.294,-.46,-.294);
      bar(-.163,.294,-.004,.294,-.004,-.294,-.163,-.294);
      bar(-.46,-.294,-.004,-.294,-.004,-.40,-.46,-.40);
      bar(-.46,-.40,-.004,-.40,-.095,-.50,-.365,-.50);
      if(!i) {
        bar(.059,.34,.193,.5,.373,.5,.373,.30);
        bar(.206,.3,.373,.3,.373,-.5,.206,-.5);
      } else {
        bar(.063,.5,.381,.5,.473,.40,.063,.40);
        bar(.063,.40,.473,.40,.473,.29,.063,.29);
        bar(.313,.29,.473,.29,.473,-.008,.313,.04);
        bar(.313,.04,.473,-.008,.206,-.246,.05,-.186);
        bar(.05,-.186,.206,-.246,.206,-.30,.05,-.30);
        bar(.05,-.30,.473,-.30,.473,-.50,.05,-.50);
      }
    }

    // Flat undertray, side rails and independent front suspension.
    box(0,.153,-.01,.96,.134,2.07,black);
    box(0,.253,-.36,.90,.15,1.29,carbon);
    for(const side of [-1,1]) {
      const x=side;
      tube([.45*x,.19,-.59],[.45*x,.19,.59],.041,steel);
      for(const y of [.21,.328]) for(const z of [.396,.935]) {
        tube([x*.235,y,z],[x*.59,y,.73],.024,carbon,8);
      }
      tube([x*.52,.18,.66],[x*.277,.535,.611],.048,black);
      for(let k=1;k<=5;k++) {
        const X=x*(.52-k*.035),Y=.18+.051*k,Z=.66-.007*k;
        tube([X,Y,Z],[X-x*.01,Y+.015,Z-.002],.055,alloy);
      }
      // Sculpted side pods, white belt line and intake grille.
      panels([[-.505,.48,.32],[-.355,.73,.455],[.20,.733,.456],[.40,.585,.398],[.485,.382,.325]]
        .map(([z,w,h])=>[[.285*x,.138,z],[(w-.05)*x,.138,z],[w*x,.195,z],[w*x,h-.096,z],
          [(w-.014)*x,h-.053,z],[(w-.061)*x,h,z],[.285*x,h+.038,z]]),
        [black,black,red,pearl,scarlet,red,dark],dark);
      quad([x*.737,.199,-.312],[x*.737,.344,-.28],[x*.737,.344,.036],[x*.737,.199,.157],black);
      for(let k=0;k<5;k++) {
        const z=-.24+k*.058;
        tube([x*.738,.218,z],[x*.738,.325,z-.042],.008,carbon,5);
      }
    }
    // Moulded nose fairing. The white bands run down both chamfered edges.
    panels([[.161,.269,.54,.207],[.355,.251,.65,.311],[.518,.211,.636,.332],
            [.737,.167,.541,.329],[1.143,.131,.344,.282],[1.244,.115,.264,.257]]
      .map(([z,b,t,w])=>[[-w*.78,b,z],[w*.78,b,z],[w,b+.073,z],[w*.92,t-.074,z],
        [w*.726,t-.012,z],[w*.555,t,z],[-w*.555,t,z],[-w*.726,t-.012,z],
        [-w*.92,t-.074,z],[-w,b+.073,z]]),
      [black,carbon,dark,red,pearl,red,pearl,red,dark,carbon],dark);
    raceNumber((x,y)=>[(x+.119*y)*.20,.445+.11*y,.947-.227*y],pearl);
    // Full-width front splitter with a pair of recessed air intakes.
    const wing=[[-.833,.340],[-.781,.416],[-.641,.406],[-.391,.298],[-.282,.265],
                [0,.249],[.282,.265],[.391,.298],[.641,.406],[.781,.416],[.833,.340]];
    panels(wing.map(([x,h])=>{
      const f=1.30-.115*x*x;
      return [[x,.078,f-.179],[x,.078,f],[x,.104,f],[x,.131,f-.015],
        [x,h-.022,f-.088],[x,h,f-.129],[x,h-.023,f-.217],[x,.112,f-.20]];
    }),[black,carbon,black,red,scarlet,red,dark,black],red);
    for(const sign of [-1,1]) {
      const p=(x,y)=>[x*sign,y,1.30-.104*x*x-.009-.33*(y-.131)];
      quad(p(.378,.141),p(.754,.141),p(.731,.274),p(.514,.239),black);
      quad(p(.409,.148),p(.732,.148),p(.719,.171),p(.434,.173),carbon);
      quad(p(.542,.253),p(.736,.285),p(.731,.30),p(.574,.282),pearl);
    }

    // Rounded slick tyres, machined rims, six double spokes and colour-keyed locknuts.
    for(const s of [-1,1]) for(const rear of [false,true]) {
      m.kind=rear?6:5;
      const r=rear?.313:.274, w=rear?.167:.142, x=.84-w, z=rear?-.755:.737;
      const axle=(a,b,radius,color,n=16)=>tube([s*(x+a),r,z],[s*(x+b),r,z],radius,color,n);
      const P=(d,t,q)=>[s*(x+d),r+cos(t)*q,z+sin(t)*q];
      const roll=(d,radius,theta)=>range(28,k=>{
        const t=TAU*k/28;
        return {p:P(d,t,radius),n:[s*sin(theta),cos(theta)*cos(t),cos(theta)*sin(t)]};
      });
      const profile=[[-1,.48,-1.57],[-1,.832,-1.57],[-.943,.936,-.84],[-.81,.986,-.28],
                     [-.61,.998,-.048],[.61,.998,.048],[.81,.986,.28],[.943,.936,.84],
                     [1,.832,1.57],[1,.633,1.57],[.954,.582,2.88]];
      let band;
      for(const [d,rho,a] of profile) {
        const b=roll(d*w,rho*r,a);
        if(band) join(band,b,rho===.582?black:rubber,true);
        band=b;
      }
      axle(-w+.008,w-.01,.586*r,black,24);
      axle(w-.012,w+.002,.568*r,steel,24);
      axle(w+.002,w+.003,.519*r,soot,24);
      axle(w+.003,w+.004,.394*r,carbon,20);
      for(let k=0;k<6;k++) {
        const a=k*TAU/6;
        const v=(t,rho)=>P(w+.008,a+t,rho*r);
        quad(v(-.30,.16),v(.27,.16),v(.32,.533),v(.148,.533),alloy);
        quad(v(-.25,.19),v(.048,.20),v(-.081,.533),v(-.21,.533),steel);
        quad(P(w+.001,a,.75*r),P(w+.001,a+.339,.75*r),P(w+.001,a+.35,.78*r),P(w+.001,a+.015,.78*r),k%3===0?pearl:carbon);
      }
      axle(w+.008,w+.014,.203*r,black,16);
      axle(w+.014,w+.019,.152*r,red,8);
      axle(w+.019,w+.023,.087*r,alloy,6);
    }

    m.kind=2;
    // Racing seat, overalls, shoulder patches, articulated arms and steering wheel.
    ball(0,.64,-.357,.342,.364,.194,black,18,10);
    ball(0,.678,-.152,.294,.311,.277,dark,20,10);
    ball(0,.853,-.128,.301,.154,.226,red,18,10);
    for(const s of [-1,1]) {
      ball(s*.253,.838,-.099,.119,.134,.132,red,12,9);
      tube([s*.258,.835,-.101],[s*.363,.694,.067],.105,red,12,.092);
      ball(s*.363,.694,.069,.092,.094,.094,dark,12,8);
      tube([s*.362,.694,.066],[s*.261,.776,.269],.093,red,14,.079);
      tube([s*.319,.729,.152],[s*.304,.742,.182],.09,pearl,14,.087);
      tube([s*.289,.751,.211],[s*.264,.775,.268],.088,black,14,.089);
      ball(s*.246,.787,.273,.089,.10,.077,black,14,9);
      ball(s*.206,.821,.237,.056,.044,.052,carbon,10,7);
      tube([s*.238,.785,.285],[0,.76,.295],.025,steel,8);
    }
    tube([0,.51,.543],[0,.767,.276],.039,black);
    const grip=t=>[cos(t)*.251,.762+sin(t)*.152,.286+sin(t)*.084];
    for(let k=0;k<20;k++) tube(grip(TAU*k/20),grip(TAU*(k+1)/20),.024,k===5?scarlet:black,7);
    ball(0,.765,.284,.078,.077,.049,carbon,12,8);
    box(0,.82,.31,.155,.073,.046,black,.28);

    // The shell's polar axis is transverse. Its single continuous white racing stripe
    // follows the helmet over the crown and remains a constant width from the back.
    const H=1.239,Z=-.159,R=.433,V=.425,D=.424;
    const shell=(x,y,z,r=1)=>({p:[R*r*x,H+V*r*y,Z+D*r*z],n:norm([x/R,y/V,z/D])});
    let ring,old;
    for(let k=0;k<=24;k++) {
      const u=PI*(k/24-.5);
      const t=k===11?-.19:k===13?.19:u;
      ring=range(40,j=>shell(sin(t),cos(t)*cos(TAU*j/40),cos(t)*sin(TAU*j/40)));
      if(old) join(old,ring,k===12||k===13?pearl:red,true);
      old=ring;
    }
    // A dark curved gasket, blue-black face shield and thin polished top rim.
    function visor(a,b,r,col,span) {
      const strip=f=>range(35,j=>{
        const t=(j/17-1)*span;
        const u=f+(f<-.22?.125:.007)*Math.pow(t/span,4);
        const v=t*(1-.115*Math.pow(Math.abs(f+.083)/.375,6));
        return shell(sin(v)*cos(u),sin(u),cos(v)*cos(u),r);
      });
      join(strip(a),strip(b),col);
    }
    for(const [a,b] of [[-.47,-.39],[-.39,-.23],[-.23,-.085],[-.085,.077],[.077,.201],[.201,.273]])
      visor(a,b,1.024,black,1.42);
    const rows=[-.425,-.314,-.225,-.105,-.014,.079,.155,.216,.232];
    const glass=[0x0a1222,0x0c172b,0x0d1a2c,0x101d32,0x10203a,0x162c4b,0x1f3758,0x486782];
    for(let j=0;j<glass.length;j++) visor(rows[j],rows[j+1],1.043,glass[j],1.364);
    for(const s of [-1,1]) {
      const disk=(x1,x2,r,c)=>tube([x1*s,1.198,-.117],[x2*s,1.198,-.117],r,c,20);
      disk(.412,.449,.103,black);
      disk(.449,.455,.075,carbon);
      disk(.455,.462,.037,steel);
      disk(.462,.465,.024,black);
    }

    // Ribbed engine cover, bumper, exhaust tips, rear lights, diffuser and wing.
    box(0,.386,-.738,.773,.32,.455,black);
    box(0,.558,-.665,.552,.088,.388,carbon);
    for(let k=-4;k<=4;k++) box(k*.058,.583,-.740,.026,.075,.286,steel,-.095);
    box(0,.274,-1.011,.971,.147,.369,dark);
    box(0,.149,-1.036,.953,.121,.35,carbon);
    for(let k=-3;k<=3;k++) box(k*.131,.159,-1.177,.017,.134,.159,black,.096);
    box(0,.356,-1.13,.865,.153,.148,black);
    for(const s of [-1,1]) {
      tube([s*.226,.384,-.925],[s*.31,.687,-1.107],.036,carbon,8);
      tube([s*.31,.672,-1.096],[s*.335,.361,-.666],.027,steel,8);
      const tail=(a,b,r,c)=>tube([s*.155,.353,a],[s*.155,.353,b],r,c,20);
      tail(-1.168,-1.257,.094,steel);
      tail(-1.245,-1.271,.088,alloy);
      tail(-1.271,-1.272,.075,soot);
      tail(-1.272,-1.273,.051,0x321e1b);
      box(.361*s,.371,-1.207,.143,.076,.044,0xd80c12);
      box(.361*s,.381,-1.231,.122,.024,.010,0xff8a56);
      box(.361*s,.351,-1.231,.122,.009,.010,0xff4936);
    }
    panels([-.762,-.46,-.088,.088,.46,.762].map(x=>{
      const b=.695+.049*x*x;
      return [[x,b,-1.273],[x,b+.158,-1.273],[x,b+.069,-1.048],[x,b+.031,-.967],[x,b-.012,-1.015]];
    }),[red,scarlet,red,dark,dark],dark);
    // Align the band and the race number with the centre of the driver's helmet.
    quad([-.087,.854,-1.274],[.087,.854,-1.274],[.087,.765,-1.048],[-.087,.765,-1.048],pearl);
    raceNumber((x,y)=>[-.216*(x+.095*y),.774+.116*y,-1.275],pearl);
    for(const s of [-1,1]) {
      const cap=x=>[[s*x,.686,-1.282],[s*x,.91,-1.282],[s*x,.944,-1.245],[s*x,.824,-.943],[s*x,.714,-.943]];
      panels([cap(.749),cap(.786)],[dark,red,scarlet,red,dark],red);
      const v=(x,y)=>[s*x,y+.049*x*x,-1.275];
      quad(v(.498,.748),v(.550,.824),v(.732,.824),v(.732,.748),pearl);
      quad(v(.427,.748),v(.479,.824),v(.515,.824),v(.463,.748),pearl);
      quad([s*.788,.737,-1.284],[s*.788,.805,-1.284],[s*.788,.765,-.946],[s*.788,.740,-.946],pearl);
    }
  };
})();
