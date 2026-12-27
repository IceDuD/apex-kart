// Local AI garage. No calls to the player accounts, ghost store or timing records.
(() => {
 'use strict';
 const T=window.kartT, D=KartDrivers, L=DriverLeague;
 // iPadOS can present a desktop UA. A narrow desktop window still gets file tools.
 const nav=window.navigator||{};
 const watchOnly=!!(nav.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)||
  (nav.platform==='MacIntel'&&nav.maxTouchPoints>1)||document.documentElement?.dataset?.androidApp==='true'||
  (window.matchMedia?.('(pointer: coarse)').matches&&!window.matchMedia?.('(any-pointer: fine)').matches&&!/Windows/i.test(nav.userAgent)));
 const labels=[T('新秀','Rookie'),T('职业','Pro'),T('专家','Expert'),T('极限','Extreme'),T('觉悟','Awakening')];
 const tag=doc=>doc.name+'#'+doc.revision;
 // JSON exporters may reorder fields. Input columns and policy order still matter.
 const canonical=doc=>JSON.stringify(doc,(_,v)=>
  v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 const prefix='apex.aiDrivers.v1.'+Sim.rules+'.';
 const garage=new Map(), scores=new Map();
 const selection=['bot3','bot4'];
 const sample=D.parse(JSON.stringify(DriverGrid.sample));
 const scoreKey=(sim,key)=>sim.recordId+'@'+key;
 let loaded=false, notice='', last=null;

 // Match the declared model only. A nickname cannot pick a logo, URL or official badge.
 const brands=[
  ['openai',/^(?:openai|(?:chat)?gpt|codex|o[134](?:\b|$))/i],
  ['claude',/^(?:anthropic|claude|sonnet|opus|haiku)/i],
  ['gemini',/^(?:google|gemini|gemma)/i],
  ['deepseek',/^(?:deepseek|深度求索)/i],['qwen',/^(?:qwen|千问|通义千问)/i],
  ['grok',/^(?:grok|xai)/i],['kimi',/^(?:kimi|moonshot|月之暗面)/i],
  ['mistral',/^(?:mistral|mixtral|codestral)/i],['meta',/^(?:llama|meta[ -]?llama)/i],
  ['doubao',/^(?:doubao|豆包)/i],['zhipu',/^(?:glm|zhipu|智谱)/i],
  ['minimax',/^(?:minimax|海螺)/i],['hunyuan',/^(?:hunyuan|混元|腾讯混元)/i],
  ['wenxin',/^(?:wenxin|ernie|文心)/i]
 ];
 const brandOf=item=>brands.find(([,pattern])=>pattern.test(item.driver.model??''))?.[0];

 function load(){
  if(loaded)return;
  loaded=true;
  try{
   for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);
    if(!key?.startsWith(prefix+'car.'))continue;
    try{
     const doc=D.parse(localStorage.getItem(key)),id=tag(doc);
     if(key===prefix+'car.'+id&&id!==tag(sample))garage.set(id,doc)
    }catch{ /* Ignore an incompatible file without losing other drivers. */ }
   }
  }catch{notice=T('存储不可用，导入仅在本页有效。','Storage unavailable. Imports last for this session.')}
 }
 function save(key,value){
  try{
   if(value===null)localStorage.removeItem(prefix+key);
   else localStorage.setItem(prefix+key,JSON.stringify(value));
   return true
  }catch{return false}
 }
 function resultFor(sim,key,slot){
  const preset=DriverGrid.rules===sim.rules?DriverGrid.results[sim.recordId]?.[slot]:null;
  if(watchOnly)return preset;
  const id=scoreKey(sim,key);
  if(!scores.has(id)){
   let v;
   try{v=JSON.parse(localStorage.getItem(prefix+'score.'+id))}catch{}
   const valid=n=>n===null||Number.isInteger(n)&&n>0&&n<=240000;
   const games=slot<5?L.heats-2:L.heats;
   // Only old official totals include self wins. Use the recomputed grid for those.
   if(v&&valid(v.totalMs)&&valid(v.bestMs)&&(v.games??L.heats)===games&&
      Number.isInteger(v.wins)&&v.wins>=0&&v.wins<=games&&typeof v.points==='number'&&
      Number.isInteger(v.points*2)&&v.points>=v.wins&&v.points<=L.heats-games+(games+v.wins)/2)
    scores.set(id,{...v,games})
  }
  return scores.get(id)??preset
 }
 function roster(sim){
  const entries=labels.map((name,index)=>({key:'bot'+index,name,driver:index,kind:T('官方','Official')}));
  entries.push({key:tag(sample),name:sample.name,driver:sample,kind:T('示例','Sample')});
  for(const [key,driver] of garage){
   if(D.supports(driver,sim))entries.push({key,name:driver.name,driver,kind:'r'+driver.revision,imported:true})
  }
  for(const [i,item] of entries.entries()){
   item.score=resultFor(sim,item.key,i);
   item.label=entries.some(other=>other!==item&&other.name===item.name)?item.name+' · r'+item.driver.revision:item.name
  }
  return entries
 }
 function choose(side,key){
  selection[side]=key;
 }
 function mount({panel,sim,hero,make,button,icon,clock,download,active,changeTrack,watch}){
  let add,input;
  if(!watchOnly){
   load();
   input=make('input');input.type='file';input.accept='.json,application/json';input.id='driverFile';input.hidden=true;
   add=button('aiImport',T('导入车手','Import driver'),()=>input.click(),'uploadLap');
   add.id='driverImport';
   hero.append(add,input)
  }
  const stage=make('div','aiStage'),status=make('div','aiStatus'),table=make('div','aiTable');
  status.setAttribute('role','status');
  const tools=make('div','aiTools'),help=make('div','aiHelp');
  help.id='driverGuide';help.hidden=true;
  const rules=button('aiRules',T('比赛规则','Race rules'),()=>{
   help.hidden=!help.hidden;
   rules.setAttribute('aria-expanded',String(!help.hidden));
   if(!help.hidden)help.scrollIntoView({block:'nearest'})
  },'ruleBook');
  rules.setAttribute('aria-controls',help.id);rules.setAttribute('aria-expanded','false');
  function resource(id,label,symbol,url,filename){
   const link=make('a','',label);
   link.id=id;link.href=url;link.download=filename;link.prepend(icon(symbol));return link
  }
  tools.append(rules);
  if(watchOnly){
   tools.append(make('span','aiDesktopHint',T('用电脑访问官网，下载开发资料，训练自己的 AI 车手。','Visit the desktop site for the kit to train your own AI driver.')))
  }else{
   const kit=resource('driverKit',T('开发资料','Driver kit'),'kitBox','assets/APEX-KART-Driver-Kit.zip','APEX-KART-Driver-Kit.zip');
   kit.title=T('下载开发包 · 四条赛道、模拟器、文件规范和示例','Download tracks, simulator, driver spec and example');
   tools.append(resource('driverSpec',T('下载规范','Driver spec'),'saveBoard',
    'docs/APEX-KART-Driver-v0.2.md','APEX-KART-Driver-v0.2.md'),kit)
  }
  help.append(
   make('strong','',T('自由对决','Exhibitions')),
   make('p','',T('红蓝两车可以选择同一位车手。自由对决只供观战，不影响积分和胜率。','Both seats can use the same driver. Exhibitions never affect points or win rate.')),
   make('strong','',T('积分赛','Qualifying')),
   make('p','',T('单跑三圈，记录总用时和后两圈中的最快圈。再对阵五档官方 AI，每档交换发车位各跑两场。胜得 1 分，平得 0.5 分，双未完赛不得分。','Set a three-lap time and a best flying lap from laps 2 and 3. Face all five official drivers from both grid positions. Wins earn 1 point, draws 0.5, double DNFs 0.')),
   make('p','',T('同一车手对阵自己的两场保留积分，胜率只计算对阵其他车手的场次。','Mirror heats still award points. Win rate counts only races against other drivers.')));
  if(!watchOnly)help.append(
   make('p','',T('点车手名可查看胜场或重新评测。成绩只保存在本机。','Select a name to see wins or retest. Results are local.')),
   make('strong','',T('训练自己的车手','Train your driver')),
   make('p','',T('下载「开发资料」获取四条赛道、模拟器和示例，自选训练方式。提交文件按「昵称-模型.kartai.json」命名，例如 Icedudu-GPT 6.3 Astra.kartai.json。','Download the driver kit for all four tracks, the simulator and a sample. Use any training method. Name your file nickname-model.kartai.json, e.g. Icedudu-GPT 6.3 Astra.kartai.json.')),
   button('aiLink',T('单独下载 tyro-AI 示例','Download tyro-AI only'),()=>download(JSON.stringify(sample,null,2),D.filename(sample)),'saveBoard'));
  panel.append(stage,tools,status,help,table);
  let entries,task=null,expanded=null;
  const current=()=>selection.map(id=>entries.find(d=>d.key===id));
  function say(text,failed=false){
   status.textContent=text;status.classList.toggle('error',failed)
  }
  function picker(item,i){
   const card=make('label','aiSeat'),brand=brandOf(item);
   const avatar=make('span',brand?'aiBrand':'aiHelmet');
   if(brand)avatar.dataset.brand=brand;
   else avatar.append(icon('racingHelmet'));
   card.dataset.seat=i;
   const car=i?T('蓝车','Blue'):T('红车','Red');
   const choice=make('select');choice.id=i?'blueDriver':'redDriver';
   choice.setAttribute('aria-label',car+T('车手',' driver'));
   for(const entry of entries)choice.add(new Option(entry.label+' · '+entry.kind,entry.key,false,entry===item));
   choice.onchange=()=>{choose(i,choice.value);say('');pair();document.getElementById(choice.id)?.focus({preventScroll:true})};
   const name=make('strong','',item.label);name.title=item.label;
   if(item.label.length>10)card.classList.add('aiLong');
   const text=make('span','aiSeatText');
   text.append(make('small','',('0'+(i+1))+'  '+car+' · '+item.kind),name);
   avatar.setAttribute('aria-hidden','true');
   card.append(avatar,text,icon('next'),choice);
   return card
  }
  function pair(){
   const [red,blue]=current();
   const cards=make('div','aiGrid');
   const swap=button('aiSwap','',()=>{selection.reverse();say('');pair();stage.querySelector('.aiSwap').focus({preventScroll:true})});
   swap.title=T('交换发车位','Swap grid positions');swap.setAttribute('aria-label',swap.title);
   swap.append(make('i','','VS'),icon('swapSeats'));
   const mirror=red.key===blue.key;
   swap.disabled=mirror;
   if(mirror){
    swap.title=T('同车手对决','Mirror match');
    swap.setAttribute('aria-label',swap.title)
   }
   cards.append(picker(red,0),swap,picker(blue,1));
   const play=button('boardSubmit aiPlay',T('观看对决 · 3 圈','Watch race · 3 laps'),()=>run(null),'play');
   play.id='driverWatch';
   stage.replaceChildren(cards,play);
   if(mirror)stage.append(make('div','aiMirror',T('同车手对决 · 不计入胜率','Mirror match · Excluded from win rate')));
   if(last?.track===sim.id&&last.keys.every((key,i)=>key===selection[i])){
    const recap=make('div','aiRecap');
    last.results.forEach(({totalMs},i)=>{
     const time=make('span','',('0'+(i+1))+'　'+(totalMs==null?T('未完赛','DNF'):clock(totalMs)));
     if(last.winner===i)time.prepend(icon('trophy'));
     recap.append(time)
    });
    stage.append(recap)
   }
  }
  function scoreRows(){
   const head=make('div','aiRow aiLabels');
   for(const title of [T('车手','Driver'),T('三圈用时','3 laps'),T('最快圈','Best lap'),T('胜率','Win %'),T('积分','Pts')])
    head.append(make('span','',title));
   table.replaceChildren(head);
   for(const item of L.standings(entries)){
    const {score,key,rank}=item;
    const row=make('div','aiRow'),owner=make('div','aiOwner');
    const badge=make('b','boardRank',rank??'–');
    if(rank&&rank<=3)badge.dataset.place=rank;
    const open=button('aiName','',()=>{
     expanded=expanded===key?null:key;scoreRows();
     const activeName=table.querySelector('[aria-expanded=true]');
     (activeName||Array.from(table.querySelectorAll('.aiName')).find(n=>n.dataset.key===key))?.focus({preventScroll:true})
    });
    open.dataset.key=key;open.title=item.label;open.setAttribute('aria-expanded',expanded===key);
    const brand=brandOf(item);
    if(brand){
     const mark=make('span','aiBrand');mark.dataset.brand=brand;mark.setAttribute('aria-hidden','true');open.append(mark)
    }
    const identity=make('span','aiIdentity');
    identity.append(make('strong','',item.name),make('small','',item.kind));
    open.append(identity,icon('next'));
    owner.append(badge,open);row.append(owner);
    if(score){
     const value=ms=>ms==null?T('未完赛','DNF'):clock(ms);
     row.append(make('span','',value(score.totalMs)),make('span','',value(score.bestMs)),
      make('span','',score.games?Math.round(100*score.wins/score.games)+'%':'–'),make('b','',score.points))
    }else if(watchOnly){
     for(let i=0;i<4;i++)row.append(make('span','','–'))
    }else{
     const qualify=button('aiLink aiQualify',T('参加积分赛','Qualify'),()=>run(item));
     row.append(qualify)
    }
    table.append(row);
    if(expanded!==key)continue;
    const detail=make('div','aiEntry');
    detail.append(make('bdi','',item.label));
    if(score)detail.append(make('span','aiWins',T('对其他车手 '+score.games+' 场 '+score.wins+' 胜',score.wins+' wins in '+score.games+' non-mirror races')));
    const actions=make('div','aiActions');
    for(const side of [0,1])actions.append(button('',side?T('选为蓝车','Set blue'):T('选为红车','Set red'),()=>{
     choose(side,key);expanded=null;render();say('');stage.scrollIntoView({block:'nearest'})
    }));
    if(!watchOnly&&score)actions.append(button('',T('重新评测','Retest'),()=>run(item)));
    if(!watchOnly&&typeof item.driver==='object')actions.append(button('',T('导出车手','Export'),()=>{
     download(JSON.stringify(item.driver),D.filename(item.driver))
    }));
    if(!watchOnly&&item.imported){
     const remove=button('aiRemove',T('移除','Remove'),()=>{
      actions.replaceChildren(make('span','',T('移除这版车手和它的本机成绩？','Remove this revision and its local results?')),
       button('',T('取消','Cancel'),scoreRows),button('aiRemove',T('确认移除','Remove'),()=>{
        if(!save('car.'+key,null)){say(T('无法移除本机文件。','Cannot remove local data.'),true);return}
        garage.delete(key);
        for(const {recordId} of item.driver.tracks){
         const id=scoreKey({recordId},key);scores.delete(id);save('score.'+id,null)
        }
        if(last?.keys.includes(key))last=null;
        expanded=null;render();say(T('已移除车手。','Driver removed.'))
       }))
     });
     actions.append(remove)
    }
    detail.append(actions);table.append(detail)
   }
  }
  function render(){
   entries=roster(sim);
   if(!entries.some(e=>e.key===selection[0]))selection[0]=selection[1]==='bot3'?'bot2':'bot3';
   if(!entries.some(e=>e.key===selection[1]))selection[1]=selection[0]==='bot4'?'bot3':'bot4';
   pair();scoreRows()
  }
  function lock(on){
   if(add)add.disabled=on;
   table.inert=on;table.setAttribute('aria-busy',String(on))
  }
  // Leave frames for scrolling and cancellation, even with large imported models.
  async function run(item){
   if(task||(watchOnly&&item))return;
   const token=task={},picks=current(),names=picks.map((x,i)=>x.label+
    (picks[0].key===picks[1].key?(i?T(' · 蓝车',' · Blue'):T(' · 红车',' · Red')):''));
   const live=()=>active()&&task===token;
   say('');lock(true);
   const count=item?L.heats+1:1;
   const caption=make('span'),meter=make('progress');
   const stop=button('aiLink',T('取消','Cancel'),()=>{task=null;lock(false);pair();say('')});
   const progress=make('div','aiProgress');
   progress.append(caption,stop,meter);stage.replaceChildren(progress);
   stage.scrollIntoView({block:'nearest'});
   const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   try{
    const series=item?L.qualify(sim,item.driver):null;
    let job=series?.next(),i=0,output;
    do{
     const race=item?job.value:DriverRace.create(sim,picks.map(p=>p.driver));
     caption.textContent=item?T('正在评测 ','Testing ')+item.label+'  ·  '+(i+1)+' / '+count:T('正在生成双车回放…','Preparing replay…');
     do{
      meter.value=(i+race.time/240)/count;
      await frame();
      if(!live())return;
      const until=performance.now()+7;
      do{output=race.advance(24)}while(!output&&performance.now()<until)
     }while(!output);
     i++;
     if(series)job=series.next(output)
    }while(series&&!job.done);
    if(!live())return;
    task=null;lock(false);
    if(item){
     const id=scoreKey(sim,item.key);
     scores.set(id,job.value);expanded=null;
     render();
     const saved=save('score.'+id,job.value);
     say(item.label+T(' · 评测完成，',' · Finished, ')+job.value.points+T(' 分',' pts')+
       (saved?'':T('。成绩仅在本页有效。',' · Session only.')),!saved)
    }else{
     last={track:sim.id,keys:selection.slice(),results:output.results,winner:output.winner};
     pair();
     watch(output,names,()=>stage.querySelector('.aiPlay')?.focus({preventScroll:true}))
    }
   }catch(err){
    if(active()&&(!task||task===token)){task=null;lock(false);pair();say(err.message,true)}
   }
  }
  if(input)input.onchange=async()=>{
   const file=input.files?.[0];input.value='';
   if(!file||task)return;
   const token=task={};add.disabled=true;
   try{
    if(file.size>D.fileLimit)throw Error(T('车手文件不能超过 1 MiB。','Driver file exceeds 1 MiB.'));
    const raw=await file.text();
    if(!active()||task!==token)return;
    const driver=D.parse(raw,file.name),id=tag(driver);
    const known=id===tag(sample)?sample:garage.get(id);
    if(known&&canonical(known)!==canonical(driver))
     throw Error(T('该车手已有同号版本，请增大文件中的 revision。','That revision is taken. Increase revision in the file.'));
    const saved=id===tag(sample)||save('car.'+id,driver);
    if(!known)garage.set(id,driver);
    choose(0,id);expanded=null;
    notice=driver.name+(known?T(' 已选为红车。',' selected in red.'):T(' 已导入。可直接观战，或参加积分赛。',' imported. Watch a race or qualify.'));
    if(!saved)notice+=T(' 存储不足，仅在本页有效。',' Session only. Storage unavailable.');
    if(!D.supports(driver,sim)){changeTrack(driver.tracks[0].id);return}
    render();say(notice,!saved);notice=''
   }catch(err){if(active())say(err.message,true)}
   finally{if(task===token){task=null;add.disabled=false}}
  };
  render();say(notice);notice='';
 }
 window.DriverBoard={mount,watchOnly};
})();
