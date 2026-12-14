// Physical keyboard controls. Each modifier shares one assignment but tracks both physical keys.
(() => {
'use strict';
const storageKey='apex-kart.controls.v1';
const throttleKey='apex.autoGas';
const touch=window.matchMedia?.('(pointer:coarse)');
function loadThrottle(){
  try{return localStorage.getItem(throttleKey)!=='0'}catch{return true}
}
let autoGas=loadThrottle(),sessionThrottle=false;
const t=window.kartT||((zh,en)=>window.kartLang==='en'?en:zh);
const names={
  gas:t('加速','Accelerate'),brake:t('刹车 / 倒车','Brake / reverse'),
  left:t('左转','Turn left'),right:t('右转','Turn right'),
  drift:t('漂移','Drift'),boost:t('氮气','Nitro'),reset:t('回正','Reset kart')
};
const actions=Object.keys(names);
const defaults=()=>({
  gas:['KeyW','ArrowUp'],brake:['KeyS','ArrowDown'],
  left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],
  drift:['Shift',''],boost:['Space',''],reset:['KeyR','']
});
const num=t('数字 ','Num ');
const labels={
  ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Shift:'Shift',Control:'Ctrl',Alt:'Alt',Space:t('空格','Space'),Enter:t('回车','Enter'),
  Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",
  Backquote:'`',Comma:',',Period:'.',Slash:'/',NumpadEnter:t('数字回车','Num Enter'),NumpadAdd:num+'+',
  NumpadSubtract:num+'-',NumpadMultiply:num+'×',NumpadDivide:num+'÷',NumpadDecimal:num+'.'
};
for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')labels['Key'+c]=c;
for(const c of '0123456789'){labels['Digit'+c]=c;labels['Numpad'+c]=num+c}
const supported=code=>Object.prototype.hasOwnProperty.call(labels,code);
const mods=['Shift','Control','Alt'];
const aliases={AltGraph:'Alt',Ctrl:'Control'};
for(const name of mods)for(const side of ['Left','Right'])aliases[name+side]=name;
const canonical=code=>Object.hasOwn(aliases,code)?aliases[code]:code;
const legacy={16:'Shift',17:'Control',18:'Alt',160:'ShiftLeft',161:'ShiftRight',162:'ControlLeft',163:'ControlRight',164:'AltLeft',165:'AltRight'};
function keyFromEvent(e){
  // Some input methods only supply key + location, or the legacy virtual key.
  const code=e.code||'',key=e.key||'';
  if(supported(canonical(code))&&!mods.includes(canonical(code)))return code;
  let raw=mods.includes(canonical(code))?code:mods.includes(canonical(key))?key:legacy[e.keyCode];
  if(raw){
    const family=canonical(raw);
    if(e.location===2||raw==='AltGraph'||raw.endsWith('Right'))return family+'Right';
    if(e.location===1||raw.endsWith('Left'))return family+'Left';
    return family;
  }
  if(/^[a-z]$/i.test(key))return 'Key'+key.toUpperCase();
  if(/^[0-9]$/.test(key))return 'Digit'+key;
  return key===' '?'Space':key||code;
}
function held(keys,key){
  return keys.has(key)||(mods.includes(key)&&(keys.has(key+'Left')||keys.has(key+'Right')));
}
function flag(e,family){
  return family==='Shift'?e.shiftKey:family==='Control'?e.ctrlKey:e.altKey||e.getModifierState?.('AltGraph');
}
function release(keys,code){
  const name=canonical(code);
  let changed=keys.delete(code);
  if(mods.includes(name)){
    if(code===name){
      if(keys.delete(name+'Left'))changed=true;
      if(keys.delete(name+'Right'))changed=true;
    }else if(keys.delete(name))changed=true;
  }
  return changed;
}
function readEvent(e,keys,down){
  const code=keyFromEvent(e),family=canonical(code);
  if(!down){
    if(assigned.has(family)&&mods.includes(family))e.preventDefault();
    return release(keys,code);
  }
  if(!assigned.has(family)||e.metaKey)return false;
  const altGr=e.getModifierState?.('AltGraph')||e.key==='AltGraph'||(e.ctrlKey&&e.altKey&&family==='Alt');
  // Don't intercept unrelated browser shortcuts outside the bound controls.
  if(e.ctrlKey&&!assigned.has('Control')&&!(assigned.has('Alt')&&(altGr||keys.has('AltRight'))))return false;
  if(e.altKey&&!assigned.has('Alt'))return false;
  e.preventDefault();
  let changed=!keys.has(code);
  if(mods.includes(family)&&family!==code)keys.delete(family);
  keys.add(code);
  // A modifier may already be held when the race obtains keyboard focus.
  for(const name of mods){
    if(name===family||!assigned.has(name))continue;
    if(flag(e,name)&&!held(keys,name)&&!(altGr&&name==='Control'&&!keys.has('ControlRight'))){
      keys.add(name);changed=true;
    }else if(!flag(e,name)&&keys.delete(name))changed=true;
  }
  return changed;
}
function load(){
  try{
    const raw=JSON.parse(localStorage.getItem(storageKey));
    const map=defaults(),seen=new Set();
    for(const action of actions){
      const pair=raw[action];
      if(!Array.isArray(pair)||pair.length!==2||!pair[0])return defaults();
      for(const key of pair){
        if(key==='')continue;
        if(typeof key!=='string'||!supported(key)||seen.has(key))return defaults();
        seen.add(key);
      }
      map[action]=pair.slice();
    }
    return map;
  }catch{return defaults()}
}
let saved=load(),assigned=new Set(Object.values(saved).flat().filter(Boolean));
let draft,armed;
const style=document.createElement('style');
style.textContent=`
#bindingPanel{width:min(450px,94vw);max-width:94vw;max-height:94vh;max-height:94dvh;border:0;padding:0;border-radius:26px;color:#171719;background:#fff;text-align:left;overflow:hidden;box-shadow:0 25px 85px #05172f4d}
#bindingPanel[open]{display:flex;flex-direction:column}
#bindingPanel::backdrop{background:#09132973;backdrop-filter:blur(12px)}
#bindingPanel .bindTop{padding:24px 27px 14px;flex:none}
#bindingPanel h3{font-size:23px;letter-spacing:-.04em;font-weight:670;display:flex;align-items:center;gap:10px;line-height:1.45}
#bindingPanel .bindX{position:absolute;right:20px;top:22px;display:grid;place-items:center;border-radius:50%;width:32px;height:32px;background:#f0f0f2;color:#47474c}
#bindingPanel .bindX:hover{background:#e2e2e7}
#bindPrompt{color:#686870;font-size:13px;line-height:1.5;margin-top:10px;min-height:1.5em}
#bindPrompt[data-tone=active]{color:#0067d6}
#bindPrompt[data-tone=error]{color:#ac381f}
#bindingPanel .bindList{overflow-y:auto;overscroll-behavior:contain;padding:0 27px 4px}
#bindingPanel .bindThrottle{display:none}
@media(pointer:coarse){
 #bindingPanel .bindThrottle{display:flex;align-items:center;justify-content:space-between;min-height:48px;border-bottom:1px solid #ebebef;font-size:15px;font-weight:550;cursor:pointer;touch-action:manipulation}
 #bindThrottle{appearance:none;-webkit-appearance:none;width:44px;height:26px;padding:3px;box-sizing:border-box;border:none;border-radius:20px;background:#c6c7cc;margin:0;transition:background .15s}
 #bindThrottle:checked{background:#0672e8}
 #bindThrottle:before{content:"";display:block;width:20px;height:20px;border-radius:50%;background:white;box-shadow:0 1px 3px #0003;transition:transform .15s}
 #bindThrottle:checked:before{transform:translateX(18px)}
 #bindThrottle:focus-visible{outline:2px solid #0074ed;outline-offset:3px}
}
#bindingPanel .bindLine{display:grid;grid-template-columns:1fr 27% 27%;align-items:center;gap:12px;height:52px;font-weight:550;font-size:15px;border-bottom:1px solid #ebebef}
#bindingPanel .bindLine:last-child{border:0}
#bindingPanel .bindHead{position:sticky;top:0;z-index:1;height:30px;color:#73737b;background:#fff;font-size:12px;font-weight:500}
#bindingPanel .bindHead span:not(:first-child){text-align:center}
#bindingPanel .bindKey{letter-spacing:.01em;height:35px;min-width:0;border-radius:10px;font-size:14px;line-height:1;white-space:nowrap;box-shadow:0 2px #d9dbe0;background:linear-gradient(#f8f8fa,#f0f1f4);border:1px solid #e6e6eb;color:#242427}
#bindingPanel .bindKey[data-blank=true]{background:none;border:1px dashed #d4d5db;box-shadow:none;color:#86878f;font-size:18px;font-weight:400}
#bindingPanel .bindKey:hover{border-color:#6caeff;color:#0069d9}
#bindingPanel .bindKey[aria-pressed=true]{background:#e5f2ff;color:#0067df;box-shadow:0 0 0 3px #c8e3ff6b;border:1px solid #0d77ee;font-size:13px}
#bindingPanel .bindFoot{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 27px 22px;flex:none}
#bindDefaults{color:#126ad3;font-size:14px;padding:8px 0}
#bindSave{color:#fff;background:#0672e8;font-size:15px;font-weight:550;padding:10px 26px;border-radius:24px}
#bindSave:hover{background:#0069d8}
#bindingPanel button:focus-visible{outline:2px solid #0074ed;outline-offset:3px}
@media(max-width:470px),(max-height:600px){
 #bindingPanel .bindTop{padding:17px 20px 7px}
 #bindingPanel .bindX{top:15px;right:16px}
 #bindingPanel .bindLine{font-size:14px;gap:8px;height:47px}
 #bindingPanel:lang(en) .bindLine{line-height:1.2}
 #bindingPanel:lang(en) .bindKey{font-size:12px}
 #bindingPanel .bindHead{font-size:12px;height:25px}
 #bindingPanel .bindList{padding:0 20px 4px}
 #bindingPanel .bindFoot{padding:10px 20px 16px}
 #bindingPanel h3{font-size:21px}
 #bindPrompt{font-size:12px;margin-top:6px}
}
@media(max-height:390px){
 #bindingPanel .bindTop{padding-block:8px}
 #bindingPanel .bindFoot{padding-block:6px 10px}
 #bindingPanel .bindX{top:8px}
 #bindSave{padding:6px 22px}
}`;
document.head.append(style);
const panel=document.createElement('dialog');
panel.id='bindingPanel';
panel.lang=t('zh-CN','en');
panel.setAttribute('aria-labelledby','bindTitle');
panel.setAttribute('aria-describedby','bindPrompt');
panel.innerHTML=`
  <div class="bindTop">
    <h3 id="bindTitle"><svg aria-hidden="true" width="25" height="25" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="1.7" y="5" width="22.6" height="16" rx="3"/><path d="M6 10h.8m3.5 0h.8m3.5 0h.8m3.5 0h.8M6 13.5h.8m3.5 0h.8m3.5 0h.8m3.5 0h.8M9 17h8"/></svg>${t('键位设置','Key bindings')}</h3>
    <button class="bindX" aria-label="${t('关闭键位设置','Close key bindings')}" type="button" autofocus><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l12 12M4 16 16 4"/></svg></button>
    <p id="bindPrompt" role="status" aria-live="polite"></p>
  </div>
  <div class="bindList">
    <label class="bindThrottle">${t('自动油门','Auto throttle')}<input id="bindThrottle" type="checkbox" role="switch"></label>
    <div class="bindLine bindHead" aria-hidden="true"><span>${t('操作','Action')}</span><span>${t('主键','Primary')}</span><span>${t('备用键','Alternate')}</span></div>
    ${actions.map(action=>`<div class="bindLine"><span>${names[action]}</span>
      ${[0,1].map(slot=>`<button type="button" class="bindKey" data-action="${action}" data-slot="${slot}"></button>`).join('')}
      </div>`).join('')}
  </div>
  <div class="bindFoot"><button id="bindDefaults" type="button">${t('恢复默认','Restore defaults')}</button><button id="bindSave" type="button">${t('保存设置','Save')}</button></div>`;
document.body.append(panel);
const prompt=panel.querySelector('#bindPrompt');
const throttle=panel.querySelector('#bindThrottle');
throttle.onchange=()=>{if(armed)disarm()};
const buttons=Array.from(panel.querySelectorAll('.bindKey'));
const slotName=button=>names[button.dataset.action]+(+button.dataset.slot?t('备用键',' (alternate)'):t('主键',' (primary)'));
const value=button=>draft[button.dataset.action][+button.dataset.slot];
function say(text=t('点击键位后按下新键。Shift、Ctrl 和 Alt 左右通用。','Select a key, then press a new one. Shift, Ctrl and Alt each work on either side.'),tone=''){
  prompt.textContent=text;
  prompt.dataset.tone=tone;
}
function render(){
  for(const b of buttons){
    const key=value(b);
    b.setAttribute('aria-pressed',String(b===armed));
    b.setAttribute('aria-label',slotName(b)+t('，',', ')+(labels[key]||t('未设置','Unassigned')));
    b.dataset.blank=String(!key);
    b.textContent=b===armed?t('请按键','Press key'):(labels[key]||'+');
  }
}
function disarm(note){
  armed=null;
  say(note);
  render();
}
function assign(code){
  const {action,slot}=armed.dataset,old=value(armed);
  const other=code&&buttons.find(b=>value(b)===code&&b!==armed);
  if(other){
    const {action:otherAction,slot:otherSlot}=other.dataset;
    // A newly added alternate must never silently unbind another action's only key.
    if(!old&&otherSlot==='0'){
      if(action===otherAction){say(t('该按键已是主键，请选择其他按键。','This is already the primary key. Choose another.'),'error');return}
      if(!draft[otherAction][1]){say(t('这是'+names[otherAction]+'的唯一按键，请先为它设置备用键。','Assign an alternate key to '+names[otherAction]+' before reusing its only key.'),'error');return}
      draft[otherAction]=[draft[otherAction][1],''];
    }else draft[otherAction][otherSlot]=old;
  }
  draft[action][slot]=code;
  const note=other&&old?t('已交换'+slotName(armed)+'与'+slotName(other)+'。','Swapped '+slotName(armed)+' and '+slotName(other)+'.'):
    code?t(slotName(armed)+'已设为 '+labels[code]+'。',slotName(armed)+' is now '+labels[code]+'.'):
    t('已清除'+names[action]+'备用键。','Cleared the alternate key for '+names[action]+'.');
  disarm(code==='Control'||code==='Alt'?note+t(' 注意避开浏览器快捷键。',' Avoid browser shortcuts.'):note);
}
for(const b of buttons)b.onclick=()=>{
  if(armed===b){disarm();return}
  armed=b;
  render();
  say(b.dataset.slot==='1'&&value(b)?t('请按下新键，按 Delete 可清除备用键。','Press a new key or Delete to clear the alternate key.'):
    t('请按下新键，再次点击可取消。','Press a new key or click again to cancel.'),'active');
};
panel.querySelector('.bindX').onclick=()=>panel.close();
panel.querySelector('#bindDefaults').onclick=()=>{
  draft=defaults();
  throttle.checked=true;
  disarm(t('已恢复默认键位。点击「保存设置」生效。','Defaults restored. Select Save to apply them.'));
};
panel.querySelector('#bindSave').onclick=()=>{
  saved=draft;
  assigned=new Set(Object.values(saved).flat().filter(Boolean));
  let retained=true;
  try{localStorage.setItem(storageKey,JSON.stringify(saved))}catch{retained=false}
  if(touch?.matches){
    autoGas=throttle.checked;
    try{localStorage.setItem(throttleKey,autoGas?'1':'0');sessionThrottle=false}
    catch{retained=false;sessionThrottle=true}
  }
  window.dispatchEvent(new Event('bindingschange'));
  if(retained)panel.close();
  else{
    draft=copyMap();
    disarm(t('浏览器未允许本地存储，键位仅在本次打开网页时有效。','Local storage is unavailable. Changes last until you reload this page.'));
  }
};
panel.addEventListener('click',e=>{
  if(e.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
});
window.addEventListener('keydown',e=>{
  if(!panel.open)return;
  // Keep keystrokes inside this dialog even when it overlays a paused game.
  e.stopImmediatePropagation();
  if(e.code==='Escape'){
    e.preventDefault();
    if(!e.repeat)panel.close();
    return;
  }
  if(!armed)return;
  if(e.code==='Tab'){disarm();return}
  e.preventDefault();
  if(e.repeat)return;
  const code=canonical(keyFromEvent(e));
  if(e.metaKey||(!mods.includes(code)&&(e.ctrlKey||e.altKey||e.shiftKey))){
    say(t('请使用单个按键，不能绑定组合快捷键。','Choose a single key. Key combinations are unsupported.'),'error');
    return;
  }
  if(e.code==='Delete'||e.code==='Backspace'){
    if(armed.dataset.slot==='1')assign('');
    else say(t('主键不能清空，请直接按下新键。','A primary key is required. Press a new key.'),'error');
    return;
  }
  if(!supported(code)){say(t('请试试字母、数字、方向键、Shift、Ctrl、Alt 或空格。','Try a letter, number, arrow key, Shift, Ctrl, Alt or Space.'),'error');return}
  assign(code);
},true);
function copyMap(){return Object.fromEntries(actions.map(a=>[a,saved[a].slice()]))}
globalThis.Bindings={
  open(){
    if(panel.open)return;
    draft=copyMap();
    if(!sessionThrottle)autoGas=loadThrottle();
    throttle.checked=autoGas;
    disarm();
    panel.showModal();
    panel.querySelector('.bindList').scrollTop=0;
  },
  isOpen:()=>panel.open,
  autoGas:()=>autoGas,
  accepts:code=>assigned.has(canonical(code)),
  readEvent,
  active:(action,keys)=>!!saved[action]?.some(code=>code&&held(keys,code)),
  label:action=>labels[saved[action]?.[0]]||''
};
})();
