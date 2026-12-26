// Narrow, read-only XLSX adapter for the browser. It never opens linked files.
// Only explicit values in the selected worksheet enter the text table.
import { SheetError, limits } from './ledger.mjs';
import { mainNS, pkgNS, docNS, mime, crc32 } from './xlsx.mjs';

const excelSizes = { entries: 1024, part: 20 * 1024 ** 2, total: 48 * 1024 ** 2 };
function bookCheck(ok, code = 'badBook', row = 0) {
  if (!ok) throw new SheetError(code, row);
}
function xmlBytes(bytes) {
  try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
  catch { throw new SheetError('badBook'); }
}

async function inflatePart(bytes, size) {
  let stream;
  try { stream = new DecompressionStream('deflate-raw'); }
  catch { throw new SheetError('noInflate'); }
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const out = new Uint8Array(size);
  let written = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bookCheck(written + value.byteLength <= size);
      out.set(value,written);
      written += value.byteLength;
    }
    bookCheck(written === size);
    return out;
  } catch {
    try { await reader.cancel(); } catch {}
    throw new SheetError('badBook');
  } finally { reader.releaseLock(); }
}

// Read classic ZIP directory records, then decode only the XML parts we need.
// No files are written to disk. All offsets are relative to the provided view.
export function excelArchive(bytes) {
  bookCheck(bytes instanceof Uint8Array && bytes.byteLength >= 22);
  bookCheck(bytes.length <= limits.bytes,'large');
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16 = o => view.getUint16(o,true), u32 = o => view.getUint32(o,true);
  const entries = new Map();
  let end = bytes.length - 22;
  for (const min = Math.max(0,end-65535); end >= min; end--) {
    if (u32(end) === 0x06054b50 && end+22+u16(end+20) === bytes.length) break;
  }
  bookCheck(end >= 0 && end >= bytes.length-65557 && !u32(end+4));
  const count = u16(end+10), start = u32(end+16);
  bookCheck(count > 0 && u16(end+8) === count && start + u32(end+12) === end);
  bookCheck(count <= excelSizes.entries,'bookSize');
  let cursor = start, total = 0;
  for (let i=0; i<count; i++) {
    bookCheck(cursor+46 <= end && u32(cursor) === 0x02014b50 && !u16(cursor+34));
    const flags = u16(cursor+8), method = u16(cursor+10), checksum = u32(cursor+16);
    const compressed = u32(cursor+20), size = u32(cursor+24), len = u16(cursor+28), pos = u32(cursor+42);
    const next = cursor+46+len+u16(cursor+30)+u16(cursor+32);
    bookCheck(next <= end && len > 0 && len <= 1024);
    bookCheck(!(flags & 0x2041) && (method === 0 || method === 8));
    bookCheck(size <= excelSizes.part && (total += size) <= excelSizes.total,'bookSize');
    const name = xmlBytes(bytes.subarray(cursor+46,cursor+46+len));
    bookCheck(!entries.has(name) && !/[\\\0]/.test(name) && !name.split('/').includes('..'));
    bookCheck(pos+30 <= start && u32(pos) === 0x04034b50 && u16(pos+8) === method && u16(pos+6) === flags);
    const body = pos+30+len+u16(pos+28);
    bookCheck(u16(pos+26) === len && body+compressed <= start);
    bookCheck(xmlBytes(bytes.subarray(pos+30,pos+30+len)) === name);
    entries.set(name,{body,compressed,method,checksum,size});
    cursor = next;
  }
  bookCheck(cursor === end);
  return async name => {
    const entry = entries.get(name);
    bookCheck(entry);
    const {body,compressed,method,checksum,size} = entry;
    const chunk = bytes.subarray(body,body+compressed);
    const value = method ? await inflatePart(chunk,size) : chunk;
    bookCheck(value.length === size && crc32(value) === checksum);
    return xmlBytes(value);
  };
}

function partRoot(text,name,ns=mainNS) {
  bookCheck(!/<!DOCTYPE|<!ENTITY/i.test(text));
  const parsed = new DOMParser().parseFromString(text,'application/xml');
  const root = parsed.documentElement;
  bookCheck(root?.localName === name && root.namespaceURI === ns &&
    !parsed.getElementsByTagNameNS('*','parsererror').length);
  return root;
}
function named(el,tag,ns=mainNS) {
  return el && el.namespaceURI === ns && el.localName === tag;
}
function child(el,tag) {
  for (const n of el.children) if (named(n,tag)) return n;
  return null;
}
function positive(s) {
  bookCheck(/^[1-9]\d{0,6}$/.test(s));
  return Number(s);
}
const onFlag = (el,key) => ['1','true'].includes(el.getAttribute(key));
const zeroSize = (el,key) => el.hasAttribute(key) && Number(el.getAttribute(key)) === 0;
const unquoteCell = s => s.replace(/_x([a-fA-F0-9]{4})_/g,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
function stringParts(el) {
  let s = '';
  if (el) for (const part of el.children) {
    // Exclude phonetic guides, which duplicate the text for some languages.
    if (named(part,'t')) s += unquoteCell(part.textContent);
    else if (named(part,'r')) s += unquoteCell(child(part,'t')?.textContent || '');
  }
  bookCheck(s.length <= limits.length,'cell');
  bookCheck(!/[\0\ufffe\uffff\ud800-\udfff]/u.test(s));
  return s;
}
function pickValue(c,strings,row) {
  bookCheck(!child(c,'f'),'bookFormula',row);
  const type = c.getAttribute('t') || 'n';
  const raw = child(c,'v')?.textContent ?? '';
  bookCheck(type !== 'e','bookCell',row);
  if (type === 'inlineStr') return [stringParts(child(c,'is')),false];
  if (raw === '') return ['',false];
  if (type === 's') {
    const idx = raw.trim();
    bookCheck(/^\d{1,8}$/.test(idx) && Number(idx) < strings.length);
    return [strings[Number(idx)],false];
  }
  if (type === 'str') return [unquoteCell(raw),false];
  if (type === 'b' && /^[01]$/.test(raw)) return [raw === '1' ? 'TRUE' : 'FALSE',false];
  if (type === 'd') return [raw,true];
  if (type === 'n' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return [raw,true];
  throw new SheetError('bookCell',row);
}
function columnPosition(reference,row,fallback) {
  if (reference === null) return fallback;
  const parts = /^([A-Z]{1,3})([1-9]\d*)$/.exec(reference);
  bookCheck(parts && Number(parts[2]) === row);
  let index = 0;
  for (const ch of parts[1]) index = 26*index + ch.charCodeAt(0)-64;
  return index-1;
}

function excelTable(sheet,strings) {
  const data = child(sheet,'sheetData');
  bookCheck(data);
  bookCheck(!child(sheet,'mergeCells') && !onFlag(child(sheet,'sheetFormatPr') || sheet,'zeroHeight'),'bookLayout');
  for (const cols of sheet.children) if (named(cols,'cols')) {
    for (const col of cols.children) bookCheck(!onFlag(col,'hidden') && !zeroSize(col,'width'),'bookLayout');
  }
  const rows = [], numbers = new Set(), encoder = new TextEncoder();
  let height = 0, width = 0, measured = 0, nodes = 0;
  for (const r of data.children) {
    bookCheck(named(r,'row'));
    const row = r.hasAttribute('r') ? positive(r.getAttribute('r')) : height+1;
    bookCheck(row > height);
    height = row;
    bookCheck(!onFlag(r,'hidden') && !zeroSize(r,'ht'),'bookLayout',row);
    let prev = -1;
    for (const c of r.children) {
      if (named(c,'extLst')) continue;
      bookCheck(named(c,'c'));
      bookCheck(++nodes <= limits.cells,'grid',row);
      const col = columnPosition(c.getAttribute('r'),row,prev+1);
      bookCheck(col > prev);
      prev = col;
      // Ignore empty formatting outside the used range. Preserve explicit text,
      // even if it is empty, and fill gaps only once we know the final width.
      if (!child(c,'v') && !child(c,'is') && !child(c,'f') && c.getAttribute('t') !== 'e') continue;
      const [value,isNumber] = pickValue(c,strings,row);
      if (value === '' && !['s','str','inlineStr'].includes(c.getAttribute('t'))) continue;
      width = Math.max(width,col+1);
      bookCheck(width <= limits.columns && row <= limits.records+1 &&
        row * width <= limits.cells,'grid',row);
      bookCheck(value.length <= limits.length,'cell',row);
      bookCheck(!/[\0\ufffe\uffff\ud800-\udfff]/u.test(value));
      measured += encoder.encode(value).length;
      bookCheck(measured <= limits.bytes,'large',row);
      if (isNumber) numbers.add((row-1)*limits.columns+col);
      (rows[row-1] ??= [])[col] = value;
    }
  }
  bookCheck(rows[0]?.some(s=>s.trim()),'header');
  for (let i=0; i<rows.length; i++) {
    const r = rows[i] ??= [];
    for (let j=0; j<width; j++) r[j] ??= '';
  }
  return {rows,width,count:rows.length-1,dialect:'xlsx',numeric:numbers.size,
    isNumeric:(row,col)=>numbers.has(row*limits.columns+col)};
}

function localPart(target) {
  bookCheck(target && !/[:\\?#]/.test(target));
  const path = target.startsWith('/') ? target.slice(1) : 'xl/'+target.replace(/^\.\//,'');
  bookCheck(/^xl\/[^/].*\.xml$/.test(path) && !path.split('/').includes('..'));
  return path;
}
function sharedValues(text) {
  const root = partRoot(text,'sst'), values = [];
  for (const item of root.children) if (named(item,'si')) {
    bookCheck(values.length < 250000,'bookSize');
    values.push(stringParts(item));
  }
  return values;
}

// Only Transitional SpreadsheetML workbooks with visible, ordinary worksheets.
// Relationships are used solely as in-memory member names. No URL resolution.
export async function openWorkbook(bytes) {
  const read = excelArchive(bytes);
  const ct = pkgNS+'/content-types', rel = pkgNS+'/relationships';
  const types = partRoot(await read('[Content_Types].xml'),'Types',ct);
  bookCheck(Array.from(types.children).some(e=>named(e,'Override',ct) &&
    e.getAttribute('PartName')==='/xl/workbook.xml' &&
    e.getAttribute('ContentType')===mime+'.sheet.main+xml'),'bookType');
  const links = partRoot(await read('xl/_rels/workbook.xml.rels'),'Relationships',rel);
  const targets = new Map();
  let stringPath;
  for (const e of links.children) {
    if (!named(e,'Relationship',rel)) continue;
    const mode = e.getAttribute('TargetMode');
    if (mode && mode !== 'Internal') continue;
    const kind = e.getAttribute('Type');
    if (kind === docNS+'/sharedStrings') {
      bookCheck(!stringPath);
      stringPath = localPart(e.getAttribute('Target'));
    } else if (kind === docNS+'/worksheet') {
      const id = e.getAttribute('Id');
      bookCheck(id && !targets.has(id));
      targets.set(id,localPart(e.getAttribute('Target')));
    }
  }
  const root = partRoot(await read('xl/workbook.xml'),'workbook');
  const sheets = child(root,'sheets'), names = [], paths = [];
  bookCheck(sheets);
  for (const s of sheets.children) {
    if (!named(s,'sheet') || (s.hasAttribute('state') && s.getAttribute('state') !== 'visible')) continue;
    const target = targets.get(s.getAttributeNS(docNS,'id'));
    if (!target) continue;
    const name = unquoteCell(s.getAttribute('name') || '');
    bookCheck(name.length && name.length <= 255 && !names.includes(name));
    names.push(name);
    paths.push(target);
  }
  bookCheck(names.length,'bookType');
  let shared;
  return {
    names,
    async table(index) {
      bookCheck(Number.isInteger(index) && index >= 0 && index < paths.length);
      shared ??= stringPath ? read(stringPath).then(sharedValues) : Promise.resolve([]);
      const strings = await shared;
      const sheet = partRoot(await read(paths[index]),'worksheet');
      return excelTable(sheet,strings);
    }
  };
}
