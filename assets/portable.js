// Portable public scores. Neither a driver account nor a room travels with a replay.
(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Sim = node ? require('./sim.js') : globalThis.Sim;
  const Tape = node ? require('./tape.js') : globalThis.KartTape;
  // Room hosts allow 2,048 drivers x 4 circuits x 2 categories and 256 MiB
  // of replay data. Reserve space for all names, scores and JSON escaping.
  const rowLimit = 2048 * 4 * 2;
  const replayLimit = 256 * 1024 * 1024;
  const fileLimit = replayLimit + 16 * 1024 * 1024;
  const ms = seconds => Math.round(seconds * 1000);
  const sameLaps = (a,b) => a.length === b.length && a.every((v,i)=>v === b[i]);
  const fail = (code='invalid') => { throw Error(code); };
  function name(raw) {
    const nick = typeof raw === 'string' && raw.length <= 1024 ? raw.normalize('NFKC').trim() : '';
    if (!/^[\p{L}\p{Nd}_-]{2,16}$/u.test(nick)) fail('name');
    return nick;
  }
  const fold = raw => name(raw).toUpperCase().toLowerCase();

  // Escaped nicknames keep standalone files compatible with the original
  // ASCII-only ghost reader, even for CJK and supplementary-plane names.
  const ascii = text => text.replace(/[^\x00-\x7f]/g, c =>
    '\\u' + c.charCodeAt(0).toString(16).padStart(4,'0'));

  function circuit(id) {
    if (!Number.isInteger(id) || id < 0 || id >= 4) fail('track');
    return Sim.forTrack(id);
  }
  function score(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) fail();
    const {track,mode,source,timeMs,lapsMs} = input;
    const sim = circuit(track);
    if (mode === 'trial' ? source !== 'trial' :
        mode !== 'race' || (source !== 'solo' && source !== 'online')) fail();
    const valid = t => Number.isInteger(t) && t >= ms(sim.length/100) && t <= 86400000;
    if (!valid(timeMs)) fail();
    const result = {name:name(input.name),track,mode,source,timeMs};
    if (mode === 'race') {
      // Rounding the three laps separately can change their sum by 1 ms.
      if (!Array.isArray(lapsMs) || lapsMs.length !== sim.laps ||
          !lapsMs.every(valid) || Math.abs(lapsMs.reduce((sum,t)=>sum+t,0)-timeMs)>1) fail();
      result.lapsMs = lapsMs.slice();
    }
    return result;
  }
  function replay(sim,mode,text) {
    const race = mode === 'race';
    const limit = race ? Tape.raceFileLimit : Tape.ghostFileLimit;
    if (typeof text !== 'string') fail('ghost');
    if (text.length > limit) fail('limit');
    let film;
    try { film = race ? Tape.readRaceFilm(sim,text) : Tape.readBoardGhost(sim,text); }
    catch (e) { fail(e.message === 'track' ? 'track' : 'ghost'); }
    if (film.text.length > limit) fail('limit');
    if (!race) {
      if (film.mode !== 'trial') fail('ghost');
      return {timeMs:ms(film.duration), ghost:film.text};
    }
    // The losing opponent can finish later or time out. Only the designated
    // driver's finish belongs on the board, never the ending timestamp.
    const driver = film.state.cars[film.player];
    return {timeMs:ms(driver.finish),lapsMs:driver.lapTimes.map(ms),ghost:film.text};
  }
  function row(input) {
    const clean = score(input);
    if (input.ghost != null) {
      const clip = replay(circuit(clean.track),clean.mode,input.ghost);
      if (clip.timeMs !== clean.timeMs ||
          (clean.mode === 'race' && !sameLaps(clean.lapsMs,clip.lapsMs))) fail('ghost');
      // Large boards can contain hundreds of MiB of already canonical text.
      // Share the existing string after validation rather than retaining two.
      clean.ghost = clip.ghost === input.ghost ? input.ghost : clip.ghost;
    }
    return clean;
  }

  function ghostFile(input) {
    const clean = row(input);
    if (!clean.ghost) fail('ghost');
    const metadata = ascii(JSON.stringify({nickname:clean.name,source:clean.source}));
    const text = clean.ghost.slice(0,-1) + ',' + metadata.slice(1);
    if (text.length > (clean.mode === 'race' ? Tape.raceFileLimit : Tape.ghostFileLimit)) fail('limit');
    return text;
  }
  function fileName(input) {
    const {name:nick,track,timeMs,mode} = score(input);
    const stamp = Math.floor(timeMs/1000) + '.' + String(timeMs%1000).padStart(3,'0');
    return 'Apex-' + nick + '-0' + (track+1) + '-' + stamp + 's.' +
      (mode === 'race' ? 'race' : 'ghost') + '.json';
  }

  function records(rows) {
    if (!Array.isArray(rows)) fail();
    if (rows.length > rowLimit) fail('limit');
    let bytes = 0;
    return Array.from(rows, input => {
      const clean = row(input);
      bytes += clean.ghost?.length || 0;
      if (bytes > replayLimit) fail('limit');
      return clean;
    });
  }
  function encode(rows) {
    // Rebuild both the public envelope and nested replay fields. Ignore
    // private fields even when handed a raw local or server-side record.
    // Escape each row separately so a single CJK name cannot widen the
    // entire recording collection to a multi-hundred-MiB UTF-16 string.
    const header = JSON.stringify({format:'apex-kart-board',version:1,rules:Sim.rules});
    const lines = records(rows).map(r => ascii(JSON.stringify(r)));
    const text = header.slice(0,-1) + ',"records":[' + lines.join(',') + ']}';
    if (text.length > fileLimit) fail('limit');
    return text;
  }
  function read(text,fallbackName) {
    if (typeof text !== 'string') fail();
    if (text.length > fileLimit) fail('limit');
    // Count UTF-8 bytes in large external files without allocating another
    // copy. Every code unit uses at most three bytes (surrogate pairs use four).
    if (text.length > fileLimit/3 && /[^\x00-\x7f]/.test(text)) {
      let bytes = 0;
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        bytes += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
        if (bytes > fileLimit) fail('limit');
      }
    }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    let file;
    try { file = JSON.parse(text); } catch { fail(); }
    if (!file || file.version !== 1) fail();
    if (file.format === 'apex-kart-board') {
      if (file.rules !== Sim.rules) fail('rules');
      return records(file.records);
    }
    const race = file.format === 'apex-kart-race';
    if (!race && file.format !== 'apex-kart-ghost') fail();
    if (text.length > (race ? Tape.raceFileLimit : Tape.ghostFileLimit)) fail('limit');
    if (race && file.rules !== Sim.rules) fail('rules');
    const track = file.circuit, mode = race ? 'race' : 'trial';
    const source = file.source === undefined ? (race ? 'solo' : 'trial') : file.source;
    const clip = replay(circuit(track),mode,ascii(text));
    const nick = file.nickname === undefined ? fallbackName : file.nickname;
    return [{...score({name:nick,track,mode,source,...clip}),ghost:clip.ghost}];
  }

  // Both arrays are already validated. Keep the first spelling of each
  // nickname, even across circuits, without mutating the stored collection.
  function merge(existing,incoming) {
    const names = new Map(), best = new Map();
    const counts = {added:0,improved:0,attached:0,skipped:0};
    function put(r) {
      const person = fold(r.name), key = person + '/' + r.track + '/' + r.mode;
      if (!names.has(person)) names.set(person,r.name);
      const previous = best.get(key);
      const attach = previous && previous.timeMs === r.timeMs && !previous.ghost && r.ghost &&
        previous.source === r.source && (r.mode === 'trial' || sameLaps(previous.lapsMs,r.lapsMs));
      if (previous && previous.timeMs <= r.timeMs && !attach) return 'skipped';
      best.set(key,{...r,name:names.get(person)});
      return !previous ? 'added' : attach ? 'attached' : 'improved';
    }
    for (const r of existing) put(r);
    for (const r of incoming) counts[put(r)]++;
    const rows = Array.from(best.values());
    if (rows.length > rowLimit ||
        rows.reduce((sum,r)=>sum+(r.ghost?.length || 0),0) > replayLimit) fail('limit');
    return {rows,...counts};
  }
  const api = {name,fold,row,read,encode,ghostFile,fileName,merge,fileLimit,replayLimit,rowLimit};
  if (node) module.exports = api;
  else globalThis.KartPortable = api;
})();
