// Minimal SpreadsheetML writer. All user data goes through inline strings.
// Store-only ZIP output keeps this file usable offline and inspectable.
const utf8 = new TextEncoder();
const xmlDecl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export const mainNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export const pkgNS = 'http://schemas.openxmlformats.org/package/2006';
export const docNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const table32 = Uint32Array.from({ length:256 }, (_,x) => {
  for (let i=0;i<8;i++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1;
  return x;
});
export function crc32(bytes) {
  let checksum = -1;
  for (const ch of bytes) checksum = table32[(checksum ^ ch) & 255] ^ (checksum >>> 8);
  return (checksum ^ -1) >>> 0;
}
function pack(files) {
  const chunks = [], catalogue = [];
  let pos = 0, length = 0;
  for (const [entry, raw] of files) {
    const name = utf8.encode(entry), body = utf8.encode(xmlDecl + raw);
    const local = new Uint8Array(30), header = new Uint8Array(46);
    const lv = new DataView(local.buffer), hv = new DataView(header.buffer);
    lv.setUint32(0,0x04034b50,true);
    lv.setUint16(4,20,true); lv.setUint16(6,0x800,true); lv.setUint16(12,0x5821,true);
    lv.setUint32(14,crc32(body),true);
    lv.setUint32(18,body.length,true); lv.setUint32(22,body.length,true); lv.setUint16(26,name.length,true);
    hv.setUint32(0,0x02014b50,true); hv.setUint16(4,20,true);
    header.set(local.subarray(4),6); hv.setUint32(42,pos,true);
    chunks.push(local,name,body); catalogue.push(header,name);
    pos += local.length + name.length + body.length;
    length += header.length + name.length;
  }
  const final = new Uint8Array(22), last = new DataView(final.buffer);
  last.setUint32(0,0x06054b50,true);
  last.setUint16(8,files.length,true); last.setUint16(10,files.length,true);
  last.setUint32(12,length,true); last.setUint32(16,pos,true);
  return new Blob([...chunks,...catalogue,final],{ type:mime+'.sheet' });
}
export function columnName(c) {
  let code = '';
  for (c++; c>0; c = Math.trunc((c-1)/26)) code = String.fromCharCode((c-1)%26+65) + code;
  return code;
}
export function escapeCell(value) {
  if (typeof value !== 'string' || value.length > 32767 || /[\ufffe\uffff\ud800-\udfff]/u.test(value)) {
    throw new RangeError('Invalid SpreadsheetML text');
  }
  // Escape literal Excel escape sequences before writing control characters.
  return value.replace(/_(?=x[0-9a-fA-F]{4}_)/g,'_x005F_')
    .replace(/[\x00-\x08\x0b-\x0d\x0e-\x1f]/g, c => '_x' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0') + '_')
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
const styles = `<styleSheet xmlns="${mainNS}">
<fonts count="2">
  <font><sz val="11"/><color rgb="FF14233C"/><name val="Calibri"/></font>
  <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
</fonts>
<fills count="5">
  <fill><patternFill patternType="none"/></fill>
  <fill><patternFill patternType="gray125"/></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FF243956"/><bgColor indexed="64"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFEEF4FC"/><bgColor indexed="64"/></patternFill></fill>
  <fill><patternFill patternType="solid"><fgColor rgb="FFFFE8BD"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">
  <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  ${[2,0,3,4].map((fill,i)=>'<xf numFmtId="49" fontId="'+(i?0:1)+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>').join('\n  ')}
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
function widthOf(s) {
  let w = 0, max = 0;
  for (const ch of s) {
    if (ch === '\n') { max = Math.max(max,w); w = 0; }
    else w += ch === '\t' ? 4 : ch.codePointAt(0) > 255 ? 2 : 1;
    if (w >= 90) return 90;
  }
  return Math.max(max,w);
}
function sheetXML(rows, highlight) {
  const n = rows[0].length;
  const widths = rows[0].map((h,c) => {
    let w = widthOf(h) + 6;
    for (const row of rows.slice(1,301)) w = Math.max(w,widthOf(row[c])+4);
    return Math.min(56,Math.max(15,w));
  });
  const bounds = 'A1:' + columnName(n-1) + rows.length;
  const cols = widths.map((w,c)=>'<col min="'+(c+1)+'" max="'+(c+1)+'" width="'+w+'" customWidth="1"/>').join('');
  const names = widths.map((_,c)=>columnName(c));
  const data = rows.map((row,r) => {
    if (row.length !== n) throw new RangeError('Unequal row lengths');
    let height = r ? 22 : 28;
    const cells = row.map((s,c) => {
      const style = !r ? 1 : c===0 && highlight ? 4 : r%2 ? 2 : 3;
      const lines = Math.max(Math.ceil(widthOf(s) / Math.max(1,widths[c]-3)), s.split('\n',6).length);
      if (lines>1) height = Math.max(height,Math.min(120,lines*17+7));
      return '<c r="'+names[c]+(r+1)+'" t="inlineStr" s="'+style+'"><is><t xml:space="preserve">'+escapeCell(s)+'</t></is></c>';
    });
    return '<row r="'+(r+1)+'" ht="'+height+'" customHeight="1">'+cells.join('')+'</row>';
  });
  return `<worksheet xmlns="${mainNS}">
<dimension ref="${bounds}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="22"/><cols>${cols}</cols>
<sheetData>${data.join('')}</sheetData>
${rows.length>1?'<autoFilter ref="'+bounds+'"/>':''}
</worksheet>`;
}

function rels(rows) {
  return '<Relationships xmlns="'+pkgNS+'/relationships">'+rows.map(([type,path],i)=>
    '<Relationship Id="rId'+(i+1)+'" Type="'+docNS+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>';
}
function saveWorkbook(parts) {
  let count = 0, units = 0;
  for (const { rows } of parts) for (const row of rows) {
    count += row.length;
    for (const v of row) units += v.length;
    if (count > 360000 || units > 26000000) throw new RangeError('outputLimit');
  }
  const locations = parts.map((_,i) => 'worksheets/sheet'+(i+1)+'.xml');
  const attributes = parts.map(({name},i) => '<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>');
  const tags = locations.map(f => '<Override PartName="/xl/'+f+'" ContentType="'+mime+'.worksheet+xml"/>');
  return pack([
    ['[Content_Types].xml',`<Types xmlns="${pkgNS}/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>
${tags.join('\n')}
</Types>`],
    ['_rels/.rels', rels([['officeDocument','xl/workbook.xml']])],
    ['xl/workbook.xml',`<workbook xmlns="${mainNS}" xmlns:r="${docNS}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${attributes.join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([...locations.map(s => ['worksheet',s]),['styles','styles.xml']])],
    ['xl/styles.xml',styles],
    ...parts.map((p,i)=>['xl/'+locations[i],sheetXML(p.rows,p.highlight)])
  ]);
}
export const outcomes = {
  same: ['Matches','相同'], noKey:['Blank key','空白记录号'], duplicate:['Duplicate key','重复记录号'],
  added:['Only in return','回传新增'], missing:['Missing on return','回传缺少'], emptyValue:['Blank ID','编号为空'],
  numSource:['Same value, numeric in source','值相同，原表为数字或日期'],
  numReturn:['Same value, numeric in return','值相同，回传为数字或日期'],
  numBoth:['Same value, numeric on both sides','值相同，两边为数字或日期'],
  spacing:['Whitespace changed','首尾空白变化'], scientific:['Scientific notation','科学计数法'],
  zeroLost:['Leading zero lost','前导零丢失'], rounded:['Possible precision loss','疑似精度丢失'], changed:['Changed','其他变化']
};
export function exceptions(report, zh = false) {
  const rows = [zh ? ['结果','记录号','原表行','原编号','回传行','回传编号'] :
    ['Finding','Key','Source row','Original ID','Return row','Returned ID']];
  for (const { status, key, src, dst } of report.records) {
    if (status === 'same') continue;
    const add = (a,b) => rows.push([outcomes[status][zh ? 1 : 0],key,String(a?.row ?? ''),a?.value ?? '',String(b?.row ?? ''),b?.value ?? '']);
    if (status === 'duplicate') {
      // A duplicated key doesn't justify pairing unrelated records by their position.
      for (const r of src) add(r,null);
      for (const r of dst) add(null,r);
    } else add(src[0],dst[0]);
  }
  return rows;
}
export function workbook(input, { returned, report, zh = false } = {}) {
  const original = { name: zh?'原表':'Source', rows:input.rows };
  if (!returned && !report) return saveWorkbook([original]);
  if (!returned || !report) throw new TypeError('Incomplete comparison');
  return saveWorkbook([
    { name:zh?'待核对':'Review', rows:exceptions(report,zh), highlight:true },
    original,
    { name:zh?'回传表':'Returned', rows:returned.rows }
  ]);
}
