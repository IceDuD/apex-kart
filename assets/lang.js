(() => {
  'use strict';
  const {choice,code,names,key,label}=window.KartLocales;
  const url=new URL(location.href);
  const root=document.documentElement;
  const T=window.kartT;
  const $ = selector=>document.querySelector(selector);
  $('meta[name="description"]').content=T('和好友实时联机，或训练自己的 AI 车手，三圈同场对决。','Race a friend online or train an AI driver for a three-lap duel.');
  if(code!=='zh-Hans'){
    for(const node of document.querySelectorAll('[data-en]')) node.textContent=label(node.textContent,node.dataset.en);
    for(const node of document.querySelectorAll('[data-en-label]')) node.setAttribute('aria-label',label(node.getAttribute('aria-label'),node.dataset.enLabel));
    for(const node of document.querySelectorAll('[data-en-alt]')) node.alt=label(node.alt,node.dataset.enAlt);
  }
  root.classList.remove('language-pending');
  const guide = $('#lanGuide');
  guide.hidden = !url.hostname.endsWith('.github.io');
  guide.addEventListener('toggle', () => {
    if (guide.open) guide.scrollIntoView({block: 'nearest', behavior: 'instant'});
  });
  const modes = ['solo', 'trial', 'online', 'join', 'lan'];
  // The setup is a one-shot hint, not a command to enter a race or host a room.
  const restore = url.searchParams.get('setup');
  if (modes.includes(restore)) {
    url.searchParams.delete('setup');
    try { history.replaceState(history.state, '', url) } catch {}
    document.addEventListener('DOMContentLoaded', () => {
      if ($('#lobby').open) return;
      $('#enter').click();
      const mode = restore === 'join' || restore === 'lan' ? 'online' : restore;
      $('.modes [data-mode="' + mode + '"]').click();
      if (restore === 'join') {
        $('#join').click();
        try {
          const code=sessionStorage.getItem('apex.joinOnce');
          sessionStorage.removeItem('apex.joinOnce');
          if (/^[0-9]{6}$/.test(code)) $('#code').value=code;
        } catch {}
      }
      if (restore === 'lan' && !guide.hidden) guide.open = true;
    }, { once: true });
  }
  function switchLanguage(target) {
    if(target===choice||!(target==='auto'||Object.hasOwn(names,target)))return;
    const next = new URL(location.href);
    // Some local-file browsers cannot remove a consumed deep link in place.
    for (const key of ['setup', 'room', 'board', 'track', 'lang']) next.searchParams.delete(key);
    try {
      localStorage.setItem(key,target);
      try { sessionStorage.removeItem(key+'.temporary') } catch {}
    } catch {
      try { sessionStorage.setItem(key+'.temporary',target) }
      catch { next.searchParams.set('lang',target) }
    }
    if ($('#lobby').open) {
      if (!$('#joining').hidden) {
        // The application removes the invitation from the URL after reading it.
        const code = $('#code').value.trim();
        if (/^[0-9]{6}$/.test(code) && navigator.onLine!==false && /^https?:$/.test(next.protocol)) {
          next.searchParams.set('room', code);
        } else {
          next.searchParams.set('setup','join');
          if (/^[0-9]{6}$/.test(code)) {
            try { sessionStorage.setItem('apex.joinOnce',code) } catch {}
          }
        }
      } else if (!$('#choices').hidden) {
        const mode = $('.modes [aria-pressed="true"]')?.dataset.mode || 'solo';
        next.searchParams.set('setup', mode === 'online' && guide.open ? 'lan' : mode);
      }
    }
    // Replacing a URL with the same hash is a same-document navigation.
    if(next.href===location.href)location.reload();
    else location.replace(next.href);
  }
  const menu=$('#languages');
  const title=T('语言','Language');
  const labels={auto:T('跟随系统','Automatic'),...names};
  const triggers=document.querySelectorAll('.langToggle');
  let anchor;
  for(const button of triggers) {
    button.setAttribute('aria-label',title+' · '+names[code]);
    button.querySelector('span').textContent=names[code];
    button.addEventListener('click',()=>{
      anchor=button;
      menu.showModal();
      button.setAttribute('aria-expanded','true');
      menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      menu.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
    });
  }
  menu.querySelector('h2').textContent=title;
  const close=menu.querySelector('.close');
  close.setAttribute('aria-label',T('关闭','Close'));
  close.onclick=()=>menu.close();
  menu.addEventListener('click',event=>{
    if(event.target!==menu)return;
    const r=menu.getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)menu.close();
  });
  menu.addEventListener('close',()=>anchor?.setAttribute('aria-expanded','false'));
  for (const [value,name] of Object.entries(labels)) {
    const item=document.createElement('button');
    item.type='button';
    item.lang=value==='auto'?code:value;
    item.dataset.locale=value;
    item.setAttribute('aria-pressed',String(value===choice));
    item.textContent=name;
    if(value==='auto') {
      const detail=document.createElement('small');
      detail.lang=window.KartLocales.system;
      detail.textContent=names[detail.lang];
      item.append(detail);
    }
    item.onclick=()=>{ menu.close(); switchLanguage(value) };
    menu.querySelector('.localeList').append(item);
  }
})();
