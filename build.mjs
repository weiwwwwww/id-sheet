import fs from 'node:fs';
import assert from 'node:assert/strict';
const get = name => fs.readFileSync(new URL('./src/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const src = ['ledger.mjs','xlsx.mjs','read-xlsx.mjs','sample.mjs','highlight.mjs','ui.mjs'].map(f=>
  get(f).replace(/^import .*;$/gm,'').replace(/^export /gm,'')
).join('\n');
const code = "(() => { 'use strict';\n" + src + "\n})();";
new Function(code);
assert(!/<\/script|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|eval)\s*\(/i.test(code));
const html = get('page.html').replace('/*APP_STYLE*/',()=>get('style.css')).replace('/*APP_SCRIPT*/',()=>code);
assert(!/\/\*APP_|<script[^>]+src|https?:\/\/(?!github\.com\/weiwwwwww\/id-sheet|schemas\.openxmlformats\.org\/)/.test(html));
const out = new URL('./docs/',import.meta.url);
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(new URL('index.html',out),html);
fs.writeFileSync(new URL('.nojekyll',out),'');
console.log('docs/index.html '+Buffer.byteLength(html)+' bytes');
