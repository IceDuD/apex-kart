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
// Keep flat-course records intact. Match revised circuits to the same
// millimetre layout identifier as their ghost files.
const key=id=>'apex.trial.v2.'+id+(id>=2?'.'+ms(globalThis.Sim.forTrack(id).length):'');
const valid=a=>Array.isArray(a)&&a.length===3&&a.every(t=>Number.isFinite(t)&&t>0);
const store=new Map();
function best(id){
 let data=store.get(id)||null;
 try{const r=JSON.parse(localStorage.getItem(key(id)));if(r&&Number.isFinite(r.lap)&&r.lap>0&&valid(r.splits)&&valid(r.optimal))data=r}catch{}
 return data;
}
function save(id,lap,splits){
 const prev=best(id);
 const faster=!prev||ms(lap)<ms(prev.lap);
 const record={lap:faster?lap:prev.lap,splits:faster?splits:prev.splits,
  optimal:splits.map((v,i)=>Math.min(v,prev?.optimal[i]??inf))};
 store.set(id,record);
 try{localStorage.setItem(key(id),JSON.stringify(record))}catch{}
 return faster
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
globalThis.RaceTiming={Clock,time,short,gap,best,colors};
})();
