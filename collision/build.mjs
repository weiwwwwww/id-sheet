// 构建只依赖 Node 内置模块，离线执行，不下载额外程序。
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';

// 所有路径固定从当前脚本所在位置解析，换行一致才能稳定计算浏览器内容指纹。
function read(name) {
  // 同一内容在 Windows 和 Linux 都转为 LF 生成网页。
  return readFileSync(new URL(name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

// 计算内联代码的内容指纹，限制页面只运行当前构建的代码和样式。
function digest(text) {
  // 浏览器内容安全策略要求 SHA-256 的 Base64 表达。
  return createHash('sha256').update(text, 'utf8').digest('base64');
}

// 直接复用已经验证过的本地表格模块。独立作用域只向本页提供工作簿写入函数。
const writer = read('../src/xlsx.mjs').replace(/^export /gm, '');
const excel = '// 在独立作用域使用项目自带的文本工作簿写入器。\nconst workbook = (() => {\n' +
  writer + '\n// 只对单列转换开放写入入口。\nreturn workbook;\n})();\n';
// 复用纯函数模块，只剥离指定的静态导入和导出，不把构建环境路径带入页面。
const rules = read('rules.mjs').replace(/^export /gm, '');
const column = read('text-column.mjs').replace(/^import \{ splitColumn \} from '\.\/rules\.mjs';\n/m, '')
  .replace(/^import \{ workbook \} from '\.\.\/src\/xlsx\.mjs';\n/m, '').replace(/^export /gm, '');
const logic = read('interface.mjs').replace(/^import \{ analyze, makeReport, bounds \} from '\.\/rules\.mjs';\n/m, '')
  .replace(/^import \{ makeTextColumn \} from '\.\/text-column\.mjs';\n/m, '');
// 在同一封闭的页面脚本中组合四个本地模块。样式和脚本都根据本次内容生成指纹。
const code = "// 用独立作用域运行本页逻辑，避免把粘贴的编号留在全局对象中。\n(() => {\n  // 采用严格模式检查未声明变量。\n  'use strict';\n" + excel + rules + '\n' + column + '\n' + logic + '\n})();';
const style = read('style.css');
const template = read('template.html');
// 仅编译核对语法，不在构建过程中实际处理任何用户数据。
new Script(code, { filename: 'id-sheet-collision.js' });
assert.doesNotMatch(code, /<\/script|\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|clipboard|eval)\b|\.innerHTML\b|\.outerHTML\b|\bdocument\.cookie\b/i);
assert.doesNotMatch(style, /<\/style|@import\b|url\s*\(/i);
// 保留两种语言的静态标题和链接，搜索及分享时可以直接进入目标语言。
const base = 'https://weiwwwwww.github.io/id-sheet/collision/';
const languages = [
  { LANG: 'en', folder: '', FILTER: 'Show rows', TITLE: 'Will Excel merge your IDs? Check leading zeros and 15-digit precision · ID Sheet',
    DESCRIPTION: 'Check leading zeros and long IDs before Excel changes them. Download an ID-free row report or save the original column as text in an Excel workbook. Works offline.' },
  { LANG: 'zh-CN', folder: 'zh/', FILTER: '筛选行', TITLE: 'Excel 编号导入前检查 · 前导零与 15 位精度会让哪些编号相同？',
    DESCRIPTION: '粘贴一列订单号、运单号或货号，查找 Excel 数值导入后可能变成同一个数字的不同编号。本机检查，可分享不含原值的行号表，或将原始编号按文本保存为 Excel。' }
];
// 每份页面均为一个可以单独保存的 HTML 文件，现有表格工具不会被改写。
for (const locale of languages) {
  // 只替换模板中声明的字段，避免用字符串替换误解释程序里的特殊符号。
  const keys = { ...locale, STYLEHASH: digest(style), CODEHASH: digest(code), STYLE: style, CODE: code, CANONICAL: base + locale.folder };
  let html = template.replace(/@@([A-Z]+)@@/g, (_, name) => {
    // 缺少文案、脚本或安全配置时终止生成，不输出半成品。
    assert.ok(Object.hasOwn(keys, name), name);
    return keys[name];
  });
  // 没有脚本时，中文页的手动工具链接也应进入中文界面。
  if (locale.LANG === 'zh-CN') {
    // 只改写页面上的原有导航 href，不修改任何内联脚本。
    html = html.replaceAll('href="https://weiwwwwww.github.io/id-sheet/#en', 'href="https://weiwwwwww.github.io/id-sheet/#zh');
  }
  // 不允许任何未填充字段、表单、外部脚本、嵌入框架和远程图片。
  assert.doesNotMatch(html, /@@[A-Z]+@@|<script[^>]+src|<(?:form|iframe|img)\b/i);
  assert.equal((html.match(/<script>/g) || []).length, 1);
  assert.equal((html.match(/<style>/g) || []).length, 1);
  assert.equal(digest(html.split('<script>')[1].split('</script>')[0]), keys.CODEHASH);
  assert.equal(digest(html.split('<style>')[1].split('</style>')[0]), keys.STYLEHASH);
  // 只写本项目的两个固定页面路径。
  const out = new URL('../docs/collision/' + locale.folder, import.meta.url);
  mkdirSync(out, { recursive: true });
  writeFileSync(new URL('index.html', out), html, 'utf8');
  console.log(locale.LANG, Buffer.byteLength(html), 'bytes');
}
