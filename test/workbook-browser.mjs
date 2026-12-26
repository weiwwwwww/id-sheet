// Run with the same optional Playwright setup as browser.mjs.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseTable, compare } from '../src/ledger.mjs';
import { workbook, mime } from '../src/xlsx.mjs';
import { original, returnedSample } from '../src/sample.mjs';
import { fixture, longID } from './excel-fixture.mjs';
const pw = createRequire(import.meta.url)(process.env.PW_CORE || 'playwright-core');
const channel=process.argv[2]||'chrome', webkit=channel==='webkit';
const browser = await (webkit ? pw.webkit.launch() : pw.chromium.launch({channel}));
const url = new URL('../docs/index.html',import.meta.url).href;
const a=parseTable(original), b=parseTable(returnedSample);
const report=compare(a,b,{keyA:0,keyB:0,valueA:1,valueB:1});
const blob=async value=>Buffer.from(await value.arrayBuffer());
const one=await blob(workbook(b));
const three=await blob(workbook(a,{returned:b,report}));
const raw=fixture();
async function run(width,locale) {
  const ctx=await browser.newContext({viewport:{width,height:860},locale,offline:!webkit,acceptDownloads:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(), zh=locale.startsWith('zh'), errors=[];
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/i,r=>{errors.push('external request');return r.abort();});
  await p.goto(url);
  const left=p.locator('.source').first(), right=p.locator('.source').last();
  const load=(box,buffer,name='input.xlsx')=>box.locator('.file').setInputFiles({name,buffer,mimeType:mime+'.sheet'});
  const tab=(box,index)=>box.locator('.sheet').selectOption(String(index));
  const visible=s=>p.locator(s).waitFor({state:'visible'});
  const checkFit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
    [...document.querySelectorAll('button,select')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)));
  const assertProblem=async re=>{
    await visible('.problem:not([hidden])');
    assert.match(await left.locator('.problem').innerText(),re);
    assert(await p.isHidden('#save'));
    await checkFit();
  };
  await p.click('#compare');
  await load(left,three,'review.XLSX');
  await visible('.pair:not([hidden])');
  assert.deepEqual(await left.locator('.sheet option').allTextContents(),['Review','Source','Returned']);
  assert(await right.locator('.badge').isHidden());
  await tab(left,1);
  await left.locator('.pair').click();
  await visible('#save');
  assert.equal(await right.locator('.sheet').inputValue(),'2');
  assert.match(await p.innerText('#headline'),/^4 /);
  assert.equal(await p.locator('tbody tr').count(),4);
  assert(await left.locator('.delimiter').isHidden());
  assert(await right.locator('.encoding').isHidden());
  await checkFit();
  if (!webkit) {
    const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);
    const expected=await blob(workbook(a,{returned:b,report,zh}));
    assert.deepEqual(fs.readFileSync(await d.path()),expected);
  }
  await tab(right,1);await visible('#warning');
  assert.match(await p.innerText('#warning'),zh?/两张不同/:/two different/);
  assert(await p.isHidden('#save'));
  await right.locator('.remove').click();
  await visible('.pair:not([hidden])');
  await load(right,one,'reply.xlsx');await visible('#save');
  assert.match(await p.innerText('#headline'),/^4 /);
  await load(left,Buffer.from(original),'original.csv');await visible('#save');
  assert.match(await p.innerText('#headline'),/^4 /);
  assert(await left.locator('.sheet').isHidden());
  assert(await right.locator('.sheet').isVisible());
  await p.click('#reset');
  await load(left,raw);
  await visible('.pair:not([hidden])');
  const tabs=await left.locator('.sheet option').allTextContents();
  assert.equal(tabs.length,12);
  assert(!tabs.includes('Hidden') && !tabs.includes('Placeholder'));
  await left.locator('.pair').click();await visible('#save');
  assert.match(await p.innerText('#headline'),/^2 /);
  const preview=await p.locator('tbody').textContent();
  assert(preview.includes('00123') && preview.includes(longID));
  assert.match(preview,zh?/回传为数字/:/numeric in return/i);
  assert(await right.locator('.sheetNote').isVisible());
  await checkFit();
  await p.click('#lang');
  assert.match(await p.locator('tbody').textContent(),!zh?/回传为数字/:/numeric in return/i);
  await p.click('#lang');
  await p.click('#convert');
  for(const [index,re] of [
    [2,zh?/第 3 行.*公式/:/Row 3.*Formula/],
    [3,zh?/错误值/:/error cell/],
    ...[4,5,6].map(i=>[i,zh?/隐藏行列/:/hidden rows/]),
    [7,zh?/表格过大/:/too large/],
    ...[9,10,11].map(i=>[i,zh?/无法读取/:/Could not read/])
  ]) {
    await tab(left,index);await assertProblem(re);
  }
  await tab(left,8);await visible('#save');
  assert.equal(await p.locator('tbody tr').count(),3);
  const last=await p.locator('tbody tr').last().locator('td').allTextContents();
  assert.deepEqual(last,['4','',' 猫_x0041_&🚂 ','','TRUE']);
  await checkFit();
  await load(left,fixture({macro:true}));await assertProblem(/XLSM/);
  await load(left,raw,'old.xls');await assertProblem(/XLSM/);
  await load(left,raw.subarray(0,44));await assertProblem(zh?/无法读取/:/Could not read/);
  await load(left,fixture({method:0}));await visible('#save');
  await p.click('#reset');
  assert.equal(await p.locator('select.sheet option').count(),0);
  assert(await p.isHidden('#save'));
  await p.click('#sample');
  assert.equal(await p.locator('.highlight').count(),7);
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log(channel,locale,width,'passed XLSX read, compare, layout, recovery and privacy checks');
}
try {
  for (const [width,locale] of [[1260,'en-US'],[1120,'zh-CN'],[390,'zh-CN'],[320,'en-US']]) await run(width,locale);
} finally { await browser.close(); }
