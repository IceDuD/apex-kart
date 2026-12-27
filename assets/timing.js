// Timing line events are interpolated by the shared physics engine. All comparisons use milliseconds.
(() => {
'use strict';
const tr=globalThis.kartT||((zh)=>zh);
const ms=t=>Math.round(t*1000),inf=Infinity;
const time=t=>{
 if(!Number.isFinite(t))return '—';
 const n=Math.max(0,ms(t)),pad=v=>String(v).padStart(2,'0');
 return pad(Math.floor(n/60000))+':'+pad(Math.floor(n/1000)%60)+'.'+String(n%1000).padStart(3,'0')
};
const short=t=>Number.isFinite(t)?(ms(t)/1000).toFixed(3):'—';
const gap=d=>Number.isFinite(d)?(d>0?'+':d<0?'−':'±')+short(Math.abs(d)):'';
const key=id=>'apex.trial.v2.'+(id>=2?globalThis.Sim.forTrack(id).recordId:id);
const valid=a=>Array.isArray(a)&&a.length===3&&a.every(t=>Number.isFinite(t)&&t>0);
// Keep only failed writes. A readable but full store can still contain a
// slower lap, or another tab may have set a faster lap in the meantime.
const pending=new Map();
function best(id){
 const local=pending.get(id);
 try{
  const raw=localStorage.getItem(key(id));
  if(raw===null&&local?.hadSaved){
   // A previously present record was explicitly cleared.
   pending.delete(id);
   return null
  }
  const r=JSON.parse(raw);
  if(r&&Number.isFinite(r.lap)&&r.lap>0&&valid(r.splits)&&valid(r.optimal)){
   if(!local)return r;
   local.hadSaved=true;
   const fastest=ms(local.record.lap)<ms(r.lap)?local.record:r;
   return {lap:fastest.lap,splits:fastest.splits,
    optimal:r.optimal.map((v,i)=>Math.min(v,local.record.optimal[i]))}
  }
 }catch{}
 return local?.record||null;
}
function save(id,lap,splits){
 const prev=best(id);
 const faster=!prev||ms(lap)<ms(prev.lap);
 const record={lap:faster?lap:prev.lap,splits:faster?splits:prev.splits,
  optimal:splits.map((v,i)=>Math.min(v,prev?.optimal[i]??inf))};
 try{
  localStorage.setItem(key(id),JSON.stringify(record));
  pending.delete(id)
 }catch{
  pending.set(id,{record,hadSaved:pending.get(id)?.hadSaved??!!prev})
 }
 return faster
}
// A legacy global unlock cannot tell us which track was won. Store victories
// separately so wins in different tabs never overwrite one another.
const EXTREME=3,AWAKENING=4;
const unlockKey=id=>'apex.awakening.'+id;
const temporaryWins=new Set();
function awakened(id){
 if(temporaryWins.has(id))return true;
 try{return localStorage.getItem(unlockKey(id))==='1'}catch{return false}
}
function recordExtremeWin(sim,mode,level,driver,rival){
 // Grid order can put a tied driver first on screen. Require an outright win.
 if(mode!=='solo'||level!==EXTREME||driver.lapTimes.length!==sim.laps||
    !Number.isFinite(driver.finish)||!(rival.finish===null||driver.finish<rival.finish)||
    awakened(sim.id))return null;
 try{
  localStorage.setItem(unlockKey(sim.id),'1');
  return {saved:true}
 }catch{
  temporaryWins.add(sim.id);
  return {saved:false}
 }
}
const colors={
 purple:tr('全场最快','Session best'),
 green:tr('个人最佳','Personal best'),
 yellow:tr('未提升','No improvement'),
 invalid:tr('无效圈','Invalid lap')
};
const blank=()=>[inf,inf,inf,inf];
class Clock{
 constructor(id,trial,me){
  this.id=id;this.trial=trial;this.me=me;
  this.reference=trial?best(id):null;
  this.stored=0;this.signature='';this.notice=null;this.rows=[];this.pb=inf;
 }
 update(state){
  const own=state.cars[this.me];
  const signature=state.cars.map(c=>c.splits.length+'|'+c.invalidLaps.length).join('.');
  if(signature===this.signature)return;
  const earlier=this.known??0;
  this.known=own.splits.length;this.signature=signature;
  const records=this.reference?[...this.reference.optimal,this.reference.lap]:blank();
  const personal=[blank(),blank()],events=[];
  this.rows=[];
  state.cars.forEach((c,driver)=>{
   let at=c.startTime||0;
   const invalid=new Set(c.invalidLaps);
   c.splits.forEach((value,n)=>{
    const idx=n%3,lap=1+Math.floor(n/3);
    at+=value;
    const common={at,driver,lap,n,invalid:invalid.has(lap)};
    events.push({...common,idx,value});
    if(idx===2)events.push({...common,idx:3,value:c.lapTimes[lap-1]})
   })
  });
  events.sort((a,b)=>a.at-b.at||a.idx-b.idx);
  for(const e of events){
   const {value,idx,driver,lap,invalid}=e;
   const pb=personal[driver][idx],global=records[idx];
   e.tone=invalid?'invalid':ms(value)<ms(global)?'purple':ms(value)<ms(pb)?'green':'yellow';
   const compare=this.trial?global:Number.isFinite(pb)?pb:global;
   e.delta=Number.isFinite(compare)?(ms(value)-ms(compare))/1000:null;
   if(!invalid){
    personal[driver][idx]=Math.min(value,pb);records[idx]=Math.min(value,global)
   }
   if(driver!==this.me)continue;
   const row=this.rows[lap-1]??(this.rows[lap-1]=[]);
   row[idx]=e;
   if(e.n>=earlier && idx<3)this.notice=e;
  }
  this.pb=personal[this.me][3];this.records=records;
  if(own.invalid)this.notice=null;
  while(this.stored<own.lapTimes.length){
   const k=this.stored++;
   if(this.trial&&!own.invalidLaps.includes(k+1)){
    save(this.id,own.lapTimes[k],own.splits.slice(3*k,3*k+3))
   }
  }
 }
 // Keep the last complete lap visible briefly while crossing the stripe.
 display(c,t){
  const last=this.rows.at(-1);
  return this.notice?.idx===2&&t-this.notice.at<3?last:this.rows[c.lap-1]||[]
 }
 table(){
  const count=this.rows.length;
  if(!count)return '<div class="noTime">'+tr('通过计时门后，这里会显示分段成绩。','Cross a timing gate to see your sector times.')+'</div>';
  return '<div class="chrono"><table><thead><tr><th>'+tr('圈','Lap')+'</th><th>S1</th><th>S2</th><th>S3</th><th>'+tr('圈速','Lap time')+'</th></tr></thead><tbody>'+
   this.rows.slice(-8).reverse().map((r,i)=>'<tr><th>'+(count-i)+'</th>'+[0,1,2,3].map(k=>{
    const e=r[k];return e?'<td class="'+e.tone+'" title="'+colors[e.tone]+'">'+(k===3?time(e.value):short(e.value))+'</td>':'<td>—</td>'
   }).join('')+'</tr>').join('')+'</tbody></table></div>'
 }
}
globalThis.RaceTiming={Clock,time,short,gap,best,colors,EXTREME,AWAKENING,awakened,recordExtremeWin};
})();

// Ship post-race timing in the existing bundle. An already running LAN
// server only serves the asset filenames it knew when it started.
// Compare both drivers on the same timing gates, in displayed milliseconds.
(() => {
  'use strict';
  const ms = t => Number.isFinite(t) && t > 0 ? Math.round(t * 1000) : null;
  const delta = (a,b) => a === null || b === null ? null : a - b;
  const best = values => {
    const timed = values.filter(Number.isFinite);
    return timed.length ? Math.min(...timed) : null;
  };

  function compare(cars,player) {
    const drivers = [player,1-player].map(seat => {
      const car = cars[seat];
      const laps = [0,1,2].map(i => {
        if (car.invalidLaps?.includes(i+1)) return [null,null,null,null];
        return [0,1,2].map(j => ms(car.splits[3*i+j])).concat(ms(car.lapTimes[i]));
      });
      return {seat,laps,total:ms(car.finish),fastest:best(laps.map(l => l[3]))};
    });
    const [you,rival] = drivers;
    const fastest = [0,1,2,3].map(j => best(drivers.flatMap(d => d.laps.map(l => l[j]))));
    const gaps = you.laps.map((lap,i) => lap.map((t,j) => delta(t,rival.laps[i][j])));
    // Even in a timed-out race, all three sector totals compare the same laps.
    const shared = gaps.filter(lap => lap.every(Number.isFinite));
    const sectors = [0,1,2].map(j => shared.reduce((n,lap) => n+lap[j],0));
    return {drivers,fastest,gaps,sectors,count:shared.length,gap:delta(you.total,rival.total)};
  }

  function practicePlan({sectors,count,drivers}) {
    const loss = Math.max(0,...sectors);
    // The first S1 includes the standing start. Use flying sectors for targets.
    const targets = [0,1,2].map(j => best(drivers.flatMap(d =>
      d.laps.slice(j===0?1:0).map(l => l[j]))));
    return {suggested:count && loss>0 ? sectors.indexOf(loss) : -1,targets};
  }

  function render(panel,{cars,player,opponent,course,T,duration,onBack,onPractice,inRoom}) {
    const {drivers,fastest,gaps,sectors,count,gap} = compare(cars,player);
    const node = (parent,tag,cls,label) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (label !== undefined) el.textContent = label;
      parent.append(el);
      return el;
    };
    const seconds = value => (Math.abs(value)/1000).toFixed(3);
    const clock = value => value === null ? '—' : duration(value/1000);
    const tone = value => value < 0 ? 'raAhead' : value > 0 ? 'raBehind' : '';
    const diff = value => value === null ? '—' : value === 0 ? T('持平','Even')
      : (value < 0 ? '−' : '+') + seconds(value);
    const carNumber = (el,seat) => node(el,'span','raNumber '+(seat ? 'raBlue' : 'raRed'),seat ? '02' : '01');
    const names = [T('你','You'),opponent];

    panel.replaceChildren();
    panel.setAttribute('role','region');
    panel.setAttribute('aria-labelledby','analysisTitle');
    const top = node(panel,'div','raTop');
    const back = node(top,'button','',T('成绩','Results'));
    back.id = 'analysisBack';
    back.type = 'button';
    back.onclick = onBack;
    panel.onkeydown = e => {
      if (e.key==='Escape' && !e.repeat) {
        e.preventDefault();
        onBack();
      }
    };
    node(top,'h2','',T('赛后分析','Race analysis')).id = 'analysisTitle';
    node(top,'span','',course);

    const summary = node(panel,'div','raSummary');
    drivers.forEach(({seat,total,fastest},i) => {
      const side = node(summary,'div','raDriver');
      const id = node(side,'div','raIdentity');
      carNumber(id,seat);
      node(id,'strong','',names[i]);
      node(side,'b','raTime',total === null ? T('未完赛','DNF') : clock(total));
      node(side,'span','raBest',T('最快圈 ','Best lap ')+clock(fastest));
    });
    const margin = node(summary,'div','raMargin '+tone(gap));
    node(margin,'span','',gap === null ? T('完赛差距','Finish gap') : gap === 0 ? T('平局','Tie')
      : gap < 0 ? T('你领先','You led by') : T('你落后','You trailed by'));
    node(margin,'strong','',gap === null ? '—' : seconds(gap)+T(' 秒',' s'));

    const key = node(panel,'div','raKey');
    node(key,'b','',T('逐圈对比','Lap comparison'));
    node(key,'span','raPurple',T('全场最快','Race best'));
    node(key,'span','raAhead',T('− 你更快','− Faster'));
    node(key,'span','raBehind',T('+ 你更慢','+ Slower'));
    const table = node(panel,'table','raTable');
    table.setAttribute('aria-label',T('双方分段用时与单圈差距，差距以秒计','Both drivers’ sector times and your lap differences in seconds'));
    const header = table.createTHead().insertRow();
    for (const name of [T('圈','Lap'),T('车号','Kart'),'S1','S2','S3',T('圈速','Lap time'),T('单圈差距','Lap gap')])
      node(header,'th','',name).scope = 'col';
    gaps.forEach((lap,i) => {
      const group = table.createTBody();
      drivers.forEach(({seat,laps},k) => {
        const row = group.insertRow();
        if (!k) {
          const index = node(row,'th','raLap',i+1);
          index.rowSpan = 2;
          index.scope = 'rowgroup';
        }
        const id = node(row,'th');
        id.scope = 'row';
        id.setAttribute('aria-label',names[k]);
        carNumber(id,seat);
        laps[i].forEach((t,j) => {
          const label = t === null ? '—' : j === 3 ? clock(t) : seconds(t);
          const td = node(row,'td',j === 3 ? 'raLapTime' : '',label);
          if (t !== null && t === fastest[j]) {
            td.classList.add('raPurple');
            td.title = T('全场最快','Race best');
          }
        });
        if (!k) node(row,'td','raDiff '+tone(lap[3]),diff(lap[3])).rowSpan = 2;
      });
    });

    if (count || onPractice) {
      const plan = practicePlan({sectors,count,drivers});
      const totals = node(panel,'div','raTotals');
      const label = node(totals,'div');
      node(label,'b','',count?T('累计分段差距','Sector gaps'):T('分段练习','Sector practice'));
      if(count)node(label,'span','',count===1?T('共同完成 1 圈','1 shared lap'):T('共同完成 {n} 圈','{n} shared laps',{n:count}));
      const max = Math.max(1,...sectors.map(Math.abs));
      sectors.forEach((d,j) => {
        const item = node(totals,onPractice?'button':'div',tone(d));
        node(item,'span','','S'+(j+1));
        node(item,'b','',count?diff(d):'—');
        const bar = node(item,'i');
        bar.style.setProperty('--share',100*Math.abs(d)/max+'%');
        if(!onPractice)return;
        item.type='button';
        item.dataset.sector=j;
        const recommended=j===plan.suggested;
        if(recommended)item.classList.add('suggested');
        node(item,'small','',recommended?T('推荐练习','Suggested'):T('练习','Practice'));
        item.onclick=()=>{
          if(!inRoom?.())return onPractice(j,plan.targets);
          // Selecting a sector must never silently close a friend's room.
          const confirm=node(panel,'div','raLeave');
          totals.hidden=true;
          node(confirm,'span','',T('练习会关闭双方的房间。','Practicing closes the room for both drivers.'));
          const cancel=node(confirm,'button','',T('取消','Cancel'));
          const go=node(confirm,'button','',T('退出并练习 S','Leave & practice S')+(j+1));
          const close=()=>{confirm.remove();totals.hidden=false;item.focus({preventScroll:true})};
          cancel.onclick=close;
          go.onclick=()=>{close();onPractice(j,plan.targets)};
          confirm.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
          cancel.focus();
        };
      });
    }
    panel.scrollTop = 0;
    return back;
  }

  globalThis.KartAnalysis = {render,compare,practicePlan};
})();
