import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
const { inflateRawSync, crc32 } = zlib;
import { parseTable as parse, compare, scan, flags, decodeFile, limits, SheetError, separators } from '../src/ledger.mjs';
import { columnName, workbook, exceptions, escapeCell } from '../src/xlsx.mjs';
import { original, returnedSample } from '../src/sample.mjs';

const map = { keyA:0,keyB:0,valueA:1,valueB:1 };
const fails = (fn,code) => assert.throws(fn,e => e instanceof SheetError && e.code===code);
const A = parse(original), B = parse(returnedSample), demo = compare(A,B,map);
const buf = async blob => Buffer.from(await blob.arrayBuffer());
async function unpack(blob) {
  // Inspect the central directory independently. Cross-check the local headers.
  const bytes = await buf(blob), u16 = pos=>bytes.readUInt16LE(pos), u32=pos=>bytes.readUInt32LE(pos);
  const tail = bytes.length-22;
  assert.equal(u32(tail),0x06054b50);
  const files = new Map();
  let offset = u32(tail+16);
  for(let i=0;i<u16(tail+10);i++) {
    assert.equal(u32(offset),0x02014b50);
    const pathLen=u16(offset+28), item = u32(offset+42), size = u32(offset+20);
    assert.equal(u32(item),0x04034b50);
    const name=bytes.subarray(offset+46,offset+46+pathLen).toString();
    assert(!files.has(name));
    assert.equal(name,bytes.subarray(item+30,item+30+u16(item+26)).toString());
    const start=item+30+u16(item+26)+u16(item+28);
    const raw=bytes.subarray(start,start+size);
    const data = u16(offset+10)===8 ? inflateRawSync(raw) : raw;
    assert.equal(u32(offset+24),data.length);
    assert.equal(u32(item+14),u32(offset+16));
    if(typeof crc32==='function') assert.equal(crc32(data),u32(offset+16));
    files.set(name,data.toString());
    offset+=46+pathLen+u16(offset+30)+u16(offset+32);
  }
  assert.equal(offset,tail);
  return Object.fromEntries(files);
}
test('parses escaped quotes, a trailing blank field, CR, LF and CRLF inside a quoted cell',()=>{
  const result=parse('\ufeffK,N,X\r\n"01","x,""y""","first\r\nline"\n02,"a\rb",\r03,"",end');
  assert.equal(result.dialect,'comma');
  assert.deepEqual(result.rows,[['K','N','X'],['01','x,"y"','first\r\nline'],['02','a\rb',''],['03','','end']]);
  assert.deepEqual(parse('Single\n"hello,world"\n').rows,[['Single'],['hello,world']]);
  assert.deepEqual(parse('id\n""').rows,[['id'],['']]);
});
test('auto-detects the configured dialects and refuses a tie',()=>{
  for(const [name,s] of Object.entries(separators)){
    const table = parse('k'+s+'id\nx'+s+'"a,b;c|d\te"');
    assert.equal(table.dialect,name);
    assert.equal(table.rows[1][1],'a,b;c|d\te');
  }
  fails(()=>parse('a;b,c\nx;1,2'),'delimiter');
  assert.equal(parse('a;b,c\nx;1,2','semi').rows[1][1],'1,2');
});
test('strict errors help users fix malformed input before writing',()=>{
  for(const [s,code] of [['','empty'],[' , \n','header'],['x\ny"z','quote'],['x\n"z','quote'],['x\n"x"z','quote'],['x,y\nz','shape'],['a\n\0','binary'],['x\n\ufffe','binary']]) {
    fails(()=>parse(s),code);
  }
  assert.throws(()=>parse('x,y\n"a\nb",c\nd'),e=>e.code==='shape' && e.row===3);
  fails(()=>parse('a','__proto__'),'delimiter');
  fails(()=>parse('id\n'+'a'.repeat(limits.length+1)),'cell');
  fails(()=>parse('id\n'+'a\n'.repeat(limits.records+1)),'grid');
  fails(()=>parse('id,'.repeat(limits.columns)+'id','comma'),'grid');
  fails(()=>parse('a,b,c\n'+'0,1,2\n'.repeat(50000),'comma'),'grid');
  fails(()=>parse('中'.repeat(limits.bytes/3+1)),'large');
});
test('BOM, strict UTF-8 and manually selected legacy encodings',()=>{
  const txt='键,编号\n一,0001';
  assert.equal(decodeFile(Buffer.from('\ufeff'+txt,'utf16le')).text,txt);
  assert.equal(decodeFile(Buffer.from('\ufeff'+txt,'utf16le').swap16()).text,txt);
  assert.equal(decodeFile(Buffer.from('\ufeff'+txt)).text,txt);
  const gb=Buffer.from('d6d0cec4','hex');
  fails(()=>decodeFile(gb),'encoding');
  assert.equal(decodeFile(gb,'gb18030').text,'中文');
  assert.equal(decodeFile(Buffer.from('82a0','hex'),'shift_jis').text,'あ');
  assert.equal(decodeFile(Buffer.from('a4a4','hex'),'big5').text,'中');
  assert.equal(decodeFile(Buffer.from('80','hex'),'windows-1252').text,'€');
  fails(()=>decodeFile(gb,'guess'),'encoding');
  fails(()=>decodeFile(new Uint8Array(limits.bytes+1)),'large');
});
test('seeded round-trip with multilingual content and all four separators',()=>{
  let seed=487;
  const next = n=> (seed=Math.imul(seed,1664525)+1013904223>>>0)%n;
  const tokens=['文','🎈','""','\t','\r',' ',';\n','|','0','a','&','\r\n',',','>','+','−','_'];
  const rows=[['A','B','C','D']];
  for (let r=0;r<850;r++) rows.push(Array.from({length:4},()=>Array.from({length:next(17)},()=>tokens[next(tokens.length)]).join('')));
  for(const sep of Object.values(separators)){
    const txt=rows.map(row=>row.map(s=>'"'+s.replaceAll('"','""')+'"').join(sep)).join('\r\n');
    assert.deepEqual(parse(txt).rows,rows);
  }
});
test('multiple reasons count a cell only once, samples are bounded',()=>{
  assert.deepEqual(flags(' +0000 '),['zero','prefix','space']);
  assert.deepEqual(flags('001E-8'),['sci']);
  assert.deepEqual(flags('12/03/2025 10:05'),['date']);
  assert.equal(scan(A).hits,7);
  assert.deepEqual(scan(A).counts,{zero:3,long:1,sci:1,date:1,prefix:1,space:0});
  assert.deepEqual(scan(A).columns,[0,7,0]);
  const huge=scan(parse('id\n'+'00\n'.repeat(5000)));
  assert.equal(huge.hits,5000);assert.equal(huge.samples.length,150);
});
test('sample catches exactly four groups after the rows move',()=>{
  assert.equal(demo.review,4);
  assert.deepEqual(demo.totals,{zeroLost:1,rounded:1,same:5,missing:1,added:1});
  const pending=exceptions(demo);
  assert.equal(pending.length,5);
  assert.deepEqual(pending[1],['Leading zero lost','R-01','2','000421','5','421']);
  assert.deepEqual(A.rows[1],['R-01','000421','Blue spool']);
});
test('ambiguous keys are never zipped by row order, blank keys stay separate',()=>{
  const a=parse('k,v\nA,1\nA,2\n,3\n ,4\nB,5\nC,6'),b=parse('k,v\nA,2\nA,1\n,3\nB,5\nB,6\nC,6');
  const r=compare(a,b,map);
  assert.deepEqual(r.totals,{duplicate:2,noKey:3,same:1});
  assert.equal(r.review,5);
  const lines=exceptions(r,true).slice(1);
  assert.equal(lines.length,10);
  assert(lines.every(row=>Boolean(row[2]) !== Boolean(row[4])));
});
test('value and key comparison stay literal even with special keys',()=>{
  const a=parse('k,v\n__proto__,1\n2, X \nA,B\n004,72\n5,000\n6,87654\n7, \n8,\n9,z');
  const b=parse('v,k\n1,__proto__\nX,2\nB,a\n72,4\n0,5\n8.76e4,6\n,7\n,8\ny,9');
  assert.deepEqual(compare(a,b,{...map,keyB:1,valueB:0}).totals,
    {same:1,spacing:1,missing:2,added:2,zeroLost:1,scientific:1,emptyValue:2,changed:1});
  fails(()=>compare(A,B,{...map,keyA:-1}),'index');
  fails(()=>compare(A,B,{...map,keyB:1}),'distinct');
});
test('XLSX escapes text, Excel sequences, line breaks and symbols',()=>{
  assert.equal(escapeCell(' x <a> & 🎈\r\n_x000D_\x0b '),' x &lt;a&gt; &amp; 🎈_x000D_\n_x005F_x000D__x000B_ ');
  assert.throws(()=>escapeCell('\ud800'));
  assert.throws(()=>escapeCell('x'.repeat(32768)));
  assert.deepEqual([0,25,26,51,52,701,702].map(columnName),['A','Z','AA','AZ','BA','ZZ','AAA']);
});
test('sheet structures contain only inline strings, no formulas or links',async()=>{
  const a=parse('k,v\n1,=1+1\n2," <test> & "\n3,00042');
  const files=await unpack(workbook(a));
  assert.equal(Object.keys(files).length,6);
  const xml=files['xl/worksheets/sheet1.xml'];
  assert.equal(xml.match(/t="inlineStr"/g).length,8);
  assert.match(xml,/xml:space="preserve">=1\+1</);
  assert.match(xml,/ &lt;test&gt; &amp; /);
  assert.match(xml,/>00042</);
  assert.match(xml,/autoFilter ref="A1:B4"/);
  assert.match(xml,/state="frozen"/);
  assert.match(files['xl/styles.xml'],/numFmtId="49"/);
  assert(!Object.values(files).some(x=>/<f\b|TargetMode="External"|<hyperlink/.test(x)));
});
test('review goes first, both originals stay intact and rebuilds are reproducible',async()=>{
  const make=()=>workbook(A,{returned:B,report:demo,zh:true});
  assert.deepEqual(await buf(make()),await buf(make()));
  const files=await unpack(make());
  assert.equal(Object.keys(files).length,8);
  assert.match(files['xl/workbook.xml'],/待核对.+原表.+回传表/);
  assert.match(files['xl/worksheets/sheet1.xml'],/疑似精度丢失/);
  assert(files['xl/worksheets/sheet2.xml'].includes(A.rows[2][1]));
  assert(files['xl/worksheets/sheet3.xml'].includes(B.rows[1][1]));
  assert.throws(()=>workbook(A,{returned:B}),/Incomplete/);
  assert.throws(()=>workbook({rows:Array(361).fill(Array(1000).fill(''))}),/outputLimit/);
});
