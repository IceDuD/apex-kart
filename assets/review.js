// Capture the WebGL canvas only. Callers supply a disposable stream of game audio.
(() => {
  'use strict';

  function formats(audio) {
    // Favor AVC/AAC for sharing, then allow native MP4 or WebM encoders.
    const types=[
      audio?'video/mp4;codecs=avc1,mp4a.40.2':'video/mp4;codecs=avc1',
      'video/mp4',
      audio?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8',
      'video/webm'
    ];
    return types.filter(type=>!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(type));
  }

  function supported() {
    return !!(window.HTMLCanvasElement?.prototype.captureStream && window.MediaRecorder &&
      (formats(true).length || formats(false).length));
  }

  // The first hardware encoder startup can outlast a short highlight and
  // leave an audio-only file. Prime it once with a blank, silent canvas.
  let ready;
  function prepare() {
    return ready ??= new Promise(resolve=>{
      let encoder,stream,paint,timer;
      function release() {
        clearInterval(paint);
        clearTimeout(timer);
        if (encoder) {
          encoder.onstart=encoder.onerror=null;
          try { if (encoder.state!=='inactive') encoder.stop(); } catch {}
        }
        stream?.getTracks().forEach(track=>track.stop());
        resolve();
      }
      try {
        const blank=document.createElement('canvas');
        blank.width=320;
        blank.height=180;
        const brush=blank.getContext('2d');
        stream=blank.captureStream(10);
        encoder=new MediaRecorder(stream,{mimeType:formats(false)[0]});
        encoder.onstart=encoder.onerror=release;
        timer=setTimeout(release,8000);
        encoder.start();
        const redraw=()=>brush.fillRect(0,0,320,180);
        redraw();
        paint=setInterval(redraw,100);
      } catch { release(); }
    });
  }

  function start(canvas,audio=null,onError=()=>{}) {
    let stream,recorder,video,timer,pending,resolve,reject,closed=false;
    const chunks=[];

    function cleanup() {
      closed=true;
      clearTimeout(timer);
      if (recorder) {
        recorder.onstop=recorder.onerror=recorder.ondataavailable=null;
        if (recorder.state!=='inactive') {
          try { recorder.stop(); } catch {}
        }
      }
      if (video) { video.onended=null; video.stop(); }
      if (audio) {
        for (const track of audio.getAudioTracks()) track.stop();
        window.KartSound?.releaseCapture?.(audio);
      }
      chunks.length=0;
    }
    function abort(error) {
      if (closed) return;
      cleanup();
      if (pending) reject(error || new DOMException('Recording cancelled','AbortError'));
      else if (error) onError(error);
    }

    try {
      stream=canvas.captureStream(30);
      video=stream.getVideoTracks()[0];
      if (!video) throw new Error('Canvas capture unavailable');
      const mix=audio?.getAudioTracks().find(track=>track.readyState==='live');
      if (mix) stream.addTrack(mix);
      const videoBitsPerSecond=Math.max(2500000,Math.min(9000000,canvas.width*canvas.height*4));
      let failure;
      for (const mimeType of formats(!!mix)) {
        try {
          const next=new MediaRecorder(stream,{mimeType,videoBitsPerSecond,audioBitsPerSecond:128000});
          // A single final blob lets WebM encoders write the duration and seek index.
          next.start();
          recorder=next;
          break;
        } catch (error) { failure=error; }
      }
      if (!recorder) throw failure || new Error('No supported video encoder');
    } catch (error) {
      cleanup();
      throw error;
    }

    video.onended=()=>abort(new Error('Canvas stream ended'));
    recorder.onerror=e=>abort(e.error || new Error('Encoding failed'));
    recorder.ondataavailable=e=>{if (e.data?.size) chunks.push(e.data);};
    recorder.onstop=()=>{
      if (!pending || !chunks.length) return abort(new Error('Video recording interrupted'));
      const type=(chunks[0].type || recorder.mimeType).split(';')[0];
      const blob=new Blob(chunks,{type});
      cleanup();
      resolve(blob);
    };

    function finish() {
      if (pending) return pending;
      if (closed) return Promise.reject(new Error('Recording already ended'));
      pending=new Promise((yes,no)=>{resolve=yes;reject=no;});
      // The final WebGL draw reaches captureStream after the current animation frame.
      timer=setTimeout(()=>{
        timer=setTimeout(()=>abort(new Error('Video encoder timeout')),15000);
        try { recorder.stop(); } catch (error) { abort(error); }
      },65);
      return pending;
    }
    return {finish,cancel:()=>abort()};
  }

  window.KartFilm={supported,prepare,start};
})();

// Playback reads its own timeline. The room, timing clock and driving controls
// keep no references to the interpolated poses drawn here.
(() => {
 'use strict';
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id), T=window.kartT, sound=window.KartSound;
 const panel=$('replayPanel'), play=$('replayPlay'), seek=$('replaySeek');
 const follow=$('replayFocus'), speed=$('replaySpeed'), back=$('replayBack');
 const shots=Array.from(panel.querySelectorAll('[data-shot]'));
 const rates=[.25,.5,1,1.5,2],menu=$('rateMenu'),zoom=$('replayZoom');
 const sheet=$('filmSheet'),exportButton=$('replayExport'),save=$('filmDownload');
 let watchOnly=false;
 const details=$('replayDetails'),stats=$('replayStats');
 const cars=Array.from(stats.querySelectorAll('.replayCar'),node=>({
  node,speed:node.querySelector('.carSpeed'),charge:node.querySelector('.carCharge'),
  bars:Array.from(node.querySelectorAll('.carTank i'))
 }));
 const dualShot=shots.find(btn=>btn.dataset.shot==='6');
 const lap=document.createElement('div'),driver=document.createElement('bdi'),lapTime=document.createElement('strong');
 lap.id='replayLap';lap.hidden=true;lap.append(driver,lapTime);panel.append(lap);
 const preview=$('track'),surface=$('raceSurface');
 const stamp=t=>RaceTiming.time(t).slice(0,-2);
 let tape,view,result,backToResults,frame,last,at,seat,shot,rate,playing,muted,drag;
 let recording=null,trackName,pinch=null,shareGhost=null;
 let exhibition=null,lastDisplay=0;
 const active=()=>!!tape;
 const running=()=>playing&&!drag&&menu.hidden&&sheet.hidden&&!document.hidden;
 function showLap(single,boardRow,fromPage=false){
  // A time trial contains only its driver's kart. Keep the same timeline,
  // cameras and export controls, without a second seat or synthetic opponent.
  const one=!!single;
  const fromBoard=!!boardRow;
  cars.forEach(({node},index)=>{
   node.querySelector('.sharedResult')?.remove();
   cars[index].liveTime=null;
   if(!fromBoard||one)return;
   const caption=document.createElement('div'),name=document.createElement('bdi');
   caption.className='sharedResult';
   name.textContent=boardRow.driverNames?.[index]??(index===seat?boardRow.name:boardRow.source==='solo'?'AI':T('对手','Rival'));
   name.title=name.textContent;
   const time=result.cars[index].finish;
   caption.append(name);
   if(boardRow.driverNames){
    cars[index].liveTime=document.createElement('span');
    caption.append(cars[index].liveTime)
   }else caption.append(Number.isFinite(time)?RaceTiming.time(time):T('未完赛','DNF'));
   node.append(caption)
  });
  follow.hidden=dualShot.hidden=cars[1].node.hidden=one;
  back.querySelector('span').textContent=fromPage?T('返回','Back'):fromBoard?T('榜单','Back'):T('成绩','Results');
  back.setAttribute('aria-label',fromPage?T('返回介绍页','Back to overview'):fromBoard?T('返回排行榜','Back to leaderboard'):T('返回成绩','Back to results'));
  panel.setAttribute('aria-label',one?T('单圈回放','Lap replay'):T('比赛回放','Race replay'));
  driver.textContent=one?single.name:'';
  lapTime.textContent=one?RaceTiming.time(single.timeMs/1000):'';
  lap.hidden=!one;
 }
 function volume(){sound.mute(muted||!running())}
 function clock(){
  const value=stamp(at);
  const text=value+' / '+stamp(tape.duration);
  if(seek.getAttribute('aria-valuetext')!==text){
   $('replayNow').textContent=value;
   seek.setAttribute('aria-valuetext',text)
  }
  seek.setAttribute('aria-valuenow',String(Math.round(at*1000)/1000));
  seek.style.setProperty('--watched',100*at/tape.duration+'%');
  if(recording){
   const fraction=(at-recording.from)/(tape.duration-recording.from);
   $('filmElapsed').textContent=recording.encoder?Math.floor(fraction*100)+'%':T('准备中','Preparing');
   $('filmBar').value=fraction;
   $('filmCut').disabled=!recording.encoder||recording.ending||(at-recording.from)/rates[rate]<.6
  }
 }
 function buttons(){
  exportButton.hidden=watchOnly||!!recording;
  const current=running();
  play.dataset.playing=String(current);
  play.title=current?T('暂停','Pause'):at>=tape.duration?T('从头回放','Replay from start'):T('播放','Play');
  play.setAttribute('aria-label',play.title);
  speed.textContent=rates[rate]+'×';
  speed.setAttribute('aria-label',T('回放速度 ','Playback speed ')+speed.textContent);
  speed.setAttribute('aria-expanded',String(!menu.hidden));
  for(const [i,b] of Array.from(menu.children).entries()){
   b.setAttribute('aria-checked',String(i===rate));b.tabIndex=i===rate?0:-1
  }
  follow.dataset.seat=seat;
  follow.querySelector('b').textContent=seat?'02':'01';
  follow.title=seat?T('跟随蓝车，点击切换至红车','Following blue. Switch to red'):T('跟随红车，点击切换至蓝车','Following red. Switch to blue');
  follow.setAttribute('aria-label',follow.title);
  for(const btn of shots)btn.setAttribute('aria-pressed',Number(btn.dataset.shot)===shot);
  volume()
 }
 function marks(){
  const node=$('replayLaps');
  node.replaceChildren();
  let total=0;
  for(const lap of result.cars[seat].lapTimes){
   total+=lap;
   if(total>=tape.duration-.2)break;
   const marker=document.createElement('span');
   marker.style.left=100*total/tape.duration+'%';node.append(marker);
  }
 }
 // Bind each readout to a car, never to camera focus or playback speed.
 function showStats(state){
  cars.forEach(({speed,charge,bars,liveTime},index)=>{
   const car=state.cars[index];
   if(!car)return;
   if(liveTime){
    const {finish,lapTimes}=result.cars[index];
    let elapsed=0,lap=1;
    for(const time of lapTimes)if(lap<3&&(elapsed+=time)<=at)lap++;
    const text=finish!=null&&at>=finish?RaceTiming.time(finish):at>=tape.duration?
     T('未完赛','DNF'):T('第 {n} 圈','Lap {n}',{n:lap});
    if(liveTime.textContent!==text)liveTime.textContent=text
   }
   const kmh=String(Math.round(Math.hypot(car.vx,car.vz)*3.6));
   if(speed.textContent!==kmh)speed.textContent=kmh;
   const value=Math.min(2,Math.max(0,car.charge));
   charge.classList.toggle('gold-ready',value===2);
   charge.classList.toggle('gold-firing',car.gold>0);
   charge.classList.toggle('phased',car.phased>0);
   const label=car.phased>0?T('虚化中，氮气锁定','Phased, nitro locked'):car.gold>0?T('超级氮气加速中','Super Nitro active'):
    value===2?T('超级氮气就绪','Super Nitro ready'):T('氮气储备','Nitro charge');
   if(charge.getAttribute('aria-label')!==label)charge.setAttribute('aria-label',label);
   const level=String(Math.floor(value*10000)/10000);
   if(!bars[0].style.width||charge.getAttribute('aria-valuenow')!==level){
    charge.setAttribute('aria-valuenow',level);
    bars.forEach((bar,i)=>{
     const fraction=Math.max(0,Math.min(1,value-i));
     bar.style.width=Math.floor(fraction*10000)/100+'%';
     bar.classList.toggle('full',fraction===1)
    })
   }
  })
 }
 function setDetails(on){
  stats.hidden=!on;details.setAttribute('aria-expanded',String(on));
  details.querySelector('span').textContent=on?T('简洁','Simple'):T('详细','Details');
  if(!lap.hidden)details.title=on?T('隐藏单车数据','Hide lap stats'):T('显示时速和氮气','Show speed and nitro');
  else details.title=on?T('隐藏双车数据','Hide both karts’ stats'):T('显示双车时速和氮气','Show speed and nitro for both karts');
  if(on)showStats(tape.sample(at))
 }
 details.onclick=()=>{if(active()&&!recording)setDetails(stats.hidden)};
 function draw(dt){
  const state=tape.sample(at);
  // Only the landing-page demonstration uses the lighter mobile renderer.
  // Switch back before the first frame is captured by the video encoder.
  view.touchDemo=!!exhibition?.touch&&!recording;
  view.race(state,seat,dt,shot,null,zoom.valueAsNumber/100);
  const note=$('dualNote');
  const finished=exhibition && at>=exhibition.finish;
  const intro=exhibition?.pair && at<3;
  note.hidden=!intro&&!finished&&(shot!==6||view.dualActive);
  if(!note.hidden){
   const text=finished?exhibition.label:intro?exhibition.pair:T('两车相距较远，暂跟随 ','Gap too wide · Following ')+(seat?'02':'01');
   if(note.textContent!==text)note.textContent=text
  }
  if(running())sound.update(state,seat,dt);
  // The seek bar and readouts can run below camera frame rate.
  if(view.touchDemo){
   const now=performance.now();
   if(dt && at<tape.duration && now-lastDisplay<40)return;
   lastDisplay=now
  }
  if(!stats.hidden)showStats(state);
  clock()
 }
 function tick(now){
  frame=0;
  if(!active()||!running())return;
  const dt=Math.max(0,(now-last)/1000)*rates[rate];last=now;
  at=Math.min(at+dt,tape.duration);
  draw(Math.min(dt,.12));
  if(at>=tape.duration){playing=false;buttons();if(recording)finishFilm()}
  else frame=requestAnimationFrame(tick)
 }
 function schedule(){
  cancelAnimationFrame(frame);last=performance.now();
  if(running())frame=requestAnimationFrame(tick)
 }
 function go(time){
  at=Math.max(0,Math.min(time,tape.duration));
  if(!drag&&at===tape.duration)playing=false;
  view.reset();buttons();draw(0);schedule()
 }
 function toggle(){
  if(!active()||drag||recording)return;
  playing=!playing;
  if(playing&&at>=tape.duration){go(0);return}
  buttons();schedule()
 }
 function switchCamera(next){
  if(!active()||drag||(next===6&&dualShot.hidden))return;
  shot=next;view.reset();buttons();draw(0);schedule()
 }
 function scrub(e){
  // A portrait browser rotates the entire surface 90 degrees clockwise.
  const r=seek.getBoundingClientRect();
  const t=r.height>r.width?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;
  go(t*tape.duration)
 }
 seek.onpointerdown=e=>{
  if(!active()||drag||recording||e.button!==0)return;
  e.preventDefault();drag={id:e.pointerId};
  seek.setPointerCapture(e.pointerId);scrub(e)
 };
 seek.onpointermove=e=>{if(drag?.id===e.pointerId)scrub(e)};
 // Prevent momentum scrolling from swallowing the first tap after a fast scrub.
 seek.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
 function release(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(e.type==='pointerup')scrub(e);
  drag=null;if(at>=tape.duration)playing=false;
  buttons();schedule()
 }
 seek.onpointerup=seek.onpointercancel=seek.onlostpointercapture=release;
 play.onclick=toggle;
 follow.onclick=()=>{if(active()&&!follow.hidden&&!drag){seat=1-seat;marks();switchCamera(shot)}};
 // While a popover is open the clock stops, preserving the user's play/pause choice.
 function showRates(open,focus=true){
  menu.hidden=!open;buttons();schedule();
  if(focus)(open?menu.children[rate]:speed).focus({preventScroll:true})
 }
 rates.forEach((n,i)=>{
  const b=document.createElement('button');
  b.type='button';b.textContent=n+'×';b.setAttribute('role','menuitemradio');
  b.onclick=()=>{rate=i;showRates(false)};
  menu.append(b)
 });
 speed.onclick=()=>{if(active()&&!drag&&!recording)showRates(menu.hidden)};
 document.addEventListener('pointerdown',e=>{
  if(active()&&!menu.hidden&&!speed.parentElement.contains(e.target))showRates(false,false)
 },true);
 menu.onfocusout=e=>{
  if(!menu.hidden&&e.relatedTarget&&!speed.parentElement.contains(e.relatedTarget))showRates(false,false)
 };
 shots.forEach(btn=>btn.onclick=()=>switchCamera(+btn.dataset.shot));

 function setZoom(percent){
  zoom.value=String(Math.round(percent));
  const label=zoom.value+'%';
  $('zoomReset').textContent=label;
  zoom.setAttribute('aria-valuetext',label);
  if(active()&&!running())draw(0)
 }
 zoom.oninput=()=>setZoom(zoom.valueAsNumber);
 // A rotated native range can keep the unrotated touch axis. Resolve the
 // pointer against the on-screen track while retaining native keyboard input.
 function dragZoom(e){
  const r=zoom.getBoundingClientRect(),rotated=r.width>r.height;
  const length=rotated?r.width:r.height;
  const offset=rotated?e.clientX-r.left:r.bottom-e.clientY;
  const thumb=Math.min(length*.25,8);
  setZoom(+zoom.min+(zoom.max-zoom.min)*(offset-thumb)/(length-2*thumb))
 }
 zoom.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();zoom.focus({preventScroll:true});zoom.setPointerCapture(e.pointerId);dragZoom(e)
 };
 zoom.onpointermove=zoom.onpointerup=e=>{if(e.isPrimary&&zoom.hasPointerCapture(e.pointerId))dragZoom(e)};
 for(const type of ['touchstart','touchmove'])zoom.addEventListener(type,e=>{
  if(e.cancelable)e.preventDefault()
 },{passive:false});
 $('zoomIn').onclick=()=>setZoom(zoom.valueAsNumber+10);
 $('zoomOut').onclick=()=>setZoom(zoom.valueAsNumber-10);
 $('zoomReset').onclick=()=>setZoom(100);
 $('zoomReset').title=T('恢复默认距离','Reset zoom');
 surface.addEventListener('wheel',e=>{
  if(!active()||!sheet.hidden||!menu.hidden||e.ctrlKey||e.metaKey)return;
  e.preventDefault();
  setZoom(zoom.valueAsNumber-Math.sign(e.deltaY)*5)
 },{passive:false});
 const span=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 surface.addEventListener('touchstart',e=>{
  if(active()&&sheet.hidden&&menu.hidden&&!drag&&e.touches.length===2&&
    Array.from(e.touches).every(t=>t.target===preview)){
   pinch={start:Math.max(1,span(e.touches)),original:zoom.valueAsNumber}
  }
 },{passive:true});
 surface.addEventListener('touchmove',e=>{
  if(!pinch||e.touches.length!==2)return;
  if(e.cancelable)e.preventDefault();
  setZoom(pinch.original*span(e.touches)/pinch.start)
 },{passive:false});
 for(const type of ['touchend','touchcancel'])surface.addEventListener(type,()=>{pinch=null},{passive:true});

 // Keep the share sheet inside the replay surface in fullscreen and portrait.
 // Only the export callback knows the original driver, regardless of camera focus.
 $('filmFull').insertAdjacentHTML('beforebegin',`
  <button type="button" id="filmBack" hidden><svg class="ico" aria-hidden="true"><use href="#next"/></svg></button>
  <button type="button" id="filmVideo" hidden><svg class="ico" aria-hidden="true"><use href="#play"/></svg><span></span><svg class="ico" aria-hidden="true"><use href="#next"/></svg></button>
  <button type="button" id="filmGhost" hidden><svg class="ico" aria-hidden="true"><use href="#down"/></svg><span></span><svg class="ico" aria-hidden="true"><use href="#next"/></svg></button>
  <label id="filmNameLabel" for="filmName" hidden></label>
  <input id="filmName" type="text" autocomplete="nickname" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-describedby="filmDetails" hidden>
  <button type="button" id="filmGhostSave" hidden></button>`);
 const video=$('filmVideo'),ghost=$('filmGhost'),nameInput=$('filmName'),ghostSave=$('filmGhostSave');
 const videoLabel=T('导出视频','Export video'),ghostLabel=T('导出影子文件','Export ghost file');
 video.querySelector('span').textContent=videoLabel;
 ghost.querySelector('span').textContent=ghostLabel;
 $('filmBack').setAttribute('aria-label',T('返回分享选项','Back to sharing options'));
 $('filmNameLabel').textContent=T('车手昵称','Driver nickname');
 nameInput.placeholder=T('输入昵称','Enter nickname');
 ghostSave.textContent=T('保存影子文件','Save ghost file');
 for(const event of ['contextmenu','selectstart','dragstart'])nameInput.addEventListener(event,e=>e.stopPropagation());
 nameInput.oninput=()=>{
  nameInput.removeAttribute('aria-invalid');
  $('filmDetails').textContent=nameHint
 };
 const nameHint=T('昵称会写入影子文件。','Your nickname will be included in the file.');
 // Video captures the WebGL canvas and game audio, never the HTML controls.
 function releaseDownload(){
  if(save.hasAttribute('href')){
   const url=save.href;
   save.removeAttribute('href');setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  save.hidden=true
 }
 function filmDialog(title,details,mode='notice'){
  const options=mode==='video',choosing=mode==='choose',typing=mode==='name';
  sheet.hidden=false;
  $('filmTitle').textContent=title;$('filmDetails').textContent=details;
  $('filmBack').hidden=!shareGhost||choosing||mode==='notice';
  video.hidden=ghost.hidden=!choosing;
  $('filmNameLabel').hidden=nameInput.hidden=ghostSave.hidden=!typing;
  $('filmFull').hidden=!options;
  $('filmFrom').hidden=!options||at<.1||tape.duration-at<rates[rate]*.6;
  sheet.querySelector('section').scrollTop=0;
  buttons();schedule();
  (choosing?video:typing?nameInput:options?$('filmFull'):save.hidden?$('filmClose'):save).focus({preventScroll:true})
 }
 function closeDialog(){
  nameInput.value='';nameInput.removeAttribute('aria-invalid');
  sheet.hidden=true;releaseDownload();buttons();schedule();
  exportButton.focus({preventScroll:true})
 }
 $('filmClose').onclick=closeDialog;
 sheet.onclick=e=>{if(e.target===sheet)closeDialog()};
 function choices(){
  const text=shareGhost.name?T('车手 · ','Driver · ')+shareGhost.name:
   T('选择要分享的格式。','Choose a format.');
  filmDialog(exportButton.title,text,'choose')
 }
 function saveGhost(){
  try{
   const nickname=KartPortable.name(shareGhost.name||nameInput.value);
   shareGhost.save(nickname);
   shareGhost.name=nickname;
   closeDialog()
  }catch(error){
   if(error.message==='name'&&!nameInput.hidden){
    $('filmDetails').textContent=T('请输入 2–16 个汉字、字母、数字、下划线或短横线。','Use 2–16 letters, digits, underscores or hyphens.');
    nameInput.setAttribute('aria-invalid','true');nameInput.focus()
   }else $('filmDetails').textContent=T('影子文件未能保存，请重试。','Could not save the ghost. Please try again.')
  }
 }
 function videoOptions(){
  if(!window.KartFilm?.supported()){
   filmDialog(T('无法导出视频','Video export unavailable'),T('请使用支持录制的浏览器，如新版 Chrome、Edge 或 Safari。','Try a recent Chrome, Edge or Safari to record video.'),'unsupported');
   return
  }
  const n=rates[rate],audio=muted?T('静音','muted'):T('游戏音效','game audio');
  $('filmFull').querySelector('b').textContent=stamp(tape.duration/n);
  $('filmFrom').querySelector('b').textContent=stamp((tape.duration-at)/n);
  filmDialog(videoLabel,n+'× · '+audio+T('。录制中可切换视角，记得保持页面在前台。','. Switch views while recording. Keep this tab in front.'),'video');
  KartFilm.prepare()
 }
 exportButton.onclick=()=>{
  if(watchOnly||!active()||recording||drag||!sheet.hidden)return;
  if(shareGhost)choices();else videoOptions()
 };
 $('filmBack').onclick=choices;
 video.onclick=videoOptions;
 ghost.onclick=()=>{
  if(shareGhost.name)saveGhost();
  else filmDialog(ghostLabel,nameHint,'name')
 };
 ghostSave.onclick=saveGhost;
 function releaseFilm(job){
  recording=null;panel.removeAttribute('data-recording');$('filmProgress').hidden=true;
  at=job.position;playing=job.playing;view.reset();buttons();draw(0);schedule()
 }
 function failFilm(job,hidden=false){
  if(job!==recording)return;
  job.encoder?.cancel();
  releaseFilm(job);
  filmDialog(T('录制已停止','Recording stopped'),hidden?
   T('页面切入后台，录制已取消。请保持回放可见后重试。','The page was hidden. Keep this tab visible and try again.'):
   T('浏览器未能生成视频。请尝试缩短片段或静音后重试。','The browser could not create a video. Try a shorter clip or mute the sound.'))
 }
 async function beginFilm(from){
  if(!active()||recording)return;
  const job=recording={from,position:at,playing,ending:false};
  sheet.hidden=true;panel.dataset.recording='true';$('filmProgress').hidden=false;
  try{
   at=from;playing=false;view.reset();buttons();draw(0);$('filmCancel').focus({preventScroll:true});
   await KartFilm.prepare();
   if(recording!==job)return;
   playing=true;buttons();
   job.encoder=KartFilm.start(preview,muted?null:sound.capture(),()=>failFilm(job));
   draw(0);schedule()
  }catch{failFilm(job)}
 }
 async function finishFilm(){
  const job=recording;
  if(!job||job.ending)return;
  job.ending=true;playing=false;buttons();schedule();
  $('filmCut').disabled=true;
  try{
   const blob=await job.encoder.finish();
   if(job!==recording)return;
   const ext=blob.type.startsWith('video/mp4')?'mp4':'webm';
   save.download='Apex-'+trackName+'-'+Date.now()+'.'+ext;
   save.href=URL.createObjectURL(blob);save.hidden=false;
   const metadata=ext.toUpperCase()+' · '+stamp((at-job.from)/rates[rate])+' · '+(blob.size/1048576).toFixed(1)+' MB';
   releaseFilm(job);
   filmDialog(T('视频已生成','Video ready'),metadata)
  }catch{failFilm(job)}
 }
 $('filmFull').onclick=()=>beginFilm(0);
 $('filmFrom').onclick=()=>beginFilm(at);
 $('filmCut').onclick=finishFilm;
 $('filmCancel').onclick=()=>{
  const job=recording;if(!job)return;
  job.encoder?.cancel();releaseFilm(job);exportButton.focus({preventScroll:true})
 };
 function stop(){
  if(!active())return;
  view.touchDemo=false;exhibition=null;panel.classList.remove('touchDemo');
  cancelAnimationFrame(frame);
  recording?.encoder?.cancel();recording=pinch=null;releaseDownload();
  exportButton.hidden=menu.hidden=sheet.hidden=$('filmProgress').hidden=true;panel.removeAttribute('data-recording');
  watchOnly=false;shareGhost=null;nameInput.value='';nameInput.removeAttribute('aria-invalid');
  $('filmDetails').textContent='';
  showLap(null);setDetails(false);
  drag=tape=view=result=backToResults=null;panel.hidden=true;sound.stop()
 }
 back.onclick=()=>{if(active()&&!recording){const done=backToResults;stop();done()}};
 function keyboard(e){
  if(!sheet.hidden){
   if(e.isComposing)return;
   if(e.target===nameInput&&e.key==='Enter'){e.preventDefault();if(!e.repeat)saveGhost();return}
   if(e.code==='Escape'){e.preventDefault();closeDialog()}
   if(e.code==='Tab'){
    const items=Array.from(sheet.querySelectorAll('button:not([hidden]),input:not([hidden]),a[href]'));
    const i=items.indexOf(document.activeElement);
    e.preventDefault();items[(i+(e.shiftKey?-1:1)+items.length)%items.length].focus()
   }
   return
  }
  if(!menu.hidden){
   if(e.code==='Escape'){e.preventDefault();showRates(false)}
   else if(e.code==='Tab')showRates(false);
   else if(['ArrowUp','ArrowDown','Home','End'].includes(e.code)){
    e.preventDefault();const n=rates.length,i=Array.from(menu.children).indexOf(e.target);
    const next=e.code==='Home'?0:e.code==='End'?n-1:(i+(e.code==='ArrowUp'?-1:1)+n)%n;
    menu.children[next].focus()
   }
   return
  }
  if(recording){
   if(e.code==='Escape'){e.preventDefault();$('filmCancel').click()}
   return
  }
  if(e.code==='Escape'){e.preventDefault();back.click();return}
  if(drag||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target===zoom)return;
  if(e.code==='Equal'||e.code==='Minus'){e.preventDefault();setZoom(zoom.valueAsNumber+(e.code==='Equal'?5:-5));return}
  if(e.target===speed&&['ArrowDown','ArrowUp'].includes(e.code)){e.preventDefault();showRates(true);return}
  if(e.code==='Space'){
   if(e.target.tagName==='BUTTON'&&e.target!==play)return;
   e.preventDefault();if(!e.repeat)toggle();return
  }
  const moves={ArrowRight:at+5,ArrowLeft:at-5,Home:0,End:tape.duration};
  if(Object.hasOwn(moves,e.code)){e.preventDefault();go(moves[e.code])}
 }
 document.addEventListener('visibilitychange',()=>{
  if(recording&&!recording.ending&&document.hidden)failFilm(recording,true);
  if(active()){buttons();schedule()}
 });
 const redraw=()=>{if(active()&&!running())draw(0)};
 if(window.ResizeObserver)new ResizeObserver(redraw).observe($('track'));
 else window.addEventListener('resize',redraw);
 function start(args){
  stop();
  watchOnly=args.boardRow?.source==='drivers'&&!!args.boardRow.watchOnly;
  tape=args.tape;view=args.view;seat=args.player;result=args.state;muted=args.muted;backToResults=args.back;
  shareGhost=args.shareGhost?{...args.shareGhost}:null;
  exportButton.title=shareGhost?T('分享回放','Share replay'):videoLabel;
  exportButton.setAttribute('aria-label',exportButton.title);
  showLap(args.single,args.boardRow,args.fromPage);
  if(args.boardRow?.driverNames){
   const names=args.boardRow.driverNames;
   const [red,blue]=result.cars.map(c=>c.finish==null?Infinity:Math.round(c.finish*1000));
   const label=red===blue?(red===Infinity?T('双方未完赛','Both DNF'):T('并列冲线','Dead heat')):
    names[red<blue?0:1]+T(' 率先冲线',' wins');
   exhibition={pair:'01  '+names[0]+'   vs   02  '+names[1],touch:false,
    finish:Math.min(tape.duration,Math.min(red,blue)/1000),label}
  }
  if(args.fromPage && result.cars.length===2 && result.cars.every(c=>Number.isFinite(c.finish))){
   const [red,blue]=result.cars.map(c=>c.finish);
   const gap=Math.round(Math.abs(red-blue)*1000);
   const winner=args.boardRow?.driverNames?args.boardRow.driverNames[blue<red?1:0]+T(' 率先冲线',' wins'):
    blue<red?T('蓝车率先冲线','Blue wins'):T('红车率先冲线','Red wins');
   exhibition={touch:matchMedia('(pointer:coarse)').matches,finish:Math.min(red,blue),
    label:gap?winner+T(' · 快 ',' by ')+(gap/1000).toFixed(3)+T(' 秒',' s'):T('并列冲线','Dead heat')};
   panel.classList.toggle('touchDemo',exhibition.touch)
  }
  shot=Number(shots.find(btn=>!btn.hidden).dataset.shot);
  at=Math.max(0,Math.min(args.startAt||0,tape.duration));
  rate=rates.indexOf(1);playing=true;panel.hidden=false;trackName=args.track;
  setDetails(false);setZoom(100);
  $('replayEnd').textContent=stamp(tape.duration);
  seek.setAttribute('aria-valuemax',String(Math.round(tape.duration*1000)/1000));
  view.reset();sound.start();marks();buttons();draw(0);schedule();
  play.focus({preventScroll:true})
 }
 window.KartReview={start,stop,keyboard,get active(){return active()},mute(value){muted=value;volume()}};
})();
