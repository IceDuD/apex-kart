(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const {sample,strings} = JSON.parse($('data').textContent);
  const names = {en:'English','zh-Hans':'简体中文','zh-Hant':'繁體中文',ja:'日本語',ko:'한국어',es:'Español','pt-BR':'Português'};
  const D = KartDrivers, limit = KartLite.attempts, lastRevision = 2147483647;
  const read = () => D.parse(JSON.stringify(sample));
  let source=read(), own=false, task=null, loading=false, error='', lang;
  const sessions = new Map(), downloads = new Map([[sample.name,new Map([[sample.revision,'sample']])]]);
  const session = () => sessions.get(+$('track').value);
  const t = (key,n) => (strings[lang][key] ?? strings.en[key]).replace('{n}',n);

  function match(tag) {
    const [base,code] = tag.toLowerCase().replaceAll('_','-').split('-');
    if (base==='zh') return ['hant','hk','tw','mo'].includes(code)?'zh-Hant':'zh-Hans';
    if (base==='pt') return 'pt-BR';
    if (Object.hasOwn(names,base)) return base;
  }
  const system = [navigator.language,...(navigator.languages||[])].filter(Boolean).map(match).find(Boolean)||'en';
  const pref='kart.driverKit.language';
  let choice='auto';
  try { choice=match(localStorage.getItem(pref)||'')||'auto'; } catch {}
  const languages=$('language');
  languages.add(new Option('', 'auto'));
  for (const [code,name] of Object.entries(names)) languages.add(new Option(name,code));
  languages.value=choice;
  function localize() {
    lang=languages.value==='auto'?system:languages.value;
    document.documentElement.lang=lang;
    document.title='APEX KART · '+t('title');
    languages.setAttribute('aria-label',t('language'));
    languages.options[0].text=t('automatic')+' · '+names[system];
    $('langName').textContent=names[lang];
    $('author').placeholder=t('authorHint');
    for(const el of document.querySelectorAll('[data-i]')) el.textContent=t(el.dataset.i);
    const selected=+$('track').value;
    $('track').replaceChildren(...strings[lang].tracks.map((name,id)=>{
      const item=new Option(name,String(id));
      item.disabled=!D.supports(source,Sim.forTrack(id));
      return item;
    }));
    $('track').value=D.supports(source,Sim.forTrack(selected))?selected:source.tracks[0].id;
    circuit();
  }
  languages.onchange=()=>{
    try {localStorage.setItem(pref,languages.value);} catch {}
    localize();
  };

  function circuit() {
    const id=+$('track').value, sim=Sim.forTrack(id);
    $('game').href='https://icedud.github.io/apex-kart/?board=drivers&track='+id;
    $('trackName').textContent=strings[lang].tracks[id];
    $('distance').textContent=t('length',Math.round(sim.length).toLocaleString(lang));
    const colors=[['#184fab','#6ef0fc'],['#a84223','#ffb257'],['#236481','#8dfae2'],['#6f30b5','#ec92ff']][id];
    document.body.style.setProperty('--glow',colors[0]);
    document.body.style.setProperty('--accent',colors[1]);
    // Project the real centreline. The coloured arc shows session progress.
    const route=sim.track.filter((p,i)=>i%4===0).map(({x,z})=>[x*.86-z*.5,(x*.5+z*.86)*.74]);
    const xs=route.map(p=>p[0]), ys=route.map(p=>p[1]);
    const xMin=Math.min(...xs),yMin=Math.min(...ys);
    const dx=Math.max(...xs)-xMin,dy=Math.max(...ys)-yMin;
    const scale=Math.min(325/dx,178/dy);
    const points=route.map(([x,y])=>[(200+scale*(x-xMin-dx/2)).toFixed(1),
      (100+scale*(y-yMin-dy/2)).toFixed(1)]);
    for(const k of ['base','line','trace']) $(k).setAttribute('d','M'+points.join('L')+'Z');
    $('pin').setAttribute('cx',points[0][0]);
    $('pin').setAttribute('cy',points[0][1]);
    render();
  }
  function format(ms) {
    if (ms===undefined) return '—';
    if (ms===null) return t('noTime');
    const pad=n=>String(n).padStart(2,'0');
    return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0');
  }
  function render() {
    const s=session(), running=!!task;
    document.body.classList.toggle('running',running);
    $('name').textContent=source.name+'  ·  r'+source.revision;
    $('name').title=$('name').textContent;
    $('problem').hidden=!error;
    $('problem').textContent=error?t(error):'';
    $('reset').hidden=!own;
    for(const id of ['open','reset','track','author','model','revision']) $(id).disabled=running||loading;
    $('go').disabled=loading;
    $('action').textContent=t(running?'stop':s?'again':'start');
    $('state').textContent=t(running?'running':s?.status||'ready');
    $('initial').textContent=format(s?.initial);
    $('best').textContent=format(s?.ms);
    $('count').textContent=(s?.index||0)+' / '+limit;
    $('bar').max=limit;
    $('bar').value=s?.index||0;
    $('trace').setAttribute('stroke-dashoffset',1-(s?.index||0)/limit);
    $('save').disabled=loading||running||!s?.ms;
    const gain=s?.initial && s.ms ? s.initial-s.ms : 0;
    const note=!running && s && !s.ms?'noResult':!running && s?.status==='completed' && s.previous===s.ms?'tie':gain?'improved':'only';
    $('note').textContent=t(note,(gain/1000).toFixed(3));
    $('note').classList.toggle('gain',note==='improved');
    $('after').hidden=!s?.downloaded;
  }

  function identity(restart=false) {
    const author=$('author').value.trim().normalize('NFC'),model=$('model').value.trim().normalize('NFC');
    let revision=Number($('revision').value);
    function invalid(id,key) {
      error=key; render(); $(id).focus(); $(id).setAttribute('aria-invalid','true');
      return null;
    }
    if (!/^[\p{L}\p{Nd}_-]{1,16}$/u.test(author)) return invalid('author','invalidAuthor');
    if (!/^[\p{L}\p{Nd} ._+()-]{1,48}$/u.test(model)) return invalid('model','invalidModel');
    if (!/^\d+$/.test($('revision').value)||revision<1||revision>lastRevision) return invalid('revision','invalidRevision');
    // The garage keys revisions by driver name across ALL tracks. Keep a
    // repeated download identical, but don't overwrite an earlier session.
    const name=author+'-'+model;
    const used=downloads.get(name);
    if (used?.has(revision) && (restart || used.get(revision)!==session()?.token)) {
      while(used.has(revision)&&revision<lastRevision) revision++;
      if(used.has(revision)) return invalid('revision','maxRevision');
      $('revision').value=revision;
    }
    return {author,model,name,revision};
  }
  function clearErrors(){
    error='';
    for (const el of document.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  }
  for (const id of ['author','model','revision']) $(id).oninput=()=>{clearErrors();render();};
  function replace(d,imported) {
    if ([...sessions.values()].some(s=>s.ms&&!s.downloaded) && !confirm(t('replace'))) return;
    sessions.clear();
    clearErrors();
    source=d;
    own=imported;
    $('author').value=own?d.author:'';
    $('model').value=d.model;
    $('revision').value=own?Math.min(lastRevision,d.revision+1):1;
    if (own && d.revision===lastRevision) error='maxRevision';
    localize();
  }
  $('reset').onclick=()=>replace(read(),false);
  $('open').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file||task||loading) return;
    loading=true;render();
    try {
      if (file.size>D.fileLimit || !/\.kartai(?: \(\d+\))?\.json$/i.test(file.name)) throw Error('file');
      // Import by content, accepting browser download suffixes. The export always
      // uses the game's canonical filename and is parsed with that filename.
      replace(D.parse(await file.text()),true);
    } catch {error='badFile';}
    finally {loading=false;render();}
  };
  $('track').onchange=()=>{clearErrors();circuit();};

  function stop(failed=false) {
    task?.terminate();
    task=null;
    const s=session();
    if (s) s.status=s.index===limit?'completed':'stopped';
    if(failed) error='error';
    render();
  }
  function start() {
    if(task) {stop();return;}
    clearErrors();
    const fields=identity(true);
    if(!fields) return;
    const id=+$('track').value;
    const s=session()||{};
    const base={...(s.driver||source),...fields,tracks:source.tracks.filter(item=>item.id===id)};
    try { D.parse(JSON.stringify(base),D.filename(base)); }
    catch {error='badFile';render();return;}
    sessions.set(id,s);
    s.index=0;
    s.token=Symbol();
    s.previous=s.ms;
    s.downloaded=false;
    // The worker is built from the bundled runtime so file:// needs no local
    // server, external scripts, permissions or network connection.
    try {
      const url=URL.createObjectURL(new Blob([$('runtime').textContent],{type:'text/javascript'}));
      let worker;
      try {worker=task=new Worker(url);} finally {URL.revokeObjectURL(url);}
      worker.onmessage=({data})=>{
        if (worker!==task) return;
        if (data.error) {stop(true);return;}
        if (data.index===0 && s.initial===undefined) s.initial=s.previous=data.ms;
        s.index=data.index;
        s.ms=data.ms;
        if (data.driver) s.driver=data.driver;
        if (data.index===limit) stop();
        else render();
      };
      worker.onerror=worker.onmessageerror=()=>{if(worker===task)stop(true);};
      worker.postMessage(base);
      render();
      if (matchMedia('(max-width:760px)').matches) $('go').scrollIntoView({block:'start'});
    } catch {stop(true);}
  }
  $('go').onclick=start;
  $('save').onclick=()=>{
    clearErrors();
    const s=session(),fields=identity();
    if(!fields||!s?.ms||task) return;
    try {
      const doc={...s.driver,...fields}, filename=D.filename(doc), text=JSON.stringify(doc);
      D.parse(text,filename);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      a.download=filename;
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      if (!downloads.has(doc.name)) downloads.set(doc.name,new Map());
      downloads.get(doc.name).set(doc.revision,s.token);
      s.downloaded=true;
      render();
      $('after').scrollIntoView({block:'nearest'});
    } catch {error='badFile';render();}
  };
  $('help').onclick=()=>$('guide').showModal();
  $('close').onclick=()=>$('guide').close();
  localize();
  document.body.hidden=false;
})();
