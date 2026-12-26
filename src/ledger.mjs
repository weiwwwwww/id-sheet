// Every input remains a string. Never use a numeric value as a record key.
export const limits = Object.freeze({ bytes: 12 * 1024 * 1024, cells: 150000, columns: 512, records: 50000, length: 32767 });
export const separators = Object.freeze({ comma: ',', tab: '\t', semi: ';', pipe: '|' });
export const encodings = ['auto','utf-8','gb18030','big5','shift_jis','utf-16le','utf-16be','windows-1252'];
export class SheetError extends Error {
  constructor(code, row = 0, n = 0) {
    super(code + (row ? ' @ row ' + row : '') + (n ? ' (' + n + ')' : ''));
    this.code = code; this.row = row; this.n = n;
  }
}
function ensure(value, code, row, n) {
  if (!value) throw new SheetError(code, row, n);
}
export function decodeFile(bytes, encoding = 'auto') {
  ensure(bytes.byteLength <= limits.bytes, 'large');
  ensure(encodings.includes(encoding), 'encoding');
  const marker = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' :
    bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' :
    bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191 ? 'utf-8' : null;
  const code = encoding === 'auto' ? marker || 'utf-8' : encoding;
  try { return { text: new TextDecoder(code, { fatal:true }).decode(bytes), encoding:code }; }
  catch { throw new SheetError('encoding'); }
}
// Strict quote handling. Inside quoted fields, keep the *original* line endings.
function tokenize(text, sep, sample = false) {
  let quoted = false, ended = false, start = 0, prefix = '', row = [], count = 0;
  const out = [];
  const finish = end => {
    const v = prefix + text.slice(start, end);
    ensure(v.length <= limits.length, 'cell', out.length + 1, row.length + 1);
    ensure(row.length < limits.columns && ++count <= limits.cells, 'grid', out.length + 1);
    row.push(v); prefix = ''; ended = false;
  };
  const addRow = () => {
    ensure(out.length <= limits.records, 'grid', out.length + 1);
    out.push(row); row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        prefix += text.slice(start, i);
        if (text[i + 1] === '"') {
          prefix += '"'; start = ++i + 1;
        } else { quoted = false; ended = true; start = i + 1; }
      }
      continue;
    }
    if (ch === sep || ch === '\n' || ch === '\r') {
      finish(i);
      if (ch !== sep) {
        addRow();
        if (sample && out.length >= 24) break;
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
      start = i + 1;
    } else if (ch === '"' && i === start && !ended) {
      quoted = true; start = i + 1;
    } else ensure(!ended && ch !== '"', 'quote', out.length + 1, row.length + 1);
  }
  if (sample && out.length >= 24) return out;
  ensure(!quoted, 'quote', out.length + 1, row.length + 1);
  if (start < text.length || ended || row.length) { finish(text.length); addRow(); }
  return out;
}
function chooseSeparator(text) {
  const ranked = [];
  for (const [key, sep] of Object.entries(separators)) {
    let sample;
    try { sample = tokenize(text, sep, true); }
    catch { continue; }
    const width = sample[0]?.length ?? 0;
    if (width < 2) continue;
    const match = sample.filter(r => r.length === width).length / sample.length;
    ranked.push({ key, score: match * 1000 + Math.min(100,width) / 100 });
  }
  ranked.sort((a,b) => b.score - a.score);
  if (ranked.length > 1 && ranked[0].score === ranked[1].score) throw new SheetError('delimiter');
  return ranked[0]?.key || 'comma';
}
export function parseTable(input, sep = 'auto') {
  const text = input.replace(/^\uFEFF/,'');
  ensure(text.length > 0, 'empty');
  ensure(text.length <= limits.bytes && new TextEncoder().encode(text).length <= limits.bytes, 'large');
  ensure(!text.includes('\0') && !/[\ufffe\uffff]/u.test(text), 'binary');
  const dialect = sep === 'auto' ? chooseSeparator(text) : sep;
  ensure(Object.hasOwn(separators,dialect), 'delimiter');
  const rows = tokenize(text,separators[dialect]);
  const width = rows[0]?.length;
  ensure(width && rows[0].some(s => s.trim()), 'header');
  for (let i=1;i<rows.length;i++) ensure(rows[i].length === width,'shape',i+1,rows[i].length);
  return { rows, width, count: rows.length - 1, dialect };
}
export function flags(text) {
  const found = [];
  const trimmed = text.trim();
  if (/^[+-]?0[0-9]+$/.test(trimmed)) found.push('zero');
  if (/^[+-]?[0-9]{16,}$/.test(trimmed)) found.push('long');
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)[eE][+-]?\d+$/.test(trimmed)) found.push('sci');
  if (/^\d{1,4}[/.–-]\d{1,2}(?:[/.–-]\d{1,4})?(?:[ T]\d\d?:\d\d(?::\d\d)?)?$/.test(trimmed)) found.push('date');
  if (/^[=+@-]/.test(trimmed)) found.push('prefix');
  if (text !== trimmed) found.push('space');
  return found;
}
export function scan(table) {
  const counts = { zero:0, long:0, sci:0, date:0, prefix:0, space:0 };
  const columns = Array(table.width).fill(0), samples = [];
  let hits = 0;
  for (let r = 1; r < table.rows.length; r++) {
    table.rows[r].forEach((value,c) => {
      const reasons = flags(value);
      if (!reasons.length) return;
      hits++; columns[c]++;
      for (const type of reasons) counts[type]++;
      if (samples.length < 150) samples.push({ row:r + 1, col:c + 1, value, reasons });
    });
  }
  return { hits, counts, columns, samples };
}
function classify(original, received) {
  if (original === '' || received === '') return 'emptyValue';
  if (original === received) return 'same';
  if (original.trim() === received.trim()) return 'spacing';
  if (flags(received).includes('sci')) return 'scientific';
  if (/^0\d+$/.test(original) && original.replace(/^0+(?=\d)/,'') === received) return 'zeroLost';
  if (/^\d{16,}$/.test(original) && /^\d+$/.test(received) &&
      original.length === received.length && original.slice(0,15) === received.slice(0,15) &&
      /^0+$/.test(received.slice(15))) return 'rounded';
  return 'changed';
}
export function compare(a, b, {keyA, keyB, valueA, valueB}) {
  const groups = new Map(), blank = [];
  function collect(t,k,v,side) {
    ensure([k,v].every(n => Number.isInteger(n) && n >= 0 && n < t.width), 'index');
    ensure(k !== v,'distinct');
    for (let i = 1; i < t.rows.length; i++) {
      const key = t.rows[i][k];
      const rec = { row:i + 1, value:t.rows[i][v] };
      if (!key.trim()) {
        const one = { key, a:[], b:[] };
        one[side].push(rec); blank.push(one);
      } else {
        if (!groups.has(key)) groups.set(key, { key, a:[], b:[] });
        groups.get(key)[side].push(rec);
      }
    }
  }
  collect(a,keyA,valueA,'a'); collect(b,keyB,valueB,'b');
  const totals = {};
  const records = [];
  for (const {key,a:src,b:dst} of [...groups.values(),...blank]) {
    let status = !key.trim() ? 'noKey'
      : src.length > 1 || dst.length > 1 ? 'duplicate'
      : !src.length ? 'added' : !dst.length ? 'missing' : classify(src[0].value,dst[0].value);
    // Identical stored digits may still be a date, a rounded number, or a
    // zero-padded display. Keep these in the review, even if the digits match.
    if (status === 'same') {
      const left = a.isNumeric?.(src[0].row-1,valueA);
      const right = b.isNumeric?.(dst[0].row-1,valueB);
      if (left || right) status = left && right ? 'numBoth' : left ? 'numSource' : 'numReturn';
    }
    totals[status] = (totals[status] || 0) + 1;
    records.push({key, status, src, dst});
  }
  return { records, totals, matched:totals.same||0, review:records.length - (totals.same||0) };
}
