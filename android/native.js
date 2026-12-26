// Loaded only from the signed APK. File data goes through an origin-bound
// port, never a globally exposed Android object or a file:// URL.
(() => {
'use strict';
const $=id=>document.getElementById(id);
$('full').hidden=true;
window.apexBack=()=>{
 const modal=document.querySelector('dialog:modal:last-of-type')||[...document.querySelectorAll('dialog[open]')].pop();
 if(modal){
  if(modal.dispatchEvent(new Event('cancel',{cancelable:true}))&&modal.open)modal.close();
  return true
 }
 if(!$('race').hidden){
  const raceEnd=!$('cover').hidden&&!$('exitGame').hidden;
  const analysis=!$('raceAnalysis').hidden;
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',cancelable:true}));
  if(raceEnd&&!analysis&&!$('cover').hidden&&!$('again').disabled)$('exitGame').click();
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
