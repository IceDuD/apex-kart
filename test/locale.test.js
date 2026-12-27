'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const script=new vm.Script(fs.readFileSync(require.resolve('../assets/locale.js'),'utf8'));
function start(language,languages=[],saved=null,query='',temporary=null){
 const context={sessionStorage:{getItem:()=>temporary},document:{documentElement:{}},URL,location:{href:'https://example.org/game/'+query},
   navigator:{language,languages},localStorage:{getItem:k=>{assert.equal(k,'apex.lang');return saved},
   setItem(){assert.fail('do not persist URL hints or automatic matches')}}};
 context.window=context;
 script.runInNewContext(context);
 const {KartLocales:L,kartT:T}=context;
 assert.equal(context.document.documentElement.lang,L.code);
 return {...L,T};
}
test('script takes precedence over region, and region aliases remain compatible',()=>{
 for(const [want,raw] of Object.entries({
   'zh-Hans':['zh','zh-CN','zh-SG','zh-Hans-TW','ZH_hans_HK','zh-CN-u-co-pinyin'],
   'zh-Hant':['zh-MO','zh-hk','zh-TW','zh-Hant','zh-Hant-CN','ZH_hant_SG'],
   en:['en-GB','en-US'],es:['es-MX','es-419'],ja:['ja-JP'],ko:['ko-KR'],'pt-BR':['pt-BR','pt','pt-PT']
 }))for(const id of raw)assert.equal(start(id).code,want,id);
});
test('manual choice, primary locale, ordered preferences and English fallback',()=>{
 assert.equal(start('ja',[],'en','?lang=es','ko').code,'ko');
 assert.equal(start('ja',[],'en','?lang=es','auto').code,'ja');
 assert.equal(start('ja',['es','ko'],'zh','?lang=pt').code,'zh-Hans');
 assert.equal(start('fr',['it','ko-KR','zh-TW']).code,'ko');
 assert.equal(start('ja',['en-GB','ko']).code,'ja');
 assert.equal(start('fr',['it','de','zhx']).code,'en');
 assert.equal(start('fr',['es-MX'],'auto','?lang=en').code,'es');
 assert.equal(start('zh-HK',[],'auto').code,'zh-Hant');
 assert.equal(start('pt-BR',[],'auto').code,'pt-BR');
 assert.equal(start('es',[],'zh-TW','?room=123456&lang=en').code,'zh-Hant');
 assert.equal(start('en',[],'invalid').choice,'auto');
});
test('only substitute named fields once and preserve empty labels and literal user content',()=>{
 const {T,add,label}=start('ja');
 add('example',[['ID {name}','編號 {name}','{name} の記録'],['Lap','','']]);
 assert.equal(T('暱稱','ID {name}',{name:'星{name} $& β'}),'星{name} $& β の記録');
 assert.equal(label('圈','Lap'),'');
 assert.equal(T('遺漏','Missing'),'Missing');
 assert.equal(T('遺漏','Missing {n}',{n:0}),'Missing 0');
});
