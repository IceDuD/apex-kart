// Set the language before the game generates its controls, records and lobby.
(() => {
  'use strict';
  const url = new URL(location.href);
  const localeKey = 'apex.lang';
  const valid = lang => lang === 'zh' || lang === 'en';
  const requested = url.searchParams.get('lang')?.toLowerCase();
  let saved;
  try { saved = localStorage.getItem(localeKey) } catch {}
  const system = /^zh(?:-|$)/i.test(navigator.language) ? 'zh' : 'en';
  const lang = valid(requested) ? requested : valid(saved) ? saved : system;
  if (valid(requested)) {
    try { localStorage.setItem(localeKey, lang) } catch {}
  }
  window.kartLang = lang;
  window.kartT = (zh, en) => lang === 'zh' ? zh : en;
  const root = document.documentElement;
  root.lang = lang === 'zh' ? 'zh-CN' : 'en';
  if (lang === 'en') {
    document.title = 'APEX KART · Head-to-Head Kart Racing';
    for (const node of document.querySelectorAll('[data-en]')) node.textContent = node.dataset.en;
    for (const node of document.querySelectorAll('[data-en-label]')) node.setAttribute('aria-label', node.dataset.enLabel);
    for (const node of document.querySelectorAll('[data-en-alt]')) node.alt = node.dataset.enAlt;
    for (const node of document.querySelectorAll('.langToggle span')) node.lang = 'zh-CN';
  }
  root.classList.remove('language-pending');

  const $ = selector => document.querySelector(selector);
  const modes = ['solo', 'trial', 'online', 'join'];
  // The setup is a one-shot hint, not a command to enter a race or host a room.
  const restore = url.searchParams.get('setup');
  if (modes.includes(restore)) {
    url.searchParams.delete('setup');
    try { history.replaceState(history.state, '', url) } catch {}
    document.addEventListener('DOMContentLoaded', () => {
      if ($('#lobby').open) return;
      $('#enter').click();
      const mode = restore === 'join' ? 'online' : restore;
      $('.modes [data-mode="' + mode + '"]').click();
      if (restore === 'join') $('#join').click();
    }, { once: true });
  }
  function switchLanguage() {
    const target = lang === 'zh' ? 'en' : 'zh';
    const next = new URL(location.href);
    next.searchParams.set('lang', target);
    try { localStorage.setItem(localeKey, target) } catch {}
    if ($('#lobby').open) {
      if (!$('#joining').hidden) {
        // The application removes the invitation from the URL after reading it.
        const code = $('#code').value.trim();
        if (/^[0-9]{6}$/.test(code)) next.searchParams.set('room', code);
        else next.searchParams.set('setup', 'join');
      } else if (!$('#choices').hidden) {
        next.searchParams.set('setup', $('.modes [aria-pressed="true"]')?.dataset.mode || 'solo');
      }
    }
    location.replace(next.href);
  }
  for (const button of document.querySelectorAll('.langToggle')) button.addEventListener('click', switchLanguage);
})();
