// 用真实 XLSX 写入器和现有只读解析器检查最终的工作表 XML，而非只检查组装参数。
import test from 'node:test';
import assert from 'node:assert/strict';
import { excelArchive } from '../src/read-xlsx.mjs';
import { analyze, makeReport, splitColumn, bounds } from '../collision/rules.mjs';
import { makeTextColumn } from '../collision/text-column.mjs';

// 校验文件类型和唯一工作表，返回可供每个用例检查的内容。
async function sheet(source, zh = false) {
  // 用原始二进制读取目录和工作簿，确保保存本身不依赖外部库或网络。
  const blob = makeTextColumn(source, zh);
  assert.equal(blob.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const read = excelArchive(new Uint8Array(await blob.arrayBuffer()));
  const meta = await read('xl/workbook.xml');
  assert.equal((meta.match(/<sheet /g) ?? []).length, 1);
  assert.match(meta, zh ? /name="原表"/ : /name="Source"/);
  // 核实数字格式被设为文本，后续用例再逐格校验实际值。
  assert.match(await read('xl/styles.xml'), /numFmtId="49"/);
  // 返回实际单元格 XML，以便各场景核对字符和输出行号。
  return read('xl/worksheets/sheet1.xml');
}

// 同时覆盖中文、英文表头，区分原值、预计数值和未参与数字模拟的货号。
for (const zh of [true, false]) {
  // 两个版本都应该保留首部零、超过 15 位的尾数、原始重复以及跨页数据。
  test('one original column, unchanged strings, ' + (zh ? 'zh' : 'en'), async () => {
    // 第一行包含复制工具带来的字节顺序标记，中间保留空行，最后一个换行只是结束符。
    const source = '\uFEFF000421\r\n421\r\n\r\n908117205443691957\r\nWH-07A\r\n421\r\n';
    const content = await sheet(source, zh);
    assert.match(content, /<dimension ref="A1:A7"/);
    const strings = [...content.matchAll(/<t xml:space="preserve">(.*?)<\/t>/g)].map(match => match[1]);
    assert.deepEqual(strings, [zh ? '原始编号' : 'Original ID', '000421', '421', '', '908117205443691957', 'WH-07A', '421']);
    assert.equal((content.match(/t="inlineStr"/g) ?? []).length, 7);
    assert.doesNotMatch(content, /908117205443691000/);
    // 同一批数据导出行号表时，依旧不能带走任何原编号或货号。
    assert.doesNotMatch(makeReport(analyze(source), zh), /000421|908117205443691|WH-07A/);
  });
}

// 混合行尾、空白及引号不得被 CSV 分隔或清洗规则改写。
test('preserves whitespace and trailing blank lines using the analysis line convention', async () => {
  // 跳过末尾单个换行，中间及额外的空行均按原行号进入工作表。
  const input = '\r 001  \r\n"00,3"\n\n';
  assert.deepEqual(splitColumn(input), ['', ' 001  ', '"00,3"', '']);
  assert.equal(analyze(input).stats.lines, 4);
  const content = await sheet(input);
  assert.match(content, /<dimension ref="A1:A5"/);
  assert.match(content, /> 001  <\/t>/);
  assert.match(content, />"00,3"<\/t>/);
});

// 形似公式、链接和 XML 标签的内容只能出现在单元格文本里。
test('writes strings with punctuation, unicode and Excel escape markers as inert text', async () => {
  // 特意混入原样转义标记、空格和非 BMP 字符，验证最终文档结构不被改变。
  const content = await sheet('=1+1\n+20\n-3\n@sum(A1)\n<a>&邮📦\n_x0041_\nhttps://example.invalid/001');
  assert.match(content, /<t xml:space="preserve">=1\+1<\/t>/);
  assert.match(content, /&lt;a&gt;&amp;邮📦/);
  assert.match(content, /_x005F_x0041_/);
  assert.equal((content.match(/t="inlineStr"/g) ?? []).length, 8);
  assert.doesNotMatch(content, /<f[ >]|<hyperlink|<externalLink|<a>/i);
});

// 拒绝超限或不可写入的整批数据；错误只带数字行号。
test('never shortens bad cells or exports partial input', async () => {
  // 恰好达到单元格上限可以写入，多一位则明确指出原列中的行号。
  const maxCell = '0'.repeat(32767);
  assert.ok((await sheet(maxCell)).includes(maxCell));
  assert.throws(() => makeTextColumn('0001\n\n' + maxCell + '1'), { message: 'cellLength', row: 3 });
  // XML 无效字符和孤立代理项均须拒绝，不能由编码器静默替换。
  for (const text of ['\u0000', '\ufffe', '\ud800', '\udfff']) {
    // 前面有效的原始行也不能提前写出。
    assert.throws(() => makeTextColumn('0001\n' + text), { message: 'cellText', row: 2 });
  }
  // 与主检查共用的列数、字符与批量行数限制同样作用于导出。
  assert.throws(() => makeTextColumn('\r\n\n'), /empty/);
  assert.throws(() => makeTextColumn('0001\t001'), /columns/);
  assert.throws(() => makeTextColumn('A'.repeat(bounds.characters + 1)), /characters/);
  assert.throws(() => makeTextColumn('1\n'.repeat(bounds.rows + 1)), /rows/);
});

// 50,000 行边界时，在最后一页仍保留精确原值和行数。
test('includes every original row at the 50,000 line boundary', async () => {
  // 使用两种不同原值，防止分页、去重或模拟转换影响导出的末行。
  const content = await sheet('0001\n1\n'.repeat(bounds.rows / 2));
  assert.match(content, /<dimension ref="A1:A50001"/);
  assert.match(content, /<c r="A50000" t="inlineStr"[^>]*><is><t xml:space="preserve">0001<\/t>/);
  assert.match(content, /<c r="A50001" t="inlineStr"[^>]*><is><t xml:space="preserve">1<\/t>/);
});
