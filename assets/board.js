// The room host owns the shared board. Local laps stay in this browser
// until a driver explicitly submits one, with or without its trajectory.
(() => {
'use strict';
const $=id=>document.getElementById(id), T=window.kartT;
const dialog=$('leaderboard'), body=$('boardBody'), msg=$('boardMsg');
const back=$('boardBack'), me=$('boardMe'), close=$('boardClose');
const clock=ms=>RaceTiming.time(ms/1000);
const sourceName=s=>s==='trial'?T('计时赛','Time trial'):s==='online'?T('多人对战','Multiplayer'):T('AI 对战','Race AI');
const pocket=new Map(),runs=new WeakMap();
const postLabel=()=>mode==='race'?T('上传成绩','Post race'):T('上传圈速','Post lap');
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
function keepRace(sim,source,replay,player,state){
 if(!['solo','online'].includes(source))return;
 const car=state.cars[player];
 if(!Number.isFinite(car.finish)||car.lapTimes.length!==sim.laps)return;
 const race={source,timeMs:ms(car.finish),lapsMs:car.lapTimes.map(ms),ghost:null};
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

let courses,play,track,mode,page,session,accountKey,origin,requestId=0,busy=false;
const pageSize=20;
const init=(routes,watch)=>{courses=routes;play=watch};
const errors={
 name:T('昵称限 2–16 个字，可用汉字、字母、数字、下划线或短横线。','Use 2–16 letters, digits, underscores or hyphens.'),
 taken:T('这个昵称已经有人使用，请换一个。','That nickname is taken. Choose another.'),
 auth:T('本机凭证已失效，请确认连接的是原来的服务器。','This account is unavailable. Check your original server address.'),
 missing:T('找不到这位车手或该回放已被更新，请刷新榜单。','Driver or replay not found. Refresh the board.'),
 invalid:T('成绩数据不完整，请重新完成比赛或计时圈。','Incomplete result. Finish a new race or timed lap.'),
 rules:T('游戏版本不同，请刷新并使用同版服务器。','Version mismatch. Refresh and use a matching server.'),
 ghost:T('回放不完整，可取消附带回放再上传。','Incomplete replay. Try posting without the replay.'),
 limit:T('请求过多或存储已满，请稍后重试。','Too many requests or no space left. Try again later.'),
 storage:T('请允许浏览器保存账号后再上传。','Allow browser storage to save your local account first.'),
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
 body.replaceChildren();msg.textContent='';dialog.scrollTop=0;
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
async function open(sim,category,run){
 track=sim.id;mode=category;page=0;origin=run?'run':'lobby';
 const id=++requestId;
 session=null;working(false);
 title(run?postLabel():T('竞速排行榜','Leaderboard'));
 if(!dialog.open)dialog.showModal();
 body.append(make('p','boardLoading',T('正在连接…','Connecting…')));
 try{
  if(!/^https?:$/.test(location.protocol)||location.hostname.endsWith('.github.io'))throw Error('static');
  const info=await api('/info?board=1');
  if(!visible(id))return;
  if(!info.leaderboard||!info.boardId)throw Error('unavailable');
  if(info.rules!==sim.rules)throw Error('rules');
  shareRoot=info.urls?.[0]||(!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)?location.origin:null);
  accountKey='apex.driver.'+info.boardId;
  session=identify();
  if(run)upload(run);else list()
 }catch(err){
  if(!visible(id))return;
  body.replaceChildren(empty(T('需要连接游戏服务器','Connect to a game server'),
   err.message==='rules'?errors.rules:T('请双击「启动游戏.cmd」，或打开房主分享的游戏地址。同一台服务器上的朋友可以互看成绩和回放。','Use the game launcher or your host’s game link. Drivers on the same server share a leaderboard and replays.')));
  if(err.message!=='static')body.append(button('boardSoft',T('重新连接','Retry'),()=>open(sim,category,run)))
 }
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
function driverRow(row,leader,profileView){
 const item=make('div','leaderRow'+(session?.name===row.name?' mine':''));
 const rank=make('b','boardRank',row.rank);
 if(row.rank<=3)rank.dataset.place=row.rank;
 const who=make('div','lapOwner');
 if(profileView)who.append(make('strong','',courses[row.track][0]));
 else{
  const openDriver=button('boardDriver',row.name,()=>profile(row.name));
  openDriver.title=row.name;
  who.append(openDriver)
 }
 who.append(make('small','',sourceName(row.source)));
 const t=make('div','lapClock');
 t.append(make('strong','',clock(row.timeMs)));
 if(!profileView)t.append(make('small','',row.timeMs===leader?T('最快','Fastest'):'+'+((row.timeMs-leader)/1000).toFixed(3)));
 item.append(rank,who,t);
 if(row.hasGhost){
  const b=button('boardPlay',T('回放','Replay'),()=>watch(row,b),'play');
  b.setAttribute('aria-label',row.name+' · '+clock(row.timeMs)+' · '+b.textContent);
  item.append(b)
 }else item.append(make('small','noReplay',T('无回放','No replay')));
 return item
}
async function watch(row,b){
 const id=++requestId;
 b.disabled=true;msg.textContent=T('载入回放…','Loading replay…');
 try{
  const {ghost}=await api('/api/replay?id='+encodeURIComponent(row.id));
  if(!visible(id))return;
  const sim=Sim.forTrack(row.track),duel=row.mode==='race';
  const lap=duel?KartTape.readRaceFilm(sim,ghost):KartTape.readBoardGhost(sim,ghost);
  // A rival may finish later, so the film may outlast the posted time.
  const time=duel?lap?.state.cars[lap.player].finish:lap?.duration;
  if(ms(time)!==row.timeMs||(!duel&&lap.mode!==row.mode))throw Error('playback');
  const tape={duration:lap.duration,sample:t=>lap.track.sample(t)};
  if(duel)Object.assign(tape,{state:lap.state,player:lap.player});
  const scroll=dialog.scrollTop;
  msg.textContent='';dialog.close();
  function resume(){
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=scroll;b.disabled=false;b.focus({preventScroll:true})
  }
  try{play(sim,tape,row,resume)}catch{resume();throw Error('playback')}
 }catch(err){if(visible(id))notify(err)}
 finally{b.disabled=false}
}
async function profile(name){
 const id=++requestId;
 title(T('车手记录','Driver profile'),list);
 const heading=make('div','profileHeading');
 heading.append(make('strong','',name));
 body.append(heading);
 try{
  const player=await api('/api/player?name='+encodeURIComponent(name));
  if(!visible(id))return;
  heading.firstChild.textContent=player.name;
  heading.append(make('small','',T(player.records.length+' 项最佳成绩',player.records.length+' personal bests')));
  if(!player.records.length)body.append(make('p','boardLoading',T('还没有上传记录。','No results posted yet.')));
  for(const row of player.records){
   body.append(driverRow(row,null,true));
   if(row.mode==='race')body.append(splits(row.lapsMs))
  }
 }catch(err){if(visible(id))notify(err)}
}
function segmented(){
 const tabs=make('div','boardTabs');
 tabs.id='boardModes';
 for(const m of ['race','trial']){
  const b=button('',m==='race'?T('AI / 多人对战','AI & multiplayer'):T('计时赛','Time trial'),()=>{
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
async function list(){
 const id=++requestId;
 title(T('竞速排行榜','Leaderboard'));
 $('boardRefresh').hidden=false;$('boardRefresh').onclick=list;
 const sim=Sim.forTrack(track),local=localBest(sim,mode);
 const hero=make('div','boardHero');
 const photo=make('img');photo.src='assets/'+courses[track][2]+'.webp';photo.alt='';
 const picker=make('select');picker.id='boardTrack';picker.setAttribute('aria-label',T('选择赛道','Select circuit'));
 courses.forEach(([name],i)=>picker.add(new Option(name,i,false,i===track)));
 picker.onchange=()=>{track=Number(picker.value);page=0;list()};
 const route=make('label','boardRoute');
 route.append(make('small','',T('赛道','Circuit')+' 0'+(track+1)),picker,icon('next'));
 hero.append(photo,route);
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
 tools.append(segmented(),search);
 const table=make('div','boardRows');
 const note=make('div','boardNote');
 const helper=local?T('点击昵称，查看该车手的所有记录。','Select a driver to see their records.')
  :mode==='trial'?T('跑完有效圈后，在计时暂停页上传。','Complete a valid lap, then pause to post it.')
  :T('跑完三圈后，在成绩页上传总用时。','Finish all three laps to post your race time.');
 note.append(make('span','',helper));
 if(shareRoot)note.append(button('',T('复制榜单链接','Copy link'),e=>copyBoard(e.currentTarget)));
 body.append(hero,tools,table,note);
 table.append(make('p','boardLoading',T('读取成绩…','Loading results…')));
 try{
  const data=await api('/api/board?track='+track+'&mode='+mode+'&limit='+pageSize+'&offset='+page*pageSize);
  if(!visible(id))return;
  if(page&&!data.rows.length){page=0;return list()}
  table.replaceChildren();
  if(!data.rows.length){
   table.append(empty(T('等待第一位车手','Set the first time'),local?
    T('可以上传本机最佳成绩，留下你的第一条记录。','Post your local best to start the board.'):
    T('这条赛道还没有人上传这个组别的成绩。','No results posted in this category yet.')))
  }else{
   const names=make('div','leaderRow boardLabels');
   for(const label of [T('名次','Rank'),T('车手','Driver'),mode==='race'?T('三圈总用时','3-lap time'):T('最佳单圈','Best lap'),T('回放','Replay')])names.append(make('span','',label));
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
  cell.append(make('small','',T('第 '+(i+1)+' 圈','Lap '+(i+1))),make('strong','',clock(time)));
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
  const label=lap.index==null?T('本机最佳','Local best'):T('第 '+(lap.index+1)+' 圈','Lap '+(lap.index+1));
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
  check.checked=false;check.disabled=!ghost;
  explanation.textContent=!ghost?T('没有完整回放，仅上传成绩。','Replay unavailable. Time only.')
   :mode==='race'?T('公开两车的整场轨迹和成绩，不含对手昵称。','Shares both karts’ paths and times. Your rival stays anonymous.')
   :T('其他人可以观看你这一圈的走线。','Other drivers can watch your line on this lap.')
 }
 select.onchange=choose;
 const identity=field('boardName','text',T('输入固定昵称','Choose a permanent nickname'));
 const hint=make('small','accountNote');hint.id='accountNote';
 identity.setAttribute('aria-describedby','accountNote');
 const send=button('boardSubmit','');send.type='submit';send.id='boardSend';
 function accountUI(){
  if(session){identity.value=session.name;identity.readOnly=true}
  hint.textContent=session?T('昵称和成绩将在当前服务器公开。更快的成绩会替换旧记录及回放。','Your name and time will be public on this server. A faster time replaces the old time and replay.')
   :T('2–16 个字，可用汉字、字母、数字、下划线或短横线。昵称和成绩公开。昵称唯一，确认后不可改。清除本站数据会失去账号。','Use 2–16 letters, digits, underscores or hyphens. Your name and time are public. Names are unique and permanent. Clearing site data removes account access.');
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
  if(mode==='race')payload.lapsMs=lap.lapsMs;
   if(check.checked&&ghost)payload.ghost=ghost;
  msg.textContent='';
  working(true);send.disabled=check.disabled=select.disabled=identity.disabled=true;
  send.textContent=T('上传中…','Posting…');
  try{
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
   const {status,record}=await api('/api/lap',payload,session.token);
   if(!visible(token))return;
   const done=make('div','boardDone');done.id='boardSuccess';
   const title=status==='slower'?T('已保留榜上最佳','Best result kept'):status==='attached'?T('已补上回放','Replay added'):T('成绩已上传','Result posted');
   done.append(icon('trophy'),make('h4','',title),make('p','',record.name+'  ·  '+T('第 '+record.rank+' 名','Rank '+record.rank)),
    make('strong','',clock(record.timeMs)),make('p','',courses[track][0]+' · '+sourceName(record.source)+' · '+(record.hasGhost?T('含回放','Replay available'):T('仅成绩','Time only'))));
   const end=button('boardSubmit',fromList?T('查看榜单','View board'):T('完成','Done'),fromList?()=>{page=0;list()}:dismiss);
   done.append(end);body.replaceChildren(done);dialog.scrollTop=0;end.focus({preventScroll:true})
  }catch(err){if(visible(token))notify(err)}
  finally{
   working(false);send.disabled=select.disabled=identity.disabled=false;check.disabled=!ghost;accountUI()
  }
 }
}
window.KartBoard={init,get open(){return dialog.open},close:dismiss,show:open,post,keepRace};
})();
