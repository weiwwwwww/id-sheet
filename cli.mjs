#!/usr/bin/env node
import fs from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { decodeFile, limits, parseTable, scan, compare } from './src/ledger.mjs';
import { original, returnedSample } from './src/sample.mjs';
import { workbook } from './src/xlsx.mjs';

const usage = `ID Sheet — Node.js 20+
  node cli.mjs records.csv -o records.xlsx
  node cli.mjs --sample -o sample.xlsx
  node cli.mjs data.csv --compare returned.csv --key 1 --id 2 -o check.xlsx
  node cli.mjs --sample --demo-return --key 1 --id 2

  --key and --id are one-based column numbers in the source.
  Use --return-key and --return-id when the return order is different.
  --encoding auto | utf-8 | utf-16le | utf-16be | gb18030 | big5 | shift_jis | windows-1252
  --sep      auto | comma | tab | semi | pipe
  --return-encoding and --return-sep default to auto.
  --zh       Chinese review headers and messages inside the workbook.
  -o, --output new .xlsx path. Omit for just the JSON summary.
  --fail-on-change  exit 2 if review is needed. Errors always use exit 1.
`;
async function readFile(file, enc, sep) {
  const stat = await fs.stat(file);
  if (!stat.isFile() || stat.size > limits.bytes) throw Error('Expected a file at most 12 MiB');
  return parseTable(decodeFile(await fs.readFile(file),enc).text,sep);
}
function index(v) {
  if (!/^[1-9]\d*$/.test(v)) throw Error('Specify 1-based --key and --id for comparison');
  return Number(v) - 1;
}
async function run() {
  const strings = ['encoding','return-encoding','sep','return-sep','key','id','return-key','return-id','compare'];
  const bools = ['sample','demo-return','zh','fail-on-change'];
  const { values:v,positionals } = parseArgs({allowPositionals:true,options:{
    ...Object.fromEntries(strings.map(k => [k,{type:'string'}])),
    ...Object.fromEntries(bools.map(k => [k,{type:'boolean'}])),
    output:{type:'string',short:'o'}, help:{type:'boolean',short:'h'}
  }});
  if (v.help) return console.log(usage);
  if (positionals.length !== (v.sample ? 0 : 1) || (v['demo-return'] && (!v.sample || v.compare))) throw Error(usage);
  if (!v.compare && !v['demo-return'] && ['key','id','return-key','return-id','return-encoding','return-sep','fail-on-change'].some(k=>k in v)) throw Error('Provide --compare for comparison options.');
  const a = v.sample ? parseTable(original) : await readFile(positionals[0],v.encoding,v.sep);
  const analysis = scan(a);
  const out = { rows:a.count, columns:a.width, delimiter:a.dialect, flaggedCells:analysis.hits, flags:analysis.counts };
  let b, report;
  if (v.compare || v['demo-return']) {
    b = v['demo-return'] ? parseTable(returnedSample) : await readFile(v.compare,v['return-encoding'],v['return-sep']);
    report = compare(a,b,{keyA:index(v.key),valueA:index(v.id),keyB:index(v['return-key']??v.key),valueB:index(v['return-id']??v.id)});
    out.reviewGroups = report.review; out.outcomes = report.totals;
  }
  if (v.output) {
    if (!/\.xlsx$/i.test(v.output)) throw Error('Provide a new .xlsx path');
    const bytes = await workbook(a,{returned:b,report,zh:v.zh}).arrayBuffer();
    await fs.writeFile(v.output,new Uint8Array(bytes),{flag:'wx'});
  }
  console.log(JSON.stringify(out,null,2));
  if (v['fail-on-change'] && report?.review) process.exitCode = 2;
}
run().catch(e => { console.error(e.message); process.exitCode=1; });
