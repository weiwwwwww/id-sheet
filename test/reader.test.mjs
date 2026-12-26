import test from 'node:test';
import assert from 'node:assert/strict';
import { compare,parseTable } from '../src/ledger.mjs';
import { workbook,exceptions } from '../src/xlsx.mjs';
import { excelArchive } from '../src/read-xlsx.mjs';
import { fixture,zipFixture } from './excel-fixture.mjs';

test('stored and deflated XML parts with UTF-8 and a nonzero view offset', async () => {
  for (const method of [0,8]) {
    const bytes = fixture({method});
    const slice = Buffer.concat([Buffer.alloc(17),bytes,Buffer.alloc(4)]).subarray(17,-4);
    const read = excelArchive(slice);
    assert.match(await read('xl/workbook.xml'),/name="Source"/);
    assert.match(await read('xl/sharedStrings.xml'),/猫_x005F_x0041_&amp;🚂/);
    assert.match(await read('xl/worksheets/page0.xml'),/<sheetData>/);
    await assert.rejects(read('absent'),{code:'badBook'});
  }
});
test('writer output is readable and uses text even for formula-like strings',async()=>{
  const book=workbook(parseTable('row,id\nR1,00004\nR2,=1+1\nR3,_x005F_'));
  const xml=await excelArchive(new Uint8Array(await book.arrayBuffer()))('xl/worksheets/sheet1.xml');
  assert.match(xml,/>00004</);
  assert.match(xml,/>=1\+1</);
  assert.match(xml,/>_x005F_x005F_</);
  assert.doesNotMatch(xml,/<f[ >]/);
});
test('bad file structure and truncated data fail closed',()=>{
  const bytes=fixture();
  for(const cut of [0,18,50,bytes.length-4,bytes.length-1]) {
    assert.throws(()=>excelArchive(bytes.subarray(0,cut)),{code:'badBook'});
  }
  assert.throws(()=>excelArchive(zipFixture([['doc','1'],['doc','2']])),{code:'badBook'});
  assert.throws(()=>excelArchive(zipFixture([['doc','1']],12)),{code:'badBook'});
});
test('bad stored bytes, bad checksum and oversized expansion are rejected',async()=>{
  const original=zipFixture([['part','figure']],0);
  const damaged=Buffer.from(original);
  damaged[34]^=1;
  await assert.rejects(excelArchive(damaged)('part'),{code:'badBook'});
  const offset=original.readUInt32LE(original.length-6);
  const wrongCRC=Buffer.from(original);
  wrongCRC[offset+16]^=1;
  await assert.rejects(excelArchive(wrongCRC)('part'),{code:'badBook'});
  const large=Buffer.from(original);
  large.writeUInt32LE(21*1024*1024,offset+24);
  assert.throws(()=>excelArchive(large),{code:'bookSize'});
});
test('equal stored ID values keep numeric source, return and both cases distinct',()=>{
  const a=parseTable('key,id\nA,001\nB,123\nC,321\nD,3\nE,004\nF,6');
  const b=parseTable('key,id\nF,6\nE,4\nD,3\nC,321\nB,123\nA,001');
  a.isNumeric=(r,c)=>c===1&&[2,4].includes(r);
  b.isNumeric=(r,c)=>c===1&&[2,3,4].includes(r);
  const report=compare(a,b,{keyA:0,valueA:1,keyB:0,valueB:1});
  assert.deepEqual(report.records.map(r=>r.status),['same','numSource','numReturn','numBoth','zeroLost','same']);
  assert.equal(report.review,4);
  assert.deepEqual(exceptions(report).slice(1).map(r=>r[1]),['B','C','D','E']);
  assert.match(exceptions(report,true)[3][0],/两边/);
});
