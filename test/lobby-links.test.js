'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(require.resolve('../assets/'+name+'.js'),'utf8');
const app=read('app'),lang=read('lang');
const boardEntry=app.slice(app.indexOf('const boardLink='),app.indexOf("on('#postLap'"));

// Run the language boot script, then the board-entry handler and finally
// the scheduled setup restoration, in the same order as index.html.
function page(query,blockHistory=false){
 const location=new URL(query,'https://icedud.github.io/apex-kart/');
 let toggle,ready;
 const lobby={open:false},guide={addEventListener(){}},joining={hidden:true};
 const selected={dataset:{mode:'solo'}},meta={content:'中文介绍'};
 const result={location,lobby,guide,joining,selected,meta};
 const setMode=mode=>selected.dataset.mode=mode;
 const openLobby=()=>{lobby.open=true};
 const elements={
  '#lobby':lobby, '#lanGuide':guide, '#joining':joining, '#choices':{hidden:false},
  '#enter':{click:openLobby}, '#join':{click(){joining.hidden=false}}, '#code':{value:'123456'},
  '.modes [aria-pressed="true"]':selected, 'meta[name="description"]':meta
 };
 for(const mode of ['solo','trial','online'])elements['.modes [data-mode="'+mode+'"]']={click:()=>setMode(mode)};
 location.replace=href=>{result.next=new URL(href)};
 const history={state:{frame:4},replaceState(state,_,href){
  if(blockHistory)throw Error('history unavailable');
  result.state=state;location.href=href;
 }};
 const document={
  documentElement:{classList:{remove(){}}},
  querySelector:s=>elements[s],
  querySelectorAll:s=>s==='.langToggle'?[{addEventListener:(_,fn)=>{toggle=fn}}]:[],
  addEventListener:(name,fn)=>{if(name==='DOMContentLoaded')ready=fn}
 };
 const ctx=vm.createContext({
  URL,URLSearchParams,location,history,document,navigator:{language:'zh-CN'},
  localStorage:{getItem(){},setItem(){}},Sim:{},invited:null,setMode,openLobby,
  chooseMap:id=>{result.map=id},KartBoard:{show:(_,mode)=>{result.board=mode}}
 });
 ctx.window=ctx;
 vm.runInContext(lang,ctx);
 vm.runInContext(boardEntry,ctx);
 ready?.();
 return {...result,toggle(){toggle();return result.next}};
}

test('a shared board opens once and switching language restores the current lobby mode',()=>{
 const first=page('?launch=app&lang=zh&board=trial&track=2#ranking');
 assert.equal(first.board,'trial');
 assert.equal(first.map,2);
 assert.deepEqual(first.state,{frame:4});
 assert.equal(first.location.search,'?launch=app&lang=zh');
 assert.equal(first.location.hash,'#ranking');
 assert.equal(first.meta.content,'中文介绍');
 assert.equal(page(first.location).board,undefined);
 first.selected.dataset.mode='online';
 const second=page(first.toggle());
 assert.equal(second.board,undefined);
 assert.equal(second.lobby.open,true);
 assert.equal(second.selected.dataset.mode,'online');
 assert.equal(second.location.search,'?launch=app&lang=en');
 assert.match(second.meta.content,/Race a friend/);
});

test('the AI driver deep link opens the requested track without entering a race',()=>{
 const p=page('?lang=zh&board=drivers&track=2');
 assert.equal(p.board,'drivers');
 assert.equal(p.map,2);
 assert.equal(p.selected.dataset.mode,'solo');
 assert.equal(p.location.search,'?lang=zh');
 assert.equal(page('?board=drivers&track=9').board,undefined);
});

test('language switches drop stale actions when history replacement is unavailable',()=>{
 const p=page('?board=race&track=3&setup=trial&launch=app#ranking',true);
 assert.equal(p.board,'race');
 assert.equal(p.selected.dataset.mode,'solo');
 p.joining.hidden=false;
 const next=p.toggle();
 assert.equal(next.hash,'#ranking');
 assert.deepEqual(Object.fromEntries(next.searchParams),{launch:'app',lang:'en',room:'123456'});
});

test('setup links restore a single setup pane and do not launch a room',()=>{
 for(const mode of ['trial','solo','online','join','lan']){
  const p=page('?setup='+mode);
  assert.equal(p.lobby.open,true);
  assert.equal(p.selected.dataset.mode,['join','lan'].includes(mode)?'online':mode);
  assert.equal(!p.joining.hidden,mode==='join');
  assert.equal(!!p.guide.open,mode==='lan');
  assert.equal(p.location.search,'');
 }
 assert.equal(page('?setup=unknown').lobby.open,false);
});
