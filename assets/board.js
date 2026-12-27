// Shared scores are posted explicitly to the room host. File exchanges and
// offline scores belong to a separate on-device leaderboard.
(() => {
'use strict';
const $=id=>document.getElementById(id), T=window.kartT;
const dialog=$('leaderboard'), body=$('boardBody'), msg=$('boardMsg');
const scrollBox=$('boardScroll');
const back=$('boardBack'), me=$('boardMe'), close=$('boardClose');
const clock=ms=>RaceTiming.time(ms/1000);
const sourceName=s=>s==='trial'?T('计时赛','Time trial'):s==='online'?T('多人对战','Multiplayer'):T('AI 对战','Race AI');
const pocket=new Map(),runs=new WeakMap();
const postLabel=()=>localOnly?T('保存成绩','Save result'):mode==='race'?T('上传成绩','Post race'):T('上传圈速','Post lap');
const raceKey=sim=>'apex.raceTotal.'+sim.rules+'.'+sim.recordId;
const ms=t=>Math.round(t*1000);
const faster=(a,b)=>a&&(!b||a.timeMs<b.timeMs||a.timeMs===b.timeMs&&a.ghost&&!b.ghost);
function raceBest(sim){
 const key=raceKey(sim),memory=pocket.get(key);
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(['solo','online'].includes(saved?.source)&&Number.isSafeInteger(saved.timeMs)&&saved.timeMs>0&&
     saved.lapsMs?.length===sim.laps&&saved.lapsMs.every(t=>Number.isSafeInteger(t)&&t>0))
   return faster(memory,saved)?memory:saved
 }catch{}
 return memory
}
function laps(car,source){
 return car.lapTimes.map((t,i)=>({index:i,timeMs:ms(t),source}))
  .filter(lap=>lap.timeMs>0&&!car.invalidLaps.includes(lap.index+1))
  .sort((a,b)=>a.timeMs-b.timeMs)
}
function keepRace(sim,source,replay,player,state,awakeningWin=false){
 if(!['solo','online'].includes(source))return;
 const car=state.cars[player];
 if(!Number.isFinite(car.finish)||car.lapTimes.length!==sim.laps)return;
 const race={source,timeMs:ms(car.finish),lapsMs:car.lapTimes.map(ms),ghost:null};
 if(source==='solo'&&awakeningWin)race.awakeningWin=true;
 // The result button always refers to this run, even if the local best is faster.
 try{race.ghost=KartTape.raceFilm(sim,replay,player,state)}catch{}
 runs.set(replay,race);
 if(!faster(race,raceBest(sim)))return;
 const key=raceKey(sim);
 try{localStorage.setItem(key,JSON.stringify(race));pocket.delete(key)}
 catch{
  pocket.set(key,race);
  // Keep the time across reloads if this browser only has space for the splits.
  try{localStorage.setItem(key,JSON.stringify({...race,ghost:null}))}catch{}
 }
}
function localBest(sim,mode){
 if(mode==='race')return raceBest(sim);
 const saved=RaceTiming.best(sim.id),own=KartTape.best(sim);
 const timeMs=ms(Math.min(saved?.lap??Infinity,own??Infinity));
 if(Number.isFinite(timeMs))return {source:'trial',timeMs,ghost:ms(own)===timeMs?KartTape.exportGhost(sim):null}
}

let courses,play,challenge,track,mode,page,session,accountKey,origin,requestId=0,busy=false;
const pageSize=20;
const init=(routes,watch,chase)=>{courses=routes;play=watch;challenge=chase};
const errors={
 name:T('昵称限 2–16 个字，可用汉字、字母、数字、下划线或短横线。','Use 2–16 letters, digits, underscores or hyphens.'),
 taken:T('这个昵称已经有人使用，请换一个。','That nickname is taken. Choose another.'),
 auth:T('本机凭证已失效，请确认连接的是原来的服务器。','This account is unavailable. Check your original server address.'),
 missing:T('找不到这位车手或该回放已被更新，请刷新榜单。','Driver or replay not found. Refresh the board.'),
 invalid:T('成绩数据不完整，请重新完成比赛或计时圈。','Incomplete result. Finish a new race or timed lap.'),
 rules:T('游戏版本不同，请刷新并使用同版服务器。','Version mismatch. Refresh and use a matching server.'),
 ghost:T('回放不完整，可取消附带回放再上传。','Incomplete replay. Try posting without the replay.'),
 limit:T('请求过多或存储已满，请稍后重试。','Too many requests or no space left. Try again later.'),
 storage:T('请检查浏览器存储权限和剩余空间。','Check browser storage permissions and free space.'),
 unavailable:T('无法连接排行榜，请检查游戏服务器。','Cannot reach the leaderboard. Check the game server.'),
 playback:T('无法播放这段回放，请刷新榜单再试。','Cannot play this replay. Refresh the board and retry.')
};
function notify(err){
 msg.textContent=Object.hasOwn(errors,err.message)?errors[err.message]:errors.unavailable;
 msg.scrollIntoView({block:'nearest'})
}
function make(tag,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!==undefined)el.textContent=text;
 return el
}
function icon(id){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const use=document.createElementNS(svg.namespaceURI,'use');
 svg.setAttribute('class','ico');svg.setAttribute('aria-hidden','true');
 use.setAttribute('href','#'+id);svg.append(use);return svg
}
function button(cls,label,fn,symbol){
 const b=make('button',cls,label);b.type='button';b.onclick=fn;
 if(symbol)b.prepend(icon(symbol));
 return b
}
function identify(){
 try{
  const value=JSON.parse(localStorage.getItem(accountKey));
  if(typeof value?.token==='string'&&typeof value.name==='string')return value
 }catch{}
 return null
}
function title(label,prev){
 $('boardTitle').textContent=label;
 back.hidden=!prev;back.onclick=prev||null;
 $('boardRefresh').hidden=true;
 me.hidden=!session||!!prev||origin==='run';
 me.textContent=session?.name||'';
 me.onclick=()=>profile(session.name);
 body.replaceChildren();msg.textContent='';scrollBox.scrollTop=0;
 dialog.classList.toggle('aiBoard',false);
 dialog.classList.toggle('compactBoard',origin==='run'||!!prev);
 if(dialog.open)close.focus({preventScroll:true})
}
function working(value){
 busy=value;close.disabled=value;back.disabled=value;
 dialog.setAttribute('aria-busy',String(value))
}
dialog.oncancel=e=>{if(busy)e.preventDefault()};
function dismiss(){if(dialog.open){++requestId;dialog.close()}}
close.onclick=dismiss;
dialog.addEventListener('click',e=>{
 if(e.target!==dialog||busy)return;
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()
});
function visible(id){return id===requestId&&dialog.open}
async function api(path,data,token){
 const signal=new AbortController(),timer=setTimeout(()=>signal.abort(),12000);
 try{
  const headers={Accept:'application/json'};
  if(data)headers['Content-Type']='application/json';
  if(token)headers.Authorization='Bearer '+token;
  const r=await fetch(path,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,
   redirect:'error',mode:'same-origin',cache:'no-store',signal:signal.signal});
  const json=await r.json();
  if(!r.ok)throw Error(json.error||'unavailable');
  return json
 }finally{clearTimeout(timer)}
}
function empty(heading,copy){
 const box=make('div','boardEmpty');
 box.append(icon('trophy'),make('strong','',heading),make('p','',copy));
 return box
}
// File imports live only in this browser. Never use a file nickname as a
// server credential, or claim a remote name while reading a replay.
const P=KartPortable, friends=KartFriends;
const localIdentityKey='apex.friends.name',preferredKey='apex.export.name';
let localOnly=true,preferLocal=false,server=null;
function savedName(key){
 try{return P.name(localStorage.getItem(key))}catch{return ''}
}
function rememberName(value){
 try{localStorage.setItem(preferredKey,P.name(value))}catch{}
}
function nickname(){
 return session?.name||savedName(localIdentityKey)||savedName(preferredKey)
}
function selectScope(local){
 localOnly=local||!server;
 accountKey=localOnly?null:server.key;
 const name=savedName(localIdentityKey);
 session=localOnly?(name?{name}:null):identify();
 if(session)rememberName(session.name);
 shareRoot=localOnly?null:server.shareRoot
}
function download(data,filename){
 const link=make('a');
 link.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:'application/json'}));
 link.download=filename;
 document.body.append(link);
 try{link.click()}finally{
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }
}
function shareFile(entry,owner){
 if(!entry?.ghost)return;
 return {name:owner||nickname(),save(value){
  const record={...entry,name:P.name(owner||value)};
  const file=P.ghostFile(record);
  download(file,P.fileName(record));
  if(!owner)rememberName(record.name)
 }}
}
function shareRace(sim,replay){
 const race=runs.get(replay);
 if(race)return shareFile({...race,track:sim.id,mode:'race'})
}
function enterName(label,copy,action,onSubmit,prev){
 title(label,prev);
 const form=make('form','fileNameForm');
 const input=field('boardName','text',T('输入昵称','Driver nickname'));
 const send=button('boardSubmit',action);
 send.type='submit';
 form.append(make('p','accountNote',copy),input,send);
 body.append(form);
 form.onsubmit=e=>{
  e.preventDefault();
  try{onSubmit(P.name(input.value))}catch(err){notify(err);input.focus()}
 };
 input.focus()
}
function exportTrial(sim){
 const ghost=KartTape.exportGhost(sim);
 if(!ghost)return;
 const entry={track:sim.id,mode:'trial',source:'trial',timeMs:ms(KartTape.best(sim)),ghost};
 const share=shareFile(entry);
 if(share.name){
  try{share.save(share.name);return}catch{}
 }
 ++requestId;origin='run';working(false);
 if(!dialog.open)dialog.showModal();
 enterName(T('导出影子','Export ghost'),T('昵称会随影子一起分享。','Your nickname travels with this ghost.'),
  T('保存影子文件','Save ghost file'),name=>{share.save(name);dismiss()})
}
function openBoardView(local,run){
 selectScope(local);
 return run?upload(run):list()
}
async function open(sim,category,run){
 track=sim.id;mode=category;page=0;origin=run?'run':'lobby';
 const id=++requestId;
 session=null;server=null;working(false);
 title(run?T('保存成绩','Save result'):T('竞速排行榜','Leaderboard'));
 if(!dialog.open)dialog.showModal();
 if(!/^https?:$/.test(location.protocol)||location.hostname.endsWith('.github.io')){
  return openBoardView(true,run)
 }
 body.append(make('p','boardLoading',T('正在连接…','Connecting…')));
 try{
  const info=await api('/info?board=1');
  if(!visible(id))return;
  if(!info.leaderboard||!info.boardId||info.rules!==sim.rules)throw Error('unavailable');
  const shareRoot=info.urls?.[0]||(!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)?location.origin:null);
  server={key:'apex.driver.'+info.boardId,shareRoot};
 }catch{
  if(!visible(id))return
 }
 return openBoardView(preferLocal,run)
}
function post(sim,source,car,replay,trial){
 if(source!=='trial'){
  const race=runs.get(replay);
  if(race)open(sim,'race',[race]);
  return
 }
 const options=laps(car,source);
 if(!options.length)return;
 const best=localBest(sim,'trial');
 const last=options.reduce((a,b)=>a.index>b.index?a:b);
 for(const item of options){
  item.getGhost=()=>item===last?trial.lastGhost():best?.timeMs===item.timeMs?best.ghost:null
 }
 if(best&&best.timeMs<options[0].timeMs)options.push(best);
 open(sim,'trial',options)
}
const firstWin=row=>row.id==='!0811-first-win';
const sequence=row=>firstWin(row)?T('首位战胜觉悟 AI','First to beat Awakening AI'):'#'+String(row.seq??1).padStart(2,'0');
function driverRow(row,leader,profileView){
 const special=firstWin(row)||row.awakeningWin===true;
 const item=make('div','leaderRow'+(session?.name===row.name?' mine':'')+(special?' awakeningWin':''));
 const rank=make('b','boardRank',row.rank);
 if(row.rank<=3)rank.dataset.place=row.rank;
 const who=make('div','lapOwner');
 if(profileView)who.append(make('strong','',courses[row.track][0]));
 else{
  const openDriver=button('boardDriver',row.name,()=>profile(row.name));
  openDriver.title=row.name;
  who.append(openDriver)
 }
 const detail=make('div','boardSource');
 const badge=make('span',firstWin(row)?'boardFirstWin':'boardSeq',sequence(row));badge.title=badge.textContent;
 if(firstWin(row))badge.prepend(icon('trophy'));
 else detail.append(make('small','',special?T('战胜觉悟 AI','Beat Awakening AI'):sourceName(row.source)));
 detail.append(badge);
 who.append(detail);
 const t=make('div','lapClock');
 t.append(make('strong','',clock(row.timeMs)));
 if(!profileView)t.append(make('small','',row.timeMs===leader?T('最快','Fastest'):'+'+((row.timeMs-leader)/1000).toFixed(3)));
 item.append(rank,who,t);
 if(row.hasGhost){
  const b=button('boardPlay',T('回放','Replay'),()=>watch(row,b),'play');
  b.setAttribute('aria-label',row.name+' · '+clock(row.timeMs)+' · '+b.textContent);
  b.title=b.textContent;
  const actions=make('div','boardActions');
  actions.append(b);
  if(challenge){
   const chase=button('boardChase',T('挑战','Race'),()=>watch(row,chase,true));
   chase.title=T('挑战这位车手','Race this driver');
   chase.setAttribute('aria-label',chase.title+' · '+row.name+' · '+clock(row.timeMs));
   actions.append(chase)
  }
  item.append(actions)
 }else item.append(make('small','noReplay',T('无回放','No replay')));
 return item
}
async function watch(row,b,chase=false){
 const id=++requestId;
 b.disabled=true;msg.textContent=T('载入回放…','Loading replay…');
 try{
  const ghost=localOnly?await friends.replay(row.id):(await api('/api/replay?id='+encodeURIComponent(row.id))).ghost;
  if(!visible(id))return;
  const sim=Sim.forTrack(row.track),duel=row.mode==='race';
  const lap=duel?KartTape.readRaceFilm(sim,ghost):KartTape.readBoardGhost(sim,ghost);
  // A rival may finish later, so the film may outlast the posted time.
  const time=duel?lap?.state.cars[lap.player].finish:lap?.duration;
  if(ms(time)!==row.timeMs||(!duel&&lap.mode!==row.mode))throw Error('playback');
  const tape={duration:lap.duration,sample:t=>lap.track.sample(t),shareGhost:shareFile({...row,ghost},row.name)};
  if(duel)Object.assign(tape,{state:lap.state,player:lap.player});
  const scroll=scrollBox.scrollTop;
  msg.textContent='';dialog.close();
  function resume(){
   // The driver may have saved a new personal time from the pause menu.
   if(b.isConnected===false)return open(sim,row.mode);
   if(!dialog.open)dialog.showModal();
   scrollBox.scrollTop=scroll;b.disabled=false;b.focus({preventScroll:true})
  }
  try{(chase?challenge:play)(sim,tape,row,resume)}catch{resume();throw Error('playback')}
 }catch(err){if(visible(id))notify(err)}
 finally{b.disabled=false}
}
async function exportResult(row,button){
 const id=requestId;
 button.disabled=true;
 try{
  if(row.hasGhost){
   const ghost=localOnly?await friends.replay(row.id):(await api('/api/replay?id='+encodeURIComponent(row.id))).ghost;
   if(visible(id))shareFile({...row,ghost},row.name).save()
  }else{
   download(P.encode([row]),'Apex-'+row.name+'-0'+(row.track+1)+'-'+row.mode+'-'+sequence(row).slice(1)+'-'+row.timeMs+'.json')
  }
 }catch(err){if(visible(id))notify(err)}
 finally{button.disabled=false}
}
function recordTools(row,onRemove){
 const tools=make('div','recordTools');
 const save=button('recordSave',T('导出记录','Export result'),()=>exportResult(row,save),'saveBoard');
 const remove=button('recordDelete',T('删除','Delete'),confirm);
 const label=row.name+' · '+sequence(row)+' · '+clock(row.timeMs);
 for(const b of [save,remove])b.setAttribute('aria-label',b.textContent+' · '+label);
 function reset(){
  tools.replaceChildren(save);
  if(!firstWin(row)&&(localOnly||session?.name===row.name))tools.append(remove)
 }
 function confirm(){
  if(busy)return;
  const stop=button('recordCancel',T('取消','Cancel'),()=>{reset();remove.focus({preventScroll:true})});
  const yes=button('recordConfirm',T('确认删除','Confirm deletion'),async()=>{
   const id=requestId;
   if(busy||!visible(id)||tools.isConnected===false)return;
   working(true);yes.disabled=stop.disabled=true;
   try{
    if(localOnly)await friends.remove(row.id);
    else await api('/api/remove',{id:row.id},session.token);
    if(visible(id))await onRemove()
   }catch(err){if(visible(id)){notify(err);reset()}}
   finally{working(false)}
  });
  tools.replaceChildren(make('span','',row.hasGhost?T('删除这条成绩及回放？','Delete this result and its replay?'):T('删除这条成绩？','Delete this result?')),stop,yes);
  stop.focus({preventScroll:true})
 }
 reset();return tools
}
async function profile(name,offset=0,scroll=0){
 const id=++requestId;
 title(T('车手记录','Driver profile'),list);
 const heading=make('div','profileHeading');
 heading.append(make('strong','',name));
 body.append(heading);
 try{
  const player=localOnly?await friends.profile(name):await api('/api/player?name='+encodeURIComponent(name));
  if(!visible(id))return;
  heading.children[0].textContent=player.name;
  const count=make('small');
  heading.append(count);
  const records=player.records;
  let start=0;
  function draw(){
   count.textContent=T('{n} 条成绩','Results · {n}',{n:records.length});
   body.replaceChildren(heading);
   if(!records.length)body.append(make('p','boardLoading',T('还没有上传记录。','No results posted yet.')));
   for(const row of records.slice(start,start+pageSize)){
    body.append(driverRow(row,null,true));
    if(row.mode==='race')body.append(splits(row.lapsMs));
    body.append(recordTools(row,()=>{
     if(records.length===1)return list()
     // Removal can promote other drivers. Reload the profile for current ranks.
     return profile(player.name,start,scrollBox.scrollTop)
    }))
   }
   if(records.length>pageSize){
    const nav=make('div','boardPages');
    const prev=button('',T('上一页','Previous'),()=>{start-=pageSize;draw();scrollBox.scrollTop=0});
    const next=button('',T('下一页','Next'),()=>{start+=pageSize;draw();scrollBox.scrollTop=0});
    prev.disabled=!start;next.disabled=start+pageSize>=records.length;
    nav.append(prev,make('span','',(1+start/pageSize)+' / '+Math.ceil(records.length/pageSize)),next);
    body.append(nav)
   }
  }
  start=Math.min(offset,Math.max(0,Math.floor((records.length-1)/pageSize)*pageSize));
  draw();scrollBox.scrollTop=scroll
 }catch(err){if(visible(id))notify(err)}
}
function segmented(){
 const tabs=make('div','boardTabs');
 tabs.id='boardModes';
 for(const [m,label] of [['race',T('对战榜','Races')],['trial',T('计时榜','Time trial')],['drivers',T('AI 车手','AI drivers')]]){
  const b=button('',label,()=>{
   if(mode!==m){mode=m;page=0;list()}
  });
  b.dataset.mode=m;b.setAttribute('aria-pressed',m===mode);tabs.append(b)
 }
 return tabs
}
function field(id,type,placeholder){
 const input=make('input');input.id=id;input.type=type;input.required=true;
 input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;
 input.maxLength=32;input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);
 return input
}
let shareRoot;
async function copyBoard(b){
 const url=new URL(location.pathname,shareRoot);
 url.searchParams.set('board',mode);url.searchParams.set('track',track);
 try{
  await navigator.clipboard.writeText(url.href);
  b.textContent=T('已复制','Copied');
  setTimeout(()=>{b.textContent=T('复制榜单链接','Copy link')},2000)
 }catch{
  const input=field('boardLink','text',T('榜单地址','Board link'));
  input.readOnly=true;input.value=url.href;
  msg.replaceChildren(input);input.select()
 }
}
function fileTools(){
 const bar=make('div','boardFiles');
 if(server){
  const picker=make('select');picker.id='boardScope';
  picker.setAttribute('aria-label',T('选择榜单','Leaderboard source'));
  picker.add(new Option(T('共享榜','Shared'),'host',false,!localOnly));
  picker.add(new Option(T('本机榜','Local'),'local',false,localOnly));
  picker.onchange=()=>{preferLocal=picker.value==='local';page=0;openBoardView(preferLocal)};
  bar.append(picker)
 }else bar.append(make('strong','',T('本机榜','Local')));
 const input=make('input');
 input.id='boardFile';input.multiple=true;input.type='file';input.hidden=true;input.accept='.json,application/json';
 const loadFile=button('',T('导入文件','Import'),()=>input.click(),'uploadLap');
 loadFile.id='boardImport';loadFile.title=T('导入排行榜或影子文件','Import a leaderboard or ghost');
 input.onchange=()=>{
  const files=Array.from(input.files||[]);input.value='';
  if(files.length)return readImport(files)
 };
 const saveFile=button('',T('导出全榜','Export all'),()=>exportBoard(saveFile),'saveBoard');
 saveFile.id='boardExport';
 saveFile.title=T('导出所有赛道的成绩和已分享的回放','All tracks, including shared replays');
 bar.append(input,loadFile,saveFile);
 return bar
}
async function exportBoard(b){
 const id=requestId;
 b.disabled=true;
 msg.textContent=T('正在打包成绩与回放…','Preparing scores and replays…');
 try{
  let data;
  if(localOnly){
   data=await friends.exportAll()
  }else{
   const response=await fetch('/api/board-export',{mode:'same-origin',cache:'no-store',redirect:'error'});
   if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))
    throw Error(response.status===429?'limit':'unavailable');
   data=await response.blob()
  }
  if(!visible(id))return;
  download(data,'Apex-'+(localOnly?'Local':'Shared')+'-Leaderboard.json');
  msg.textContent=''
 }catch(err){if(visible(id))notify(err)}
 finally{b.disabled=false}
}
function importError(err){
 const messages={
  invalid:T('请选择排行榜或影子文件。','Choose a leaderboard or ghost file.'),
  name:T('文件中的昵称无效。','The file contains an invalid nickname.'),
  rules:T('这份成绩使用了不同的比赛规则。','Different racing rules.'),
  ghost:T('回放不完整，或与成绩不符。','Replay is incomplete or does not match the time.'),
  track:T('影子与当前赛道版本不匹配。','Track version mismatch.'),
  limit:T('文件过大，或合并后超过榜单容量。','File or combined leaderboard is too large.')
 };
 if(err.message==='storage'){notify(err);return}
 msg.textContent=Object.hasOwn(messages,err.message)?messages[err.message]:messages.invalid
}
async function readImport(files){
 if(files.some(f=>f.name?.endsWith('.kartai.json'))){
  msg.textContent=DriverBoard.watchOnly
   ?T('请在电脑端官网的「AI 车手」中导入车手。','Import AI drivers on the desktop site.')
   :T('请切换到「AI 车手」，再点「导入车手」。','Select AI drivers, then Import driver.');
  return
 }
 const id=++requestId;
 const label=T('导入本机榜','Import to local board');
 title(label,list);
 body.append(make('p','boardLoading',T('正在核对成绩…','Checking results…')));
 try{
  if(files.length>P.rowLimit||files.reduce((n,f)=>n+f.size,0)>P.fileLimit)throw Error('limit');
  const batch=[];
  for(const file of files){
   const text=await file.text();
   if(!visible(id))return;
   let rows;
   try{rows=P.read(text)}
   catch(err){
    if(err.message!=='name'||files.length>1)throw err;
    const raw=JSON.parse(text.replace(/^\uFEFF/,''));
    if(raw.nickname!==undefined||!['apex-kart-race','apex-kart-ghost'].includes(raw.format))throw err;
    enterName(label,T('这段影子没有署名，请填写车手昵称。','This ghost is unsigned. Enter the driver’s nickname.'),
     T('预览成绩','Preview result'),name=>previewImport(P.read(text,name)),list);
    return
   }
   if(batch.length+rows.length>P.rowLimit)throw Error('limit');
   batch.push(...rows)
  }
  await previewImport(batch)
 }catch(err){
  if(!visible(id))return;
  body.replaceChildren();importError(err)
 }
}
async function previewImport(rows){
 const id=++requestId;
 title(T('导入本机榜','Import to local board'),list);
 if(!rows.length){body.append(empty(T('榜单是空的','Empty leaderboard'),T('换一份文件试试。','Try another file.')));return}
 try{
  const plan=await friends.plan(rows);
  if(!visible(id))return;
  const first=rows[0],single=rows.length===1;
  if(single){
   body.append(stamp(Sim.forTrack(first.track),first));
   if(first.mode==='race')body.append(splits(first.lapsMs))
  }
  const count=rows.filter(r=>r.ghost).length;
  const card=make('div','importCard');
  card.append(make('strong','',single?first.name:T('{n} 条成绩','Results · {n}',{n:rows.length})),
   make('span','',T('{n} 段回放','Replays · {n}',{n:count})));
  const changes=make('div','importChanges');
  for(const [value,label] of [[plan.added,T('新增','New')],[plan.improved,T('刷新','Faster')],
    [plan.attached,T('补回放','Replays')],[plan.skipped,T('跳过','Skipped')]]){
   const part=make('div');
   part.append(make('b','',value),make('small','',label));
   changes.append(part)
  }
  const hint=make('p','accountNote',T('同一车手的不同成绩会分别保留。导入只影响本机榜。','Each run is saved separately on this device. Duplicates are skipped.'));
  const changed=plan.added+plan.improved+plan.attached>0;
  const confirm=button('boardSubmit',changed?T('确认导入','Import'):T('查看本机榜','View local board'),async()=>{
   if(busy)return;
   working(true);confirm.disabled=true;
   try{
    if(changed)await friends.commit(rows);
    if(!visible(id))return;
    preferLocal=true;selectScope(true);
    const target=rows.find(r=>r.track===track&&r.mode===mode)||first;
    track=target.track;mode=target.mode;page=0;
    working(false);list()
   }catch(err){if(visible(id))importError(err)}
   finally{working(false);confirm.disabled=false}
  });
  confirm.id='boardConfirm';
  const panel=make('div','importPanel');
  panel.append(card,changes,hint,confirm);body.append(panel);
  confirm.focus({preventScroll:true})
 }catch(err){if(visible(id))importError(err)}
}
async function saveLocal(payload,name){
 const active=savedName(localIdentityKey);
 if(active&&active!==name)throw Error('taken');
 const row=P.row({...payload,name});
 if(!active){
  try{localStorage.setItem(localIdentityKey,name)}catch{throw Error('storage')}
 }
 let report;
 try{report=await friends.commit([row])}
 catch(err){
  if(!active&&savedName(localIdentityKey)===name){
   try{localStorage.removeItem(localIdentityKey)}catch{}
  }
  throw err
 }
 session={name};rememberName(name);
 return {record:report.record,status:report.skipped?'skipped':report.attached?'attached':'posted'}
}
async function list(){
 const id=++requestId;
 title(T('竞速排行榜','Leaderboard'));
 const drivers=mode==='drivers';
 $('boardRefresh').hidden=drivers;$('boardRefresh').onclick=list;
 if(drivers)me.hidden=true;
 const sim=Sim.forTrack(track),local=!drivers&&localBest(sim,mode);
 const hero=make('div','boardHero');
 const photo=make('img');photo.src='assets/'+courses[track][2]+'.webp';photo.alt='';
 const picker=make('select');picker.id='boardTrack';picker.setAttribute('aria-label',T('选择赛道','Select circuit'));
 courses.forEach(([name],i)=>picker.add(new Option(name,i,false,i===track)));
 picker.onchange=()=>{track=Number(picker.value);page=0;list()};
 const route=make('label','boardRoute');
 route.append(make('small','',T('赛道','Circuit')+' 0'+(track+1)),picker,icon('next'));
 hero.append(photo,route);
 if(drivers){
  dialog.classList.toggle('aiBoard',true);
  const panel=make('div','aiPanel');
  body.append(hero,segmented(),panel);
  DriverBoard.mount({panel,sim,hero,make,icon,button,clock,download,
   active:()=>visible(id),
   changeTrack(value){track=value;list()},
   watch(result,names,restore){
    const scroll=scrollBox.scrollTop;
    const tape=result.replay;
    tape.state=result.state;
    dialog.close();
    const resume=()=>{
     if(requestId!==id||dialog.open)return;
     dialog.showModal();restore();scrollBox.scrollTop=scroll
    };
    try{play(sim,tape,{driverNames:names,source:'drivers',watchOnly:DriverBoard.watchOnly},resume)}
    catch{resume();throw Error(errors.playback)}
   }
  });
  return
 }
 if(local){
  const uploadBest=button('postBest',postLabel(),()=>upload([local]),'uploadLap');
  uploadBest.id='boardUpload';
  const best=make('div','boardBest');
  best.append(make('small','',mode==='race'?T('本机三圈最佳','Best race'):T('本机最佳','Local best')),make('strong','',clock(local.timeMs)),uploadBest);
  hero.append(best)
 }
 const tools=make('div','boardTools'),search=make('form','findDriver');
 const name=field('boardSearch','search',T('查找昵称','Find driver'));
 const submit=button('', '',null,'findDriver');submit.type='submit';submit.setAttribute('aria-label',T('搜索','Search'));
 search.append(name,submit);
 search.onsubmit=e=>{e.preventDefault();if(name.value.trim())profile(name.value.trim())};
 tools.append(fileTools(),search);
 const table=make('div','boardRows');
 const note=make('div','boardNote');
 const helper=localOnly?T('点昵称，导出或删除单条成绩。','Select a driver to export or delete a result.')
  :local?T('点击昵称，查看该车手的所有记录。','Select a driver to see their records.')
  :mode==='trial'?T('跑完有效圈后，在计时暂停页上传。','Complete a valid lap, then pause to post it.')
  :T('跑完三圈后，在成绩页上传总用时。','Finish all three laps to post your race time.');
 note.append(make('span','',helper));
 if(shareRoot)note.append(button('',T('复制榜单链接','Copy link'),e=>copyBoard(e.currentTarget)));
 body.append(hero,segmented(),tools,table,note);
 table.append(make('p','boardLoading',T('读取成绩…','Loading results…')));
 try{
  const data=localOnly?await friends.list(track,mode,page*pageSize,pageSize):await api('/api/board?track='+track+'&mode='+mode+'&limit='+pageSize+'&offset='+page*pageSize);
  if(!visible(id))return;
  if(page&&!data.rows.length){page=0;return list()}
  table.replaceChildren();
  if(!data.rows.length){
   table.append(empty(T('等待第一位车手','Set the first time'),localOnly?
    T('跑出自己的成绩，或导入好友发来的文件。','Set a time or import a friend’s file.'):local?
    T('可以上传本机最佳成绩，留下你的第一条记录。','Post your local best to start the board.'):
    T('这条赛道还没有人上传这个组别的成绩。','No results posted in this category yet.')))
  }else{
   const names=make('div','leaderRow boardLabels');
   for(const label of [T('名次','Rank'),T('车手','Driver'),mode==='race'?T('三圈总用时','3-lap time'):T('圈速','Lap time'),T('影子','Ghost')])names.append(make('span','',label));
   table.append(names);
   for(const row of data.rows)table.append(driverRow(row,data.leaderMs??data.rows[0].timeMs,false))
  }
  if(data.total>pageSize){
   const footer=make('div','boardPages');
   const before=button('',T('上一页','Previous'),()=>{page--;list()});
   const after=button('',T('下一页','Next'),()=>{page++;list()});
   before.disabled=page===0;after.disabled=(page+1)*pageSize>=data.total;
   footer.append(before,make('span','',(page+1)+' / '+Math.ceil(data.total/pageSize)),after);
   table.append(footer)
  }
 }catch(err){
  if(!visible(id))return;
  table.replaceChildren(button('boardSoft',T('重新加载','Reload'),list));notify(err)
 }
}
function splits(times){
 const strip=make('div','raceSplits');
 times.forEach((time,i)=>{
  const cell=make('div',time===Math.min(...times)?'quickest':'');
  cell.append(make('small','',T('第 {n} 圈','Lap {n}',{n:i+1})),make('strong','',clock(time)));
  strip.append(cell)
 });
 return strip
}
function stamp(sim,lap){
 const hero=make('div','boardHero boardStamp');
 const image=make('img');image.src='assets/'+courses[sim.id][2]+'.webp';image.alt='';
 const desc=make('div');
 desc.append(make('small','',courses[sim.id][0]+' · '+sourceName(lap.source)+(lap.lapsMs?T(' · 三圈总用时',' · 3-lap time'):'')),make('strong','',clock(lap.timeMs)));
 hero.append(image,desc);return hero
}
function upload(options){
 ++requestId;
 const sim=Sim.forTrack(track),fromList=origin==='lobby';
 title(postLabel(),fromList?list:null);
 const form=make('form','postForm');
 const select=make('select');select.id='boardLap';select.hidden=options.length===1;
 select.setAttribute('aria-label',T('选择单圈','Choose a lap'));
 for(const [i,lap] of options.entries()){
  const label=lap.index==null?T('本机最佳','Local best'):T('第 {n} 圈','Lap {n}',{n:lap.index+1});
  select.add(new Option(label+'  ·  '+clock(lap.timeMs)+(i===0&&lap.index!=null?T('　个人最快圈','　Session best'):''),i))
 }
 const line=make('label','shareGhost');
 const check=make('input');check.type='checkbox';check.id='boardGhost';
 const explanation=make('small');
 const caption=make('div');caption.append(make('strong','',mode==='race'?T('附带双车回放','Share both karts’ replay'):T('附带影子回放','Share a ghost replay')),explanation);
 line.append(caption,check);
 let preview=stamp(sim,options[0]),lap,ghost;
 function choose(){
  lap=options[select.selectedIndex];
  const next=stamp(sim,lap);preview.replaceWith(next);preview=next;
  ghost=lap.getGhost?lap.getGhost():lap.ghost;
  check.checked=localOnly&&!!ghost;check.disabled=!ghost;
  explanation.textContent=!ghost?T('回放不完整，仅保存成绩。','Replay unavailable. Time only.')
   :localOnly?T('保留回放，导出榜单时可一起分享。','Keep this replay for playback and sharing.')
   :mode==='race'?T('公开两车的整场轨迹和成绩，不含对手昵称。','Shares both karts’ paths and times. Your rival stays anonymous.')
   :T('其他人可以观看你这一圈的走线。','Other drivers can watch your line on this lap.')
 }
 select.onchange=choose;
 const identity=field('boardName','text',T('输入固定昵称','Choose a permanent nickname'));
 if(!session)identity.value=savedName(preferredKey);
 const hint=make('small','accountNote');hint.id='accountNote';
 identity.setAttribute('aria-describedby','accountNote');
 const send=button('boardSubmit','');send.type='submit';send.id='boardSend';
 function accountUI(){
  if(session){identity.value=session.name;identity.readOnly=true}
  if(localOnly){
   hint.textContent=session?T('保存至本机榜。','Saves to your local board.'):T('首次保存后，本机昵称固定。','Your local name is permanent once saved.');
   send.textContent=T('保存到本机榜','Save locally');return
  }
  hint.textContent=session?T('昵称和成绩会显示在共享榜上。','Your name and time will be visible on the shared board.')
   :T('昵称和成绩公开。昵称确认后不可改，清除网站数据会失去账号。','Names and times are public. Your name is permanent. Clearing site data removes account access.');
  send.textContent=session?postLabel():T('确认昵称并上传','Claim name and post')
 }
 const label=make('label','driverLabel',T('车手昵称','Driver nickname'));label.htmlFor=identity.id;
 accountUI();
 form.append(preview,select);
 if(mode==='race')form.append(splits(options[0].lapsMs));
 form.append(label,identity,hint,line,send);body.append(form);choose();
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy)return;
  const name=identity.value.normalize('NFKC').trim();
  if(!/^[\p{L}\p{Nd}_-]{2,16}$/u.test(name)){notify(Error('name'));identity.focus();return}
  const token=++requestId;
  const payload={rules:sim.rules,mode,source:lap.source,timeMs:lap.timeMs,track};
  if(lap.awakeningWin)payload.awakeningWin=true;
  if(mode==='race')payload.lapsMs=lap.lapsMs;
  if(check.checked&&ghost)payload.ghost=ghost;
  msg.textContent='';
  working(true);send.disabled=check.disabled=select.disabled=identity.disabled=true;
  send.textContent=localOnly?T('保存中…','Saving…'):T('上传中…','Posting…');
  try{
   let result;
   if(localOnly)result=await saveLocal(payload,name);
   else{
    const previous=identify();
    if(previous&&previous.token!==session?.token){
     session=previous;accountUI();
     msg.textContent=T('此浏览器已有账号，请确认后再上传。','An account was created in another tab. Confirm before posting.');
     return
    }
    if(!session){
     // Check storage before reserving a name. Never put the token in a URL.
     try{
      const test=accountKey+'.probe';
      localStorage.setItem(test,'0'.repeat(256));localStorage.removeItem(test)
     }catch{throw Error('storage')}
     session=await api('/api/register',{name});
     try{localStorage.setItem(accountKey,JSON.stringify(session))}catch{throw Error('storage')}
    }
    if(!visible(token))return;
    result=await api('/api/lap',{...payload,keepAll:true},session.token);
    rememberName(session.name);
   }
   const {status,record}=result;
   if(!visible(token))return;
   const done=make('div','boardDone');done.id='boardSuccess';
   const title=status==='skipped'?T('这条成绩已保存','Result already saved'):status==='slower'?T('已保留榜上最佳','Best result kept'):status==='attached'?T('已补上回放','Replay added'):localOnly?T('已保存到本机榜','Saved locally'):T('成绩已上传','Result posted');
   done.append(icon('trophy'),make('h4','',title),make('p','',record.name+'  '+sequence(record)+'  ·  '+T('第 {n} 名','Rank {n}',{n:record.rank})),
    make('strong','',clock(record.timeMs)),make('p','',courses[track][0]+' · '+sourceName(record.source)+' · '+(record.hasGhost?T('含回放','Replay available'):T('仅成绩','Time only'))));
   const end=button('boardSubmit',fromList?T('查看榜单','View board'):T('完成','Done'),fromList?()=>{page=0;list()}:dismiss);
   done.append(end);body.replaceChildren(done);scrollBox.scrollTop=0;end.focus({preventScroll:true})
  }catch(err){if(visible(token))notify(err)}
  finally{
   working(false);send.disabled=select.disabled=identity.disabled=false;check.disabled=!ghost;accountUI()
  }
 }
}
window.KartBoard={init,get open(){return dialog.open},close:dismiss,show:open,post,keepRace,shareRace,exportTrial};
})();
