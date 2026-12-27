// Loaded only from the signed APK. File data goes through an origin-bound
// port, never a globally exposed Android object or a file:// URL.
(() => {
'use strict';
const $=id=>document.getElementById(id);
$('full').hidden=true;

// Android reports physical pixels in top/right/bottom/left order. Give the
// HUD and the layout editor identical bounds, never shrink the drawing area.
let cutout;
function updateInsets(){
 if(!cutout)return;
 const ratio=window.devicePixelRatio||1;
 const style=document.documentElement.style;
 ['top','right','bottom','left'].forEach((edge,i)=>{
  const px=Math.ceil(cutout[i]/ratio);
  style.setProperty('--apk-'+edge,'max('+px+'px,env(safe-area-inset-'+edge+',0px))')
 })
}
function receiveInsets(values){
 if(!cutout){
  const sheet=document.createElement('style');
  sheet.textContent=`
   @media(orientation:landscape){
    html.appLaunch{--page-edge:max(4.5vw,calc(var(--apk-left) + 12px),calc(var(--apk-right) + 12px))}
    html.appLaunch #overview .heroBar{
     left:max(4.5vw,calc(var(--apk-left) + 12px));right:max(4.5vw,calc(var(--apk-right) + 12px))
    }
   }
   html #race,html #touchEditor{
    --inset-top:var(--apk-top);--inset-right:var(--apk-right);
    --inset-bottom:var(--apk-bottom);--inset-left:var(--apk-left)
   }
   @media(orientation:portrait){
    html #race,html #touchEditor{
     --inset-top:var(--apk-right);--inset-right:var(--apk-bottom);
     --inset-bottom:var(--apk-left);--inset-left:var(--apk-top)
    }
   }
   html.appLaunch #lobby,html.appLaunch #appPanel{
    inset:var(--apk-top) var(--apk-right) var(--apk-bottom) var(--apk-left);
    max-width:calc(100vw - max(12px,var(--apk-left)) - max(12px,var(--apk-right)));
    max-height:calc(100dvh - max(8px,var(--apk-top)) - max(8px,var(--apk-bottom)))
   }`;
  document.head.append(sheet);
  window.addEventListener('resize',updateInsets)
 }
 cutout=values;
 updateInsets()
}
window.apexBack=()=>{
 const modal=document.querySelector('dialog:modal:last-of-type')||[...document.querySelectorAll('dialog[open]')].pop();
 if(modal){
  if(modal.dispatchEvent(new Event('cancel',{cancelable:true}))&&modal.open)modal.close();
  return true
 }
 if(!$('race').hidden){
  if(!$('raceAnalysis').hidden){
   (document.querySelector('.raLeave button')||$('analysisBack')).click();
   return true
  }
  const raceEnd=!$('cover').hidden&&!$('exitGame').hidden&&$('drillCard').hidden;
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',cancelable:true}));
  if(raceEnd&&!$('cover').hidden&&!$('again').disabled)$('exitGame').click();
  return true
 }
 if(document.documentElement.classList.contains('appNavOpen')){
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  return true
 }
 return false
};
let port,job;
const failed=()=>{job=null;alert(window.kartT('保存失败，请重试。','Could not save the file. Please try again.'))};
window.addEventListener('message',event=>{
 if(typeof event.data==='string'&&/^apex-insets:\d{1,5},\d{1,5},\d{1,5},\d{1,5}$/.test(event.data)){
  receiveInsets(event.data.slice('apex-insets:'.length).split(',').map(Number));
  return
 }
 if(event.data!=='apex-export'||!event.ports?.length||port)return;
 port=event.ports[0];
 port.onmessage=({data})=>{
  if(!job)return;
  if(data==='done'||data==='cancel'){job=null;return}
  if(data!=='next'){failed();return}
  if(job.at===job.blob.size){port.postMessage('end');return}
  const part=job.blob.slice(job.at,job.at+96*1024),reader=new FileReader();
  job.at+=part.size;
  reader.onload=()=>port.postMessage('data:'+reader.result.split(',')[1]);
  reader.onerror=()=>port.postMessage('abort');
  reader.readAsDataURL(part)
 }
});
document.addEventListener('click',async event=>{
 const a=event.target.closest?.('a[download]');
 if(!a?.href.startsWith('blob:'+location.origin+'/'))return;
 event.preventDefault();
 if(job)return;
 if(!port)return failed();
 job={at:0};
 try{
  const res=await fetch(a.href);
  if(!res.ok)throw Error('Missing export');
  job.blob=await res.blob();
  const name=a.download.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_');
  port.postMessage('file:'+job.blob.size+':'+name)
 }catch{failed()}
},true)
})();
