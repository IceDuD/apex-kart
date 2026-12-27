// Run node tools/standalone.js --check or give a destination outside this repository.
// No templates are copied into the application. Read its current script and
// stylesheet order every time so new modules are included automatically.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {Script} = require('node:vm');
const root = path.resolve(__dirname, '..');
const target = process.argv[2] || '--check';
const seen = new Set();
const types = {
  '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml', '.wav':'audio/wav',
  '.jpg':'image/jpeg', '.woff2':'font/woff2', '.json':'application/json', '.md':'text/markdown', '.zip':'application/zip'
};
function read(src, encoding) {
  const file = path.resolve(root, src.split('?')[0]);
  if (!file.startsWith(root + path.sep)) throw Error('Invalid local path: ' + src);
  seen.add(file);
  return fs.readFileSync(file, encoding);
}
function data(src) {
  const mime = types[path.extname(src.split('?')[0])];
  if (!mime) throw Error('Unknown media type: ' + src);
  return 'data:' + mime + ';base64,' + read(src).toString('base64');
}
function embedMedia(text) {
  return text.replace(/(["'])(?:\.\/)?((?:assets|docs)\/[\w./+-]+\.(?:webp|png|svg|wav|jpg|woff2|json|md|zip)(?:\?v=[\w.-]+)?)\1/g,
    (_, quote, src) => quote + data(src) + quote);
}
const tracks = Object.fromEntries(['circuit','canyon','alpine','neon'].map(name => [name, data('assets/' + name + '.webp')]));
function script(src) {
  // Dynamic track lookups normally resolve against the first linked CSS
  // file. In a single document both this file and the board use a tiny map.
  const js = embedMedia(read(src, 'utf8'))
    .replaceAll("new URL(image+'.webp',document.querySelector('link[rel=stylesheet]').href).href", 'window.apexOfflineTracks[image]')
    .replace(/['"]assets\/['"]\s*\+\s*(courses\[[\w.]+\]\[2\])\s*\+\s*['"]\.webp['"]/g,
      (_, key) => 'window.apexOfflineTracks[' + key + ']');
  if (/['"](?:\.\/)?(?:assets|docs)\//.test(js) || js.includes('link[rel=stylesheet]'))
    throw Error('Unhandled file resource in ' + src);
  return '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>';
}
function style(src) {
  const css = read(src, 'utf8').replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/g, (all, quote, name) => {
    if (/^(?:#|data:)/.test(name)) return all;
    return 'url("' + data(path.join(path.dirname(src),name)) + '")';
  });
  if (/@import\b|<\/style/i.test(css)) throw Error('Unhandled stylesheet dependency in ' + src);
  return '<style>\n' + css + '\n</style>';
}
const html = embedMedia(read('index.html', 'utf8'))
  .replace(/<link\b[^>]*\brel="(?:manifest|preload|modulepreload)"[^>]*>/gi, '')
  .replace(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/gi, (_, src) => style(src))
  .replace(/<script\s+src="([^"]+)">\s*<\/script>/gi, (_,src) => script(src))
  .replace('</head>', () => '<script>window.apexOfflineTracks=' + JSON.stringify(tracks) + ';</script>\n</head>');
if (/\b(?:src|href|srcset)=["'](?:\.\/)?(?:assets|docs)\//i.test(html) ||
    /<script\b[^>]*\bsrc=|<link\b[^>]*rel="(?:manifest|stylesheet|preload)"/i.test(html))
  throw Error('Unresolved resource in HTML');
let scripts = 0;
for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/gi))
  new Script(match[1], {filename:'inline-' + (++scripts) + '.js'});
if (scripts < 2 || !html.includes('window.apexOfflineTracks[image]')) throw Error('Incomplete preview');
console.log('Inlined', seen.size - 1, 'assets;', scripts, 'scripts checked;', Buffer.byteLength(html), 'bytes');
if (target !== '--check') {
  const relative = path.relative(root,path.resolve(target));
  if (path.extname(target).toLowerCase() !== '.html' || (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)))
    throw Error('Output must be an HTML file outside the project');
  fs.mkdirSync(path.dirname(target), {recursive:true});
  fs.writeFileSync(target, html, 'utf8');
  console.log(path.resolve(target));
}
