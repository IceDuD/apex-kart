'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
const languages = ['en', 'zh-Hans', 'zh-Hant', 'ja', 'ko', 'es', 'pt-BR'];
const tokens = text => (text.match(/\{\w+\}/g) || []).sort();
const named = {amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:'\u00a0', ndash:'–', mdash:'—', hellip:'…', middot:'·'};
function decode(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]\w*);/gi, (_, entity) => {
    if (entity[0] === '#') return String.fromCodePoint(/^#x/i.test(entity)
      ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
    assert.ok(Object.hasOwn(named, entity), 'Add the HTML entity to the decoder: ' + entity);
    return named[entity];
  });
}

const labels = [...html.matchAll(/\bdata-en(?:-alt|-label)?\s*=\s*(["'])(.*?)\1/gs)]
  .map(m => decode(m[2]));
const scripts = [...html.matchAll(/<script\b[^>]*?\bsrc=["'](assets\/[^"'?]+\.js)(?:\?[^"']*)?["']/g)]
  .map(m => m[1]);
const dictionaries = scripts.filter(file => file === 'assets/locale.js' || file.startsWith('assets/i18n/'))
  .map(file => new vm.Script(read(file), {filename:file}));

// Only inspect complete literal arguments. In particular, T(i, 1) in the
// renderer and kartT(zh, en) in the driver parser are not message keys.
const literal = /'(?:\\[\s\S]|[^'\\\r\n])*'|"(?:\\[\s\S]|[^"\\\r\n])*"/.source;
const call = new RegExp('\\b(?:T|t|kartT|tr)\\s*\\(\\s*(' + literal +
  ')\\s*,\\s*(' + literal + ')\\s*(?=,|\\))', 'g');
const messages = new Map();
for (const file of scripts) {
  if (file.startsWith('assets/i18n/')) continue;
  const source = read(file);
  // The shared driver parser accepts a path before its two message arguments.
  const diagnostics = new RegExp('\\bfail\\([^,\\n]+,\\s*(' + literal + ')\\s*,\\s*(' + literal + ')\\s*(?=,|\\))', 'g');
  const errors=file==='assets/drivers.js'?source.matchAll(diagnostics):[];
  for (const match of [...source.matchAll(call),...errors]) {
    const [zh, en] = vm.runInThisContext('[' + match[1] + ',' + match[2] + ']');
    assert.deepEqual(tokens(zh), tokens(en), file + ' · ' + en);
    messages.set(en, file);
  }
}

test('the landing page loads all message catalogs and includes localized labels and controls', () => {
  for (const name of fs.readdirSync(path.join(root, 'assets/i18n'))) {
    if (name.endsWith('.js')) assert.ok(scripts.includes('assets/i18n/' + name), name + ' missing from index.html');
  }
  assert.ok(labels.includes('') && labels.includes('Lap '), 'Preserve the lap prefix and empty suffix');
  assert.ok(messages.has('Language') && messages.has('Automatic'));
  assert.equal(decode('A &amp; B &#39; &#x2192;'), "A & B ' →");
});

for (const code of languages) {
  test(code + ' · static labels and literal messages resolve with matching placeholders', () => {
    // Observe actual registrations, including the inline startup dictionary.
    // Comparing values to English would reject valid translations like "Nitro".
    const registered = new Set();
    class Catalog extends Map {
      set(key, value) {
        if (typeof key === 'string') {
          const context = code + ' · ' + JSON.stringify(key);
          assert.ok(!this.has(key), 'Duplicate translation within one context: '+context);
          assert.equal(typeof value, 'string', context);
          if (key !== 'Lap ' && key !== '') assert.ok(value.trim(), context);
          assert.deepEqual(tokens(value), tokens(key), context);
          registered.add(key);
        }
        return super.set(key, value);
      }
    }
    const page = {
      URL, Map:Catalog, location:{href:'https://example.test/'},
      navigator:{language:code}, document:{documentElement:{}},
      localStorage:{getItem:() => null}
    };
    page.window = page;
    vm.createContext(page);
    for (const script of dictionaries) script.runInContext(page);
    assert.deepEqual(Object.keys(page.KartLocales.names), languages);
    assert.equal(page.document.documentElement.lang, code);
    const missing = new Set();
    function check(en, resolve, source) {
      const value = resolve('简体', en);
      if (code === 'zh-Hans') assert.equal(value, '简体', source);
      else if (code === 'en') assert.equal(value, en, source);
      else if (!registered.has(en)) missing.add(source + ' · ' + JSON.stringify(en));
      else assert.deepEqual(tokens(value), tokens(en), source + ' · ' + en);
    }
    for (const key of labels) check(key, page.KartLocales.label, 'index.html');
    for (const [key, file] of messages) check(key, page.kartT, file);
    assert.deepEqual([...missing], []);
  });
}
