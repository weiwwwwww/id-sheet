// Synthetic inputs only. Build an in-memory, compressed test archive.
import { deflateRawSync } from 'node:zlib';
import { crc32, mainNS, pkgNS, docNS, mime } from '../src/xlsx.mjs';

export function zipFixture(parts,method=8) {
  const body=[], dir=[];
  let offset = 0;
  for (const [name,text] of parts) {
    const n=Buffer.from(name), xml=Buffer.from(text), data=method ? deflateRawSync(xml) : xml;
    const h=Buffer.alloc(30), d=Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(method,8);
    h.writeUInt32LE(crc32(xml),14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(xml.length,22);
    h.writeUInt16LE(n.length,26);
    d.writeUInt32LE(0x02014b50);d.writeUInt16LE(20,4);d.writeUInt32LE(offset,42);
    h.copy(d,6,4);
    body.push(h,n,data);dir.push(d,n);
    offset+=h.length+n.length+data.length;
  }
  const directory=Buffer.concat(dir), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(parts.length,8);end.writeUInt16LE(parts.length,10);
  end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...body,directory,end]);
}

const head='<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>';
const key='<c t="inlineStr"><is><t>R1</t></is></c>';
const text='<c t="s"><v>2</v></c>';
const grid=(body,attrs='')=>'<worksheet xmlns="'+mainNS+'">'+attrs+'<sheetData>'+head+body+'</sheetData></worksheet>';
export const longID=['873542','072145','896234'].join('');
export function fixture({macro=false,method=8}={}) {
  const sheets=[
    ['Hidden',grid('<row>'+key+text+'</row>'),'veryHidden'],
    ['Source',grid('<row r="2">'+key+text+'</row><row><c t="s"><v>3</v></c><c t="inlineStr"><is><t>123</t></is></c></row>')],
    ['Return',grid('<row>'+key+'<c><v>'+longID+'</v></c></row><row><c t="s"><v>3</v></c><c t="n"><v>123</v></c></row>')],
    ['Formula',grid('<row r="3">'+key+'<c><f>10+5</f><v>15</v></c></row>')],
    ['Error',grid('<row>'+key+'<c t="e"><v>#N/A</v></c></row>')],
    ['Merged',grid('','<mergeCells><mergeCell ref="A1:B1"/></mergeCells>')],
    ['Filtered',grid('<row r="2" hidden="1">'+key+text+'</row>')],
    ['Hidden column',grid('','<cols><col min="2" max="2" hidden="true"/></cols>')],
    ['Far',grid('<row r="50002">'+key+text+'</row>')],
    ['Sparse',grid('<row r="4"><c r="B4" t="s"><v>4</v></c><c r="D4" t="b"><v>1</v></c></row><row r="90000"><c r="XFD90000" s="3"/></row>')],
    ['Missing',grid('<row><c t="s"><v>101</v></c></row>')],
    ['Duplicate',grid('<row>'+key+'<c r="A2"><v>3</v></c></row>')],
    ['Bad XML','<worksheet>'],
    ['Placeholder',grid('<row>'+key+text+'</row>'),'hidden'],
  ];
  const attrs = sheets.map(([name,,state],i)=>`<sheet name="${name}" sheetId="${i+1}" r:id="id${i}" state="${state || 'visible'}"/>`);
  const paths = sheets.map((_,i)=>'worksheets/page'+i+'.xml');
  const targets = paths.map((path,i)=>`<Relationship Id="id${i}" Type="${docNS}/worksheet" Target="${i%2 ? '/xl/' : ''}${path}"/>`);
  const content=macro ? 'application/vnd.ms-excel.sheet.macroEnabled.main+xml' : mime+'.sheet.main+xml';
  return zipFixture([
    ['[Content_Types].xml',`<Types xmlns="${pkgNS}/content-types"><Override PartName="/xl/workbook.xml" ContentType="${content}"/></Types>`],
    ['xl/workbook.xml',`<workbook xmlns="${mainNS}" xmlns:r="${docNS}"><sheets>${attrs.join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`<Relationships xmlns="${pkgNS}/relationships">${targets.join('')}
      <Relationship Id="str" Type="${docNS}/sharedStrings" Target="sharedStrings.xml"/>
      <Relationship Id="skip" Type="${docNS}/worksheet" TargetMode="External" Target="elsewhere.xml"/>
      </Relationships>`],
    ['xl/sharedStrings.xml',`<sst xmlns="${mainNS}">
      <si><t>Key</t></si><si><t>Code</t></si>
      <si><r><t>00</t></r><r><t>123</t></r><rPh sb="0" eb="1"><t>skip</t></rPh></si>
      <si><t>R2</t></si><si><t xml:space="preserve"> 猫_x005F_x0041_&amp;🚂 </t></si>
    </sst>`],
    ...sheets.map(([,xml],i)=>['xl/'+paths[i],xml]),
  ],method);
}
