import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const run=(cwd,...args)=>spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8'});
function folder(t) {
  const cwd=mkdtempSync(join(tmpdir(),'id-sheet-test-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  return cwd;
}
test('dry run returns only aggregate counts',t=>{
  const dir=folder(t), r=run(dir,'--sample','--demo-return','--id','2','--key','1');
  assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(r.stdout).reviewGroups,4);
  assert(!r.stdout.includes('000421'));
  assert.equal(run(dir,'--sample','--demo-return','--key','1','--id','2','--fail-on-change').status,2);
});
test('write once and prevent overwriting another file',t=>{
  const cwd=folder(t), path=join(cwd,'saved file.xlsx');
  const res=run(cwd,'--sample','-o',path);
  assert.equal(res.status,0,res.stderr);
  const data=readFileSync(path);
  assert.equal(data.readUInt32LE(0),0x04034b50);
  assert(data.includes('000421'));
  assert.equal(run(cwd,'--sample','--zh','-o',path).status,1);
  assert.deepEqual(readFileSync(path),data);
  assert.equal(run(cwd,'--sample','-o','x.xls').status,1);
  assert(!existsSync(join(cwd,'x.xls')));
});
test('map source and return columns independently across encodings',t=>{
  const cwd=folder(t);
  writeFileSync(join(cwd,'a.csv'),'k;ID\n中文;0001\nb;0050');
  writeFileSync(join(cwd,'b.txt'),Buffer.concat([Buffer.from('ID|k\n0050|b\n0001|'),Buffer.from('d6d0cec4','hex')]));
  const args=['a.csv','--compare','b.txt','--return-encoding','gb18030','--key','1','--id','2','--return-key','2','--return-id','1','--fail-on-change','--zh','-o','ok.xlsx'];
  const r=run(cwd,...args);
  assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).outcomes,{same:2});
  assert(readFileSync(join(cwd,'ok.xlsx')).includes('待核对'));
});
test('bad options, encodings and malformed tables fail without exporting',t=>{
  const cwd=folder(t);
  writeFileSync(join(cwd,'a.csv'),'k,ID\nunpaired');
  for (const args of [['a.csv'],['--demo-return'],['--sample','--key','1'],['--sample','--demo-return'],['--sample','--demo-return','--key','1','--id','1'],['a.csv','--encoding','broken']]) {
    const r=run(cwd,...args,'-o','out.xlsx');
    assert.equal(r.status,1);assert(!existsSync(join(cwd,'out.xlsx')));
  }
});
