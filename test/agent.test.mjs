// 用浏览器同款分析结果和独立 UTF-8 表格交叉核对可携带的本机技能。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../collision/rules.mjs';
import { parseTable } from '../src/ledger.mjs';
import { inspect, selectedColumn, maxBytes } from '../skills/id-sheet-check/scripts/column.mjs';

// 真实命令行入口与固定示例参数均在当前仓库中解析。
const script = fileURLToPath(new URL('../skills/id-sheet-check/scripts/check.mjs',import.meta.url));
const opts = {format:'csv', column:2, header:true, offset:0, limit:20};
const plain = {format:'lines',column:1,header:false,offset:0,limit:20};

// 捕获成功输出和失败输出。错误信息不得含原值或用户路径。
function run(...args) {
  // 使用参数列表传递带空格的路径，不经过 shell 拼接。
  const child=spawnSync(process.execPath,[script,...args],{encoding:'utf8',windowsHide:true,timeout:15000});
  assert.ifError(child.error);
  assert([0,1,2].includes(child.status));
  assert.equal(child.status===1?child.stdout:child.stderr,'');
  const text=child.stderr+child.stdout;
  return {code:child.status, text, data:JSON.parse(text)};
}

// 每个临时输入文件都由测试在独立的新目录创建，按原名清除。
function inputFile(t,contents) {
  // 文件名有中文与空格，利于发现命令行参数被错误分隔。
  const dir=mkdtempSync(join(tmpdir(),'id-sheet-check-'));
  const file=join(dir,'fiction 静态样本 甲.txt');
  writeFileSync(file,contents,{flag:'wx'});
  // 确认文件夹内没有额外生成的输出，随后移除本测试自己的文件。
  t.after(()=>{
    // 保留任何不属于本测试的文件，暴露意外的写入。
    assert.deepEqual(readdirSync(dir),['fiction 静态样本 甲.txt']);
    assert.deepEqual(readFileSync(file),Buffer.from(contents));
    unlinkSync(file);
    rmdirSync(dir);
  });
  return file;
}

// 安装到别处后仍要使用和仓库网页完全一致的数值模型。
test('portable rules are identical to the web checker',()=>{
  // 规范化工作区换行便于跨平台运行。
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.equal(read('../collision/rules.mjs'),read('../skills/id-sheet-check/scripts/rules.mjs'));
});

// 明确区分新碰撞、已有重复和需要人工检查的记录。
test('seven-record example returns two collisions without returning input strings',()=>{
  // 逐个核实演示中最容易误解的计数。
  const {code,text,data}=run('--demo');
  assert.equal(code,0);
  assert.equal(data.demo,true);
  assert.deepEqual([data.stats.lines,data.stats.groups,data.stats.collisions,data.stats.duplicates,data.stats.skipped],[7,2,4,2,1]);
  assert.deepEqual(data.rows.map(r=>r.group),[1,1,2,2,null,null,null]);
  assert.deepEqual(data.rows[1].reasons,[]);
  assert.deepEqual(data.rows.at(-1).reasons,['manual']);
  assert.doesNotMatch(text,/000421|421|908117|775021|WH-07A/);
});

// 风险只涉及数值行。其他文本不进入输出，也不被用于寻找重复值。
test('input stays untouched and adjacent text, formulas and file names stay private',t=>{
  // 同一单元格的引号、逗号与换行不能错移记录号。
  const contents='\uFEFF"customer, note",secret-id\r\n"private\r\nhint","0000873452"\r\n"foo""bar",873452\r\nz,"=EXAMPLE()"\r\nu,"ab\r\ncd"\r\nv,';
  const file=inputFile(t,contents);
  const {code,data,text}=run('--file',file,'--format','csv','--column','2','--header','yes','--fail-on-risk');
  assert.equal(code,2);
  assert.deepEqual(data.rows.map(x=>x.record),[2,3,4,5]);
  assert.deepEqual(data.rows.map(x=>x.group),[1,1,null,null]);
  assert.equal(data.stats.blanks,1);
  assert.equal(data.stats.skipped,2);
  assert.doesNotMatch(text,/secret-id|private|EXAMPLE|fiction|873452|customer|hint|foo|样本/);
});

// 从首条数据开始的无表头 TSV 也要保留首尾空记录。
test('TSV, repeated rows, blanks and mixed collision groups',()=>{
  // 以双引号裹着含制表符的旁列，引号内的制表符不能产生第三列。
  const table='\t"side\tcell"\n003\ta\n3\tb\n3\tc\n\tt\n';
  const data=inspect(table,{...opts,format:'tsv',column:1,header:false});
  assert.deepEqual(data.rows.map(r=>r.record),[2,3,4]);
  assert.equal(data.stats.blanks,2);
  assert.equal(data.stats.duplicates,2);
  assert.equal(data.stats.collisions,3);
  assert.equal(data.stats.lines,5);
  assert.deepEqual(data.rows[1].reasons,['already_repeated']);
});

// 先对整列统计再翻页，同一碰撞组不能因分页被拆成多个不同的组号。
test('pages retain global counts, offsets and stable group IDs',()=>{
  // 全部 401 行是同一组，恰好跨过四个整页。
  const source=Array.from({length:401},(_,i)=>i===400?'07':'7').join('\n');
  const records=[];
  let offset=0;
  // 从零偏移开始连续读取，最后一页应明确返回空游标。
  do {
    // 只取可见的一百行，继续时使用明确的游标。
    const v=inspect(source,{...plain,offset,limit:100});
    assert.equal(v.stats.groups,1);
    assert.equal(v.stats.collisions,401);
    assert(v.rows.every(r=>r.group===1));
    records.push(...v.rows.map(r=>r.record));
    offset=v.nextOffset;
  } while(offset!==null);
  assert.deepEqual(records,Array.from({length:401},(_,i)=>i+1));
});

// 对照生产网页的表格解析器，覆盖被引号包围的换行、引号本身、首尾空格和空白单元格。
test('1200 delimited records match the independent sheet reader',()=>{
  // 两种分隔符与两种记录结束符交叉组合。
  for(const [format,delim] of [['csv',','],['tsv','\t']]){
    // 双引号按标准成对转义。
    const wrap=value=>'"'+value.replaceAll('"','""')+'"';
    // 在每种分隔符下都检查常用的两种换行形式。
    for(const eol of ['\n','\r\n']){
      // 只在第二列放数字或待人工处理的输入，第一、三列有特殊标点。
      const inputs=['000421','421','427','0','000','01234567890123456789','','-7','1E3','"abc"','7\n9',' 123','9'.repeat(64),'3'.repeat(65)];
      const rows=Array.from({length:300},(_,i)=>['A,\t"Q"'+eol+i,inputs[(i*11)%inputs.length],'Z'+i]);
      const raw=[['a','b','c'],...rows].map(row=>row.map(wrap).join(delim)).join(eol);
      const expected=parseTable(raw,format==='csv'?'comma':'tab').rows.slice(1).map(r=>r[1]);
      const model=expected.map(value=>/[\n\r\t]/.test(value)?'?':value);
      const control=analyze(model.join('\n')+'\n');
      const got=inspect(raw,{...opts,format});
      assert.deepEqual(got.stats,control.stats);
      assert.deepEqual(got.rows.map(row=>row.record),control.review.slice(0,20).map(row=>row.row+1));
    }
  }
});

// 原始内容不含风险时不应给自动化返回异常。空白和未建模则属于需确认的完整结果。
test('plain text, blanks and optional failure status',t=>{
  // 标准文本和全空行样本使用独立临时目录。
  const clean=inputFile(t,'1\n27\n500\n');
  const blank=inputFile(t,'\n');
  const a=run('--file',clean,'--format','lines','--fail-on-risk');
  const b=run('--file',blank,'--format','lines','--fail-on-risk');
  assert.equal(a.code,0);
  assert.equal(a.data.needsReview,false);
  assert.equal(b.code,2);
  assert.equal(b.data.stats.blanks,1);
  assert.equal(b.data.rows.length,0);
});

// 避免通过错误诊断泄露文件路径、内部编号或被误传的输入。
test('invalid requests give fixed errors without partial results',t=>{
  // 生成一个非法 UTF-8 文件和一个超出文件限制的样本。
  const invalid=inputFile(t,Buffer.from([0xff,0xc1]));
  const large=inputFile(t,Buffer.alloc(maxBytes+1,32));
  const cases=[
    [['--demo','--file','very-private'],'options'],[['--demo','--limit','101'],'options'],
    [['--demo','--offset','8'],'offset'],[['--demo','--demo'],'options'],
    [['--file','very-private','--format','csv','--header','yes'],'options'],
    [['--file','very-private','--format','csv','--column','2'],'options'],
    [['--file','https://example.invalid/very-private','--format','lines'],'file'],
    [['--file','very-private-missing.txt','--format','lines'],'file'],
    [['--file',invalid,'--format','lines'],'utf8'],[['--file',large,'--format','lines'],'large']
  ];
  // 所有失败信息均为固定结构。
  for(const [args,reason] of cases){
    // 不允许包含任何文件或原值信息。
    const result=run(...args);
    assert.equal(result.code,1);
    assert.deepEqual(result.data,{schema:1,error:reason});
  }
});

// 拒绝静默猜分隔符、截断不规则文件或吞掉未闭合字段。
test('malformed and partial input is rejected as a whole',()=>{
  // 表格错误可能打乱行号，不能部分返回。
  for(const row of ['a,b\nc','a,b\n"s,p','a,b\n"c"x,d','a,b\nx"z,y','a,b,c\na,b','a,b\n','a,b\nb,\0']){
    // 长度不一致或非法引号都必须报错。
    assert.throws(()=>inspect(row,opts),RangeError);
  }
  assert.throws(()=>inspect('1,2\n3,4',plain),/columns/);
  assert.throws(()=>inspect('a\tb\n',plain),/columns/);
  assert.throws(()=>selectedColumn('x,y\n1,2',',',3,true),/shape/);
});

// 风险计数在五万行边界保持完整，多一行则必须显式拒绝。
test('50000 record limit is exact and unknown formats stay manual',()=>{
  // 在文件头尾放一对冲突编号，只有完整读取才可能命中。
  const source='id\n000731\n'+'990\n'.repeat(49998)+'731\n';
  const optsOne={...opts,column:1};
  const v=inspect(source,optsOne);
  assert.equal(v.stats.lines,50000);
  assert.equal(v.stats.groups,1);
  assert.equal(v.stats.collisions,2);
  assert.equal(v.nextOffset,20);
  assert.throws(()=>inspect(source+'1\n',optsOne),/grid/);
  assert.equal(inspect('a,b\n1,'+'0'.repeat(65),opts).stats.skipped,1);
  assert.throws(()=>inspect('a,b\n1,'+'1'.repeat(2000001),opts),/characters/);
});

// 用户输错选项时应在访问文件前失败，不把错误的列或位置当作默认值。
test('ambiguous or repeated file options fail before opening a path',()=>{
  // 路径不存在，若误把非法参数当成有效参数，会返回 file 而不是 options。
  const path=['--file','fiction-missing'];
  const table=[...path,'--format','csv','--column','2','--header','yes'];
  const invalid=[
    [...table,'--column','1'],[...table,'--header','no'],[...table,'--file','second'],
    [...path,'--format','lines','--column','1'],[...path,'--format','lines','--header','no'],
    [...path,'--format','tsv','--column','513','--header','no'],
    [...path,'--format','csv','--column','1e2','--header','yes'],
    [...table,'--offset','50001'],[...table,'--limit','0'],[...path,'--help']
  ];
  // 参数出错时不打印原始路径或参数值。
  for(const args of invalid){
    // 固定退出码与白名单错误必须完全匹配。
    const result=run(...args);
    assert.equal(result.code,1);
    assert.deepEqual(result.data,{schema:1,error:'options'});
  }
});

// 校验带表头和去掉表头的表格计数一致，跨行字段不使原始记录号多偏移。
test('quoted header and data newlines shift logical record numbers by exactly one',()=>{
  // 第一列含多行备注，第二列混合碰撞、重复、空值和无需复核的正常编号。
  const head='"header\r\nwrapped",id\r\n';
  const body='"one\r\ntwo",01\r\nx,1\r\ny,1\r\nz,\r\nlast,5';
  const withHeader=inspect(head+body,opts);
  const without=inspect(body,{...opts,header:false});
  assert.deepEqual(withHeader.stats,without.stats);
  assert.deepEqual(withHeader.rows.map(r=>r.record),[2,3,4]);
  assert.deepEqual(without.rows.map(r=>r.record),[1,2,3]);
  assert.equal(withHeader.stats.blanks,1);
  assert.equal(withHeader.stats.lines,5);
  assert.equal(withHeader.stats.collisions,3);
  assert.equal(withHeader.stats.duplicates,2);
  // 不存在的列必须明确拒绝，不能自动使用最后一列。
  assert.throws(()=>inspect(head+body,{...opts,column:3}),/shape/);
});
