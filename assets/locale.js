// Resolve the locale before the intro or the first heading is painted.
// Legacy apex.lang = "zh" remains a manual Simplified Chinese preference.
(() => {
  'use strict';
  const names = Object.freeze({
    en:'English', 'zh-Hans':'简体中文', 'zh-Hant':'繁體中文', ja:'日本語',
    ko:'한국어', es:'Español', 'pt-BR':'Português'
  });
  function match(value) {
    if (typeof value !== 'string') return;
    const tag = value.trim().replaceAll('_','-').toLowerCase();
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(tag)) return;
    const [base,...parts] = tag.split('-');
    if (base === 'zh') {
      if (parts[0] === 'hant') return 'zh-Hant';
      if (parts[0] === 'hans') return 'zh-Hans';
      return ['tw','hk','mo'].includes(parts[0]) ? 'zh-Hant' : 'zh-Hans';
    }
    if (base === 'pt') return 'pt-BR';
    if (Object.hasOwn(names,base)) return base;
  }
  const key='apex.lang';
  let saved;
  try { saved=localStorage.getItem(key) } catch {}
  // If persistent storage was read-only, retain the player's choice for this tab.
  try { saved=sessionStorage.getItem(key+'.temporary')??saved } catch {}
  const system = [navigator.language,...(navigator.languages||[])].map(match).find(Boolean)||'en';
  const url = new URL(location.href);
  // Old bookmarks can request a language once. They never write preferences.
  const hint = url.searchParams.get('lang');
  const choice = match(saved) || (saved!=='auto' && match(hint)) || 'auto';
  const code = choice==='auto' ? system : choice;
  document.documentElement.lang=code;
  const table=new Map(), site=new Map();
  const col=['en','zh-Hant','ja','ko','es','pt-BR'].indexOf(code);
  function add(domain,rows) {
    if (col<=0) return;
    const dictionary=domain==='site'?site:table;
    for (const row of rows) if (row[col]!=null) dictionary.set(row[0],row[col]);
  }
  function message(zh,en,values) {
    const value=code==='zh-Hans'?zh:(table.get(en)??site.get(en)??en);
    if (!values || typeof value!=='string') return value;
    return value.replace(/\{(\w+)\}/g,(token,k)=>Object.hasOwn(values,k)?String(values[k]):token);
  }
  function label(zh,en) {
    return code==='zh-Hans'?zh:(site.get(en)??table.get(en)??en);
  }
  window.kartLang=code;
  window.kartT=message;
  window.KartLocales=Object.freeze({names,match,key,choice,code,system,add,label});
  add('start',[
    ['Language','語言','言語','언어','Idioma','Idioma'],
    ['Automatic','跟隨系統','システムに合わせる','시스템 설정','Automático','Automático'],
    ['Room code','房間代碼','ルーム番号','방 코드','Código de sala','Código da sala'],
    ['Send the room code to your friend. The race starts as soon as they join. As host, keep this tab in the foreground.','將房號傳給好友。對方加入後即發車，房主請保持此分頁開啟。','ルーム番号を友達に共有してください。参加後にレース開始。ホストはこの画面を開いたままにしてください。','친구에게 방 번호를 공유하세요. 입장하면 바로 시작합니다. 호스트는 화면을 유지하세요.','Comparte el código. La carrera empieza en cuanto se una tu amigo. Como anfitrión, mantén esta pestaña visible.','Envie o código. A corrida começa assim que seu amigo entrar. Como anfitrião, mantenha esta aba visível.'],
    ['Intro sound','開場音效','オープニング音声','인트로 사운드','Sonido de inicio','Som de abertura'],
    ['Mute intro','關閉開場音效','オープニングを消音','인트로 음소거','Silenciar intro','Silenciar abertura'],
    ['Unmute intro','開啟開場音效','オープニングの消音を解除','인트로 소리 켜기','Activar sonido','Ativar som'],
    ['Could not save the file. Please try again.','儲存失敗，請再試一次。','保存できませんでした。もう一度お試しください。','파일을 저장할 수 없습니다. 다시 시도해 주세요.','No se pudo guardar el archivo. Inténtalo de nuevo.','Não foi possível salvar o arquivo. Tente novamente.'],
    ['Head-to-Head Kart Racing','雙人卡丁車競速','カート対戦レース','카트 맞대결','Carreras de karts en duelo','Duelo de karts'],
    ['Race a friend online or train an AI driver for a three-lap duel.','與好友即時連線，或訓練 AI 車手，三圈一決勝負。','友達とオンライン対戦。育てたAIドライバー同士でも3周勝負。','친구와 온라인으로 달리거나 직접 훈련한 AI로 세 바퀴 승부를 펼쳐 보세요.','Compite en línea con un amigo o entrena a tu piloto de IA para un duelo a tres vueltas.','Corra online com um amigo ou treine seu piloto de IA para um duelo de três voltas.']
  ]);
  document.title='APEX KART · '+message('双人卡丁车竞速','Head-to-Head Kart Racing');
})();
