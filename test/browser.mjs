// Optional. Run after building, with Playwright and a local browser available.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { parseTable, compare } from '../src/ledger.mjs';
import { workbook } from '../src/xlsx.mjs';
import { original, returnedSample } from '../src/sample.mjs';

const pw=createRequire(import.meta.url)(process.env.PW_CORE || 'playwright-core');
const channel=process.argv[2]||'chrome', webkit=channel==='webkit';
const browser = await (webkit ? pw.webkit.launch() : pw.chromium.launch({channel}));
const pageURL=new URL('../docs/index.html',import.meta.url).href;
const a=parseTable(original), b=parseTable(returnedSample);
const report=compare(a,b,{keyA:0,keyB:0,valueA:1,valueB:1});
async function run(width,locale) {
  const ctx=await browser.newContext({viewport:{width,height:880},hasTouch:true,locale,offline:!webkit,acceptDownloads:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(), zh=locale.startsWith('zh'), errors=[];
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/i, r=>{errors.push('external request');return r.abort();});
  const layout=async name=>{
    const fit=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
      [...document.querySelectorAll('button,select')].every(e=>e.getBoundingClientRect().right<=innerWidth+1));
    assert(fit,name+' viewport '+width+' '+locale);
  };
  const grab=async blob=>{
    if(webkit) return;
    const [d]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);
    assert.match(d.suggestedFilename(),/\.xlsx$/);
    assert.deepEqual(fs.readFileSync(await d.path()),Buffer.from(await blob.arrayBuffer()));
  };
  const snap=async lang=>{
    if (width<1000 || !process.argv.includes('--screenshots')) return;
    fs.mkdirSync('assets',{recursive:true});
    await p.screenshot({path:'assets/preview-'+lang+'.png',fullPage:true,animations:'disabled'});
  };
  await p.goto(pageURL);
  await p.waitForSelector('#save');
  assert.equal(await p.getAttribute('html','lang'),zh?'zh-CN':'en');
  assert.equal(await p.locator('.highlight').count(),7);
  await layout('sample');
  if(!zh) await snap('en');
  await grab(workbook(a,{zh}));
  await p.click('#showMarked');
  assert.equal(await p.locator('tbody tr').count(),7);
  await p.click('#compare');
  assert.match(await p.innerText('#headline'),/^4/);
  assert.equal(await p.locator('tbody tr').count(),4);
  assert(await p.isVisible('tbody tr:first-child td:nth-child(7)'));
  assert.deepEqual(await p.locator('table.pairs mark').allTextContents(),['000','957','000']);
  assert.equal(await p.locator('tbody tr').nth(1).locator('td').nth(4).textContent(),a.rows[2][1]);
  assert.equal(await p.locator('tbody tr').nth(1).locator('td').nth(6).textContent(),b.rows[1][1]);
  assert.equal(await p.locator('tbody tr').nth(2).locator('mark').count(),0);
  await layout('review');
  if(zh) await snap('zh');
  await grab(workbook(a,{zh,returned:b,report}));
  await p.click('#showMarked');
  assert.equal(await p.locator('tbody tr').count(),8);
  await p.click('#next');assert.equal(await p.locator('tbody tr').count(),1);
  await p.click('#prev');assert.equal(await p.locator('tbody tr').count(),8);
  const left=p.locator('.source').first(),right=p.locator('.source').last();
  const paste=async(box,value)=>{
    await box.locator('.pasteButton').click();
    assert(await p.isHidden('#save'));
    await box.locator('textarea').fill(value);
    await box.locator('.confirm').click();
  };
  const source='key\tID\tnote\nK\t0041\t<b>literal</b>\nT\t0092\t"two\nlines"';
  await paste(left,source);
  assert(await p.isHidden('#save'));
  assert(await right.locator('.badge').isHidden());
  await paste(right,'ID;key\n0092;T\n41;K');
  assert.equal(await right.locator('.key').inputValue(),'1');
  assert.equal(await right.locator('.value').inputValue(),'0');
  assert.match(await p.innerText('#headline'),/^1/);
  await right.locator('.value').selectOption('1');
  assert(await p.isVisible('#warning') && await p.isHidden('#save'));
  await right.locator('.value').selectOption('0');
  await p.click('#lang');assert.match(await p.innerText('#headline'),/^1/);
  assert.equal(await right.locator('.value').inputValue(),'0');
  await layout('custom inputs');
  await p.click('#convert');
  assert.equal(await p.locator('#preview b').count(),0);
  assert((await p.innerText('#preview')).includes('<b>literal</b>'));
  await grab(workbook(parseTable(source),{zh:!zh}));
  await paste(left,'a,b\nz');
  assert(await left.locator('.problem').isVisible());
  assert(await p.isHidden('#save'));
  const csv=Buffer.concat([Buffer.from('key,ID\n'),Buffer.from('d6d0cec4','hex'),Buffer.from(',0032')]);
  await left.locator('.file').setInputFiles({name:'legacy.csv',mimeType:'text/csv',buffer:csv});
  await left.locator('.encoding').waitFor();
  assert(await left.locator('.problem').isVisible());
  await left.locator('.encoding').selectOption('gb18030');
  assert((await p.innerText('#preview')).includes('中文'));
  await layout('file');
  await p.click('#compare');
  await paste(right,'key,ID\n中文,0032');
  assert.match(await p.innerText('#headline'),/^0/);
  assert(await p.isVisible('#save'));
  await p.click('#reset');
  assert(await p.isHidden('#save'));
  assert(!(await p.locator('body').innerText()).includes('0032'));
  assert.equal(await p.locator('.source textarea').evaluateAll(xs=>xs.map(x=>x.value).join('')),'');
  if(!webkit) {
    await p.locator('.source').first().evaluate(el=>{
      const dataTransfer=new DataTransfer();
      dataTransfer.items.add(new File(['id,key\n007,T'],'input.csv',{type:'text/csv'}));
      el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer}));
    });
    await left.locator('.key').waitFor();
    assert.equal(await left.locator('.filename').innerText(),'input.csv');
    assert(await p.isHidden('#save'));
  }
  await p.click('#sample');
  assert.match(await p.innerText('#headline'),/^4/);
  await p.goto(pageURL+'?sample#'+(zh?'en':'zh')+'/compare');
  assert.equal(await p.locator('#compare').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('html').getAttribute('lang'),zh?'en':'zh-CN');
  await paste(left,'key,ID\nA,B-大\nB,ABC001\nB,ABC002\nC,<b>literal</b>\nD,001');
  await paste(right,'key,ID\nC,<b>original</b>\nA,B-小\nB,ABC003\nD,001 ');
  const highlights=await p.locator('.pairs mark').allTextContents();
  assert(highlights.includes('大') && highlights.includes('小'));
  assert(!highlights.some(v=>/ABC|^00[123]$/.test(v)));
  assert.equal(await p.locator('.pairs b').count(),0);
  const before=await p.locator('#preview').textContent();
  await p.evaluate(()=>location.hash='#en');
  await p.waitForTimeout(40);
  assert.equal(await p.locator('#preview').textContent(),before);
  assert.equal(await p.locator('#compare').getAttribute('aria-pressed'),'true');
  await layout('span');
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log(channel,locale,width,'passed');
}
try{
  for(const [width,locale] of [[1260,'en-US'],[1120,'zh-CN'],[390,'zh-CN'],[320,'en-US']]) await run(width,locale);
}finally{await browser.close();}
