import { limits, encodings, separators, SheetError, decodeFile, parseTable, scan, flags, compare } from './ledger.mjs';
import { workbook, outcomes, columnName, exceptions } from './xlsx.mjs';
import { openWorkbook } from './read-xlsx.mjs';
import { original, returnedSample } from './sample.mjs';
import { changedSpan, initialView } from './highlight.mjs';

const $ = id => document.getElementById(id);
const element = (tag, text, cls = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
// Read only the chosen demo on startup. Fragment changes never replace an open table.
let { zh, checking } = initialView(location.hash, navigator.language);
let cursor = 0, state;
const size = 8;
const say = (en,cn) => zh ? cn : en;
const words = {
  title:['Keep IDs intact in Excel.','把编号原样带进 Excel。'],
  subtitle:['Save IDs as text. Compare a returned Excel sheet with your original CSV, TSV or XLSX.','把编号存成文本，保住开头的 0 和长编号。收到 Excel 后直接和 CSV、TSV 或 Excel 原表核对。'],
  local:['Runs on this device','仅在本机处理'], convert:['Save as text XLSX','转成文本型 Excel'],compare:['Check returned IDs','核对回传编号'],
  sample:['Load example','载入示例'],clear:['Clear','清空'],paste:['Paste','粘贴'],open:['Choose file','选择文件'],
  encoding:['Encoding','编码'],delimiter:['Separator','分隔符'],key:['Match rows by','用哪列对齐行'],value:['ID to check','核对哪列编号'],
  before:['Original','原表'],after:['Returned','回传表'],badge:['Example','示例'],use:['Load text','载入文本'],cancel:['Cancel','取消'],
  pasted:['Pasted text','粘贴的文本'],hint:['Drop CSV, TSV or XLSX here','拖入 CSV、TSV 或 XLSX'],pending:['Reading…','读取中…'],
  comma:['Comma ( , )','逗号 ,'],tab:['Tab','制表符'],semi:['Semicolon ( ; )','分号 ;'],pipe:['Pipe ( | )','竖线 |'],auto:['Auto','自动'],
  zero:['Leading zero','前导零'],long:['16+ digits','16 位以上'],date:['Date-like','像日期'],sci:['Exponent','像科学计数法'],
  prefix:['Formula prefix','公式前缀'],space:['Outer spaces','首尾有空白'],
  notes:['Formats & limits','格式与使用限制'],offline:['Offline version ↗','下载离线版 ↗'],
  literal:['All columns, including dates and amounts, are exported as text. Highlights are only hints. Already missing digits cannot be recovered.','所有列都按文本导出，包括日期和金额。高亮只为提醒，已经丢失的数字无法恢复。'],
  keys:['For comparison, choose an unchanged, unique key separate from the ID you want to verify. Header names may differ. Keys match exactly, including spaces and case.','核对时用一列稳定且唯一的记录号对齐两表，另选一列要核对的编号。表头可以不同，记录号需逐字一致，包括空格和大小写。'],
  join:['Blank keys are listed separately. A repeated key counts as one review group with each source and return row shown separately. Even two blank IDs need review. Row numbers count records, with the header as row 1.','空记录号逐条列出，重复记录号算一组并拆行显示，不强行配对。两边编号都为空时仍需核对。行号按记录计数，表头为第 1 行。'],
  limit:['First row must be a header. Use comma, tab, semicolon or pipe. Auto reads UTF-8 or UTF-16 with a byte order mark. Choose legacy encodings manually. Per input, 12 MiB (both file and decoded UTF-8), 50,000 records, 512 columns, 150,000 cells and 32,767 UTF-16 units per cell. Combined output allows 360,000 cells and 26 million UTF-16 units.','首行为表头，支持逗号、制表符、分号和竖线。自动识别 UTF-8 或带字节序标记的 UTF-16，其余编码请手选。每份输入原文件及转为 UTF-8 后均不超过 12 MiB，最多 5 万条、512 列、15 万单元格，每格不超过 32,767 个 UTF-16 单元。合并导出最多 36 万格、2,600 万个 UTF-16 单元。'],
  privacy:['The app does not send or store your tables. Downloads stay on your device. Clear the page when you are done. Paste uses the text your clipboard supplies, which may have normalized line breaks.','工具不会上传或保存表格，下载文件保留在本机。用完可以清空页面。粘贴以剪贴板文本为准，换行可能已经变化。'],
  large:['File exceeds 12 MiB. Split the file first.','文件超过 12 MiB，请先拆分。'],grid:['Table too large. Split it into smaller parts.','表格过大，请拆分后再试。'],
  cell:['Cell too long for Excel.','单元格超过 Excel 长度限制。'],encodingError:['Cannot decode this file. Select its actual encoding.','无法解码，请选择文件原本的编码。'],
  delimiterError:['Select the separator explicitly.','请明确选择分隔符。'],empty:['No input.','输入为空。'],binary:['Choose a CSV, TSV or XLSX file.','请选择 CSV、TSV 或 XLSX 文件。'],
  remove:['Remove','移除'],sheet:['Worksheet','选择工作表'],pair:['Use another tab as return','用另一页作回传表'],
  bookInfo:['XLSX reads stored values on one visible sheet. Formulas, errors, merged cells and hidden rows or columns are unsupported. Number formatting, styling and other sheets are omitted from exports. Matching IDs stored as numbers or dates still need review. Use a recent browser with raw DEFLATE support.','XLSX 只读取选中工作表的存储值。不支持公式、错误值、合并单元格或隐藏行列。导出不保留格式和其他工作表。存为数字或日期的编号，即使值相同也会列入核对。请使用支持原始 DEFLATE 解压的新版浏览器。'],
  badBook:['Could not read this workbook. Use a standard, unencrypted XLSX copy.','无法读取工作簿，请选用标准、未加密的 XLSX 副本。'],
  bookType:['Choose a standard XLSX with a visible worksheet. XLS, XLSB and XLSM are unsupported.','请选择有可见工作表的标准 XLSX。不支持 XLS、XLSB 和 XLSM。'],
  bookSize:['Workbook expands beyond the limit. Try a smaller workbook.','工作簿解压后超出限制，请改用较小的文件。'],
  bookFormula:['Formula found. Copy the required data as values into a new sheet or select another tab.','有公式。请另建一页，只粘贴需要的数据值，或切换工作表。'],
  bookLayout:['This sheet has hidden rows or columns, or merged cells. Choose a plain table with only the intended rows.','此页含隐藏行列或合并单元格，请选择只含所需数据的普通表格。'],
  bookCell:['Unsupported or error cell. Select a sheet with plain values.','有错误值或不支持的单元格，请选择纯数值和文本的工作表。'],
  noInflate:['Use a recent browser to read compressed Excel files.','请用新版浏览器打开压缩的 Excel 工作簿。'],
  sameSheet:['Pick two different worksheets to compare.','请选两张不同的工作表核对。'],
  quote:['Check quotes and separator.','请核对引号及分隔符。'],header:['Include a non-empty header row.','需要一行非空表头。'],shape:['Column count differs from header. Check the separator.','此行列数与表头不同，请检查分隔符。'],
  index:['Select a key and an ID in each table. You need at least two columns.','请为两张表各选记录号和待核对编号，每张表至少需要两列。'],
  distinct:['Choose different columns for the key and the ID.','对齐行和核对编号需要选择不同的列。'],
  outputLimit:['Combined workbook too large. Compare smaller batches.','合并导出超过限制，请分批核对。'],
  generic:['Could not process that input. Check the format and try again.','处理未完成，请检查输入格式。'],
  single:['Drop one file at a time.','一次请拖入一个文件。'],choose:['Select column','请选择列'],
  allGood:['All checked IDs match.','已核对的编号全部相同。'],none:['No rows to show.','没有符合条件的记录。'],
  download:['Download XLSX','下载 Excel'],report:['Download review','下载核对表'],
  marked:['Only highlighted rows','只看高亮行'],diff:['Only rows for review','只看待核对行'],
  action:['Every column will be saved as text, including amounts and dates.','全部列都将按文本保存，包括金额和日期。'],
  how:['Match on a stable key. Highlights show the span between the common start and end of two IDs. Both sheets are included as text.','按稳定的记录号对齐。高亮显示两个编号去掉相同开头和结尾后的差异段。导出附上两张表的文本副本。'],
  start:['Choose a file or paste a table with a header.','选择文件，或粘贴带表头的文本。'],
  loadBoth:['Load both tables. Use an unchanged record key to align their rows.','请载入两张表，用未发生变化的记录号对齐。'],
  enter:['Paste a table with a header row','在此粘贴包含表头的数据'],
  downloaded:['Download requested. Look for the XLSX in your browser downloads.','已请求下载，可在浏览器下载列表查看 Excel 文件。'],
  prev:['Previous page','上一页'],next:['Next page','下一页']
};
const t = k => (words[k] || outcomes[k] || words.generic)[zh ? 1 : 0];
function message(err) {
  const code = err?.code || err?.message;
  const reason = code === 'encoding' || code === 'delimiter' ? code + 'Error' : code;
  return (err?.row ? say('Row '+err.row+' · ','第 '+err.row+' 行 · ') : '') + t(reason);
}
function setOptions(drop,list,value) {
  drop.replaceChildren(...list.map(([key,label])=>new Option(label,String(key))));
  drop.value = String(value);
}
function inputBox(idx) {
  const el = $('source').content.firstElementChild.cloneNode(true);
  $('sources').append(el);
  const get = cls => el.querySelector('.' + cls);
  const box = {el,get,idx,seq:0};
  const area = get('pasting'), file = get('file'), ta = el.querySelector('textarea');
  const paste = visible => {
    if (visible && (box.source?.type === 'pending' || box.source?.reading)) resetBox(box,null);
    area.hidden = !visible;
    get('pasteButton').setAttribute('aria-expanded',String(visible));
    if (visible) ta.focus(); else ta.value = '';
    redraw();
  };
  get('pasteButton').onclick = () => paste(area.hidden);
  get('cancel').onclick = () => paste(false);
  get('confirm').onclick = () => load(box,{type:'paste',data:ta.value});
  get('remove').onclick = () => { load(box,null); get('upload').focus(); };
  get('upload').onclick = () => file.click();
  file.onchange = () => { const f = file.files[0]; if (f) openFile(box, f); file.value=''; };
  for (const key of ['encoding','delimiter']) get(key).onchange = () => {
    box[key] = get(key).value;
    parseBox(box);
    refresh();
  };
  for (const key of ['key','value']) get(key).onchange = () => {
    box[key] = +get(key).value;
    if (idx === 0 && inputs[1].table) syncColumns(inputs[1],key);
    refresh();
  };
  get('sheet').onchange = () => chooseSheet(box,box.source,+get('sheet').value);
  get('pair').onclick = () => {
    const source = box.source;
    if (idx || !checking || !source?.book || inputs[1].source || !inputs[1].get('pasting').hidden) return;
    chooseSheet(inputs[1],source,(source.index+1) % source.book.names.length);
  };
  el.ondragover = e => { e.preventDefault(); el.classList.add('drag'); };
  el.ondragleave = () => el.classList.remove('drag');
  el.ondrop = e => {
    e.preventDefault(); el.classList.remove('drag');
    const files = e.dataTransfer.files;
    if (files.length === 1) openFile(box,files[0]);
    else load(box,{type:'error',error:new SheetError('single')});
  };
  return box;
}
const inputs = [inputBox(0),inputBox(1)];
function syncColumns(box,prop) {
  const a = inputs[0];
  if (!box.idx || !a.table || !box.table) return;
  const name = a.table.rows[0][a[prop]];
  const matches = box.table.rows[0].map((h,i) => h === name && h.trim() ? i : -1).filter(i=>i>=0);
  box[prop] = matches.length===1 && a.table.rows[0].filter(h=>h===name).length === 1 ? matches[0] : -1;
}
function parseBox(box) {
  box.table = null; box.error = box.source?.error || null; box.code = '';
  box.key = 0; box.value = -1;
  if (box.error || !box.source || (box.source.data == null && !box.source.grid)) return;
  try {
    if (box.source.grid) box.table = box.source.grid;
    else {
      const data = box.source.data;
      const decoded = typeof data === 'string' ? {text:data,encoding:'utf-8'} : decodeFile(data,box.encoding);
      box.code = decoded.encoding;
      box.table = parseTable(decoded.text,box.delimiter);
    }
    box.value = box.table.width > 1 ? 1 : -1;
    for (const prop of ['key','value']) syncColumns(inputs[1],prop);
  } catch(err) { box.error = err; }
}
function resetBox(box,source) {
  box.seq++; box.source = source;
  box.encoding = 'auto'; box.delimiter = 'auto';
  box.get('pasting').hidden = true; box.get('pasteButton').setAttribute('aria-expanded','false');
  box.el.querySelector('textarea').value = ''; box.get('file').value = '';
  parseBox(box);
}
function load(box,source) {
  const other = inputs[1-box.idx];
  if (other.source?.type === 'demo') resetBox(other,null);
  resetBox(box,source);
  refresh();
}
async function chooseSheet(box,{book,name},index) {
  const current = {type:'book',book,name,index};
  load(box,{...current,reading:true});
  const seq = box.seq;
  try {
    const grid = await book.table(index);
    if (seq === box.seq) load(box,{...current,grid});
  } catch(error) {
    if (seq === box.seq) load(box,{...current,error});
  }
}
async function openFile(box,file) {
  load(box,{type:'pending',name:file.name});
  const seq = box.seq;
  try {
    if (file.size > limits.bytes) throw new SheetError('large');
    const data = new Uint8Array(await file.arrayBuffer());
    if (seq !== box.seq) return;
    if (/\.(?:xls|xlsm|xlsb|xltm|ods)$/i.test(file.name)) throw new SheetError('bookType');
    if (/\.xlsx$/i.test(file.name) || data[0] === 80 && data[1] === 75 && data[2] === 3 && data[3] === 4) {
      const book = await openWorkbook(data);
      if (seq === box.seq) await chooseSheet(box,{book,name:file.name},0);
    } else load(box,{type:'file',data,name:file.name});
  } catch(error) { if (box.seq === seq) load(box,{type:'error',error,name:file.name}); }
}
function drawBox(box) {
  const { el,get,idx,source,table } = box;
  el.hidden = !checking && !!idx;
  const name = t(idx ? 'after' : 'before');
  el.setAttribute('aria-label',name);
  get('role').textContent = name;
  get('remove').hidden = !source || source.type === 'demo';
  get('remove').setAttribute('aria-label',t('remove')+' · '+name);
  get('badge').hidden = source?.type !== 'demo';
  get('badge').textContent = t('badge');
  get('filename').textContent = source?.type === 'pending' || source?.reading ? t('pending') :
    source?.name || t(source?.type === 'paste' ? 'pasted' : 'hint');
  el.querySelector('textarea').placeholder = t('enter');
  el.querySelector('textarea').setAttribute('aria-label',name + ' · ' + t('enter'));
  get('count').textContent = table ? say(table.count+' rows × '+table.width+' columns',table.count+' 条 × '+table.width+' 列') : '';
  get('count').hidden = !table;
  get('encoding').disabled = typeof source?.data !== 'object';
  setOptions(get('encoding'),encodings.map(k=>[k,k==='auto' ? t(k)+(box.encoding==='auto' && box.code?' · '+box.code.toUpperCase():'') : k.toUpperCase()]),box.encoding);
  setOptions(get('delimiter'),['auto',...Object.keys(separators)].map(k=>[k,k==='auto' && table && box.delimiter==='auto' ? t(k)+' · '+t(table.dialect) : t(k)]),box.delimiter);
  for (const k of ['encoding','delimiter']) get(k).closest('label').hidden = source?.data == null || (k==='encoding' && get(k).disabled);
  get('settings').hidden = source?.data == null && !table;
  const book = source?.book;
  get('book').hidden = !book;
  setOptions(get('sheet'),book ? book.names.map((label,i)=>[i,label]) : [],source?.index);
  get('pair').hidden = !book || !!idx || !checking || !table || book.names.length < 2 ||
    !!inputs[1].source || !inputs[1].get('pasting').hidden;
  get('sheetNote').hidden = !table?.numeric;
  get('sheetNote').textContent = table?.numeric ? say(
    table.numeric+' numeric or date cells. Comparing stored values. Excel display formats and lost digits cannot be restored.',
    '有 '+table.numeric+' 格存为数字或日期。按存储值核对，显示格式和已丢失的数字无法还原。') : '';
  el.querySelector('.fields').hidden = !checking || !table;
  for (const k of ['key','value']) setOptions(get(k),table ? [[-1,t('choose')], ...table.rows[0].map((h,i)=>[i,columnName(i)+' · '+(h || '—')])] : [],box[k]);
  get('problem').hidden = !box.error;
  get('problem').textContent = box.error ? message(box.error) : '';
}
function setRows() {
  const only = $('showMarked').checked;
  const { a,report } = state;
  const rows = [];
  let header;
  if (report) {
    const except = exceptions(report,zh);
    header = except[0];
    for (let r=1;r<except.length;r++) rows.push([r,except[r]]);
    if (!only) for (const {status,key,src,dst} of report.records) {
      if (status==='same') rows.push([rows.length+1,[t(status),key,String(src[0].row),src[0].value,String(dst[0].row),dst[0].value]]);
    }
  } else {
    header = a.rows[0];
    for (let i=1;i<a.rows.length;i++) {
      if (!only || a.rows[i].some(s=>flags(s).length)) rows.push([i+1,a.rows[i]]);
    }
  }
  state.display = {header,rows};
  drawGrid();
}
function drawGrid() {
  const {header,rows} = state.display;
  const view = $('preview');
  view.replaceChildren();
  const count = rows.length;
  if (cursor >= count) cursor = 0;
  const end = Math.min(cursor+size,count);
  const range = count ? (cursor+1)+'–'+end : '0';
  $('range').textContent = range+' / '+count;
  $('pages').hidden = count <= size;
  $('indicator').textContent = (Math.floor(cursor/size)+1)+' / '+Math.ceil(count/size);
  $('prev').disabled = cursor===0; $('next').disabled = end===count;
  if (!count) {
    view.append(element('p',state.report?.matched && !state.report.review ? t('allGood') : t('none')));
    return;
  }
  const grid = element('table',''), head = grid.createTHead().insertRow(), body = grid.createTBody();
  if (checking) grid.className = 'pairs';
  head.append(element('th','#'));
  for (let i=0;i<header.length;i++) {
    const cell = element('th','');
    cell.scope = 'col';
    cell.append(element('div',header[i] || '—'));
    head.append(cell);
  }
  for (const [num,row] of rows.slice(cursor,end)) {
    const tr = body.insertRow();
    tr.insertCell().textContent = String(num);
    const parts = checking && row[2] && row[4] ? changedSpan(row[3],row[5]) : null;
    row.forEach((v,i)=>{
      const td = tr.insertCell();
      if (checking) {
        td.dataset.heading = header[i];
        if (i===3 && !row[2] || i===5 && !row[4]) td.dataset.blank = say('No row','无此行');
        else if (v==='') td.dataset.blank = say('Blank','空白');
      }
      const wrap = element('div','');
      const reasons = checking ? [] : flags(v);
      const mark = checking && !i && v!==t('same');
      const label = element('span',v,reasons.length ? 'highlight' : mark ? 'issue' : '');
      const part = parts && (i===3 || i===5) ? parts[i===3?0:1] : null;
      if (part?.changed) {
        const hit=element('mark',part.changed,i===3?'was':'now');
        hit.title = i===3 ? say('Original text','原编号的差异段') : say('Returned text','回传编号的差异段');
        label.replaceChildren(part.before,hit,part.after);
      }
      if (reasons.length) label.title = reasons.map(t).join(' · ');
      wrap.append(label); td.append(wrap);
    });
  }
  view.append(grid);
  view.scrollTop = 0;
}
function alertBox(err) {
  $('warning').textContent = err ? message(err) : '';
  $('warning').hidden = !err;
}
function redraw(){
  const a = inputs[0].table, b = inputs[1].table;
  alertBox();
  $('result').textContent = t(checking?'loadBoth':'start');
  state = null;
  for (const name of ['summary','toolbar','preview','pages']) $(name).hidden = true;
  $('preview').replaceChildren(); $('legend').replaceChildren();
  $('headline').textContent = ''; $('range').textContent = '';
  if (inputs.some(box=> !box.el.hidden && !box.get('pasting').hidden)) {
    $('result').textContent = t('enter'); return;
  }
  if (!a || checking && !b) return;
  const [first,second] = inputs.map(i=>i.source);
  if (checking && first.book && first.book === second.book && first.index === second.index) {
    alertBox(new SheetError('sameSheet')); return;
  }
  let report, analysis;
  try {
    if (checking) report = compare(a,b,{
      keyA:inputs[0].key, valueA:inputs[0].value, keyB:inputs[1].key, valueB:inputs[1].value
    }); else analysis = scan(a);
  } catch(err) { alertBox(err); return; }
  state = { a,b:checking ? b : undefined,report };
  $('summary').hidden = $('toolbar').hidden = $('preview').hidden = false;
  $('saveText').textContent = t(checking?'report':'download');
  $('filtered').textContent = t(checking ? 'diff' : 'marked');
  $('result').textContent = t(checking ? 'how' : 'action');
  $('headline').textContent = checking ?
    say(report.review+' '+(report.review===1?'group':'groups')+' to review',report.review+' 组需要核对') :
    say(analysis.hits+' highlighted '+(analysis.hits===1?'cell':'cells'),analysis.hits+' 格容易变样');
  const counts = checking ? report.totals : analysis.counts;
  for (const [k,n] of Object.entries(counts)) if (n) $('legend').append(element('span',t(k)+' · '+n,k==='same'?'neutral':''));
  if (!$('legend').childNodes.length) $('legend').textContent = a.count ? t('action') : t('none');
  setRows();
}
function refresh(keep=false) {
  if (!keep) {cursor = 0; $('showMarked').checked = checking;}
  inputs.forEach(drawBox);
  $('convert').setAttribute('aria-pressed',String(!checking));
  $('compare').setAttribute('aria-pressed',String(checking));
  redraw();
}
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  $('lang').textContent = zh ? 'English' : '中文';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent=t(el.dataset.t);
  for (const id of ['title','subtitle']) $(id).textContent=t(id);
  for (const id of ['prev','next']) $(id).setAttribute('aria-label',t(id));
  document.title = 'ID Sheet · '+t('title');
  refresh(true);
}
function demo() {
  resetBox(inputs[0],{type:'demo',data:original,name:'parcels.csv'});
  resetBox(inputs[1],{type:'demo',data:returnedSample,name:'parcels-return.csv'});
  refresh();
}
$('reset').onclick = () => {for (const box of inputs) resetBox(box,null);refresh();};
$('sample').onclick = demo;
$('convert').onclick = () => {checking=false;refresh();};
$('compare').onclick = () => {checking=true;refresh();};
$('lang').onclick = () => {zh=!zh;translate();};
$('prev').onclick = () => {cursor=Math.max(0,cursor-size);drawGrid();};
$('next').onclick = () => {cursor+=size;drawGrid();};
$('showMarked').onchange = () => {cursor=0;setRows();};
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>e.preventDefault());
$('save').onclick = () => {
  if (!state) return;
  alertBox();
  try {
    const blob = workbook(state.a,{returned:state.b,report:state.report,zh});
    const link = element('a','');
    link.href = URL.createObjectURL(blob);
    link.download = (inputs[0].source?.type==='demo'?'sample-':'')+(checking?'id-review.xlsx':'id-sheet.xlsx');
    document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    $('result').textContent = t('downloaded');
  } catch(err) {alertBox(err);}
};
demo();
translate();
