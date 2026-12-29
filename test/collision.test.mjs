// 使用 Node 自带的测试与断言模块，直接测即将在浏览器使用的核心逻辑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { project, analyze, makeReport, bounds } from '../collision/rules.mjs';

// 列举数值导入中容易误读的零、长度边界，以及原本就有零尾数的编号。
const examples = [
  ['000421', '421', true, false, false],
  ['000', '0', true, false, false],
  ['0', '0', false, false, false],
  ['123456789012345', '123456789012345', false, false, false],
  ['0123456789012345', '123456789012345', true, false, false],
  ['1234567890123450', '1234567890123450', false, false, true],
  ['1234567890123456', '1234567890123450', false, true, true],
  ['000123456789012345678', '123456789012345000', true, true, true],
  ['9'.repeat(64), '9'.repeat(15) + '0'.repeat(49), false, true, true]
];
// 每个固定样例独立报告，避免单一错误挡住其他边界。
for (const [raw, converted, leading, tail, long] of examples) {
  // 分别核验去零、尾数改变、超过精度三类标记。
  test('digits ' + raw, () => {
    // 比较完整结构，保证警告和预计值与原值状态相符。
    assert.deepEqual(project(raw), { converted, leading, tail, long });
  });
}

// 不替用户去空格、猜语言区域或解析指数和公式。
test('unsupported content remains unmodeled', () => {
  // 跳过非纯数字、超长内容以及非字符串输入。
  for (const value of [null, 1, '', ' ', ' 12', '12 ', '1e12', "'0123", '2026-01', '13.21', '+4', '-5', '=1+1', '１２', '१२', '9'.repeat(65)]) {
    // 即使 JS 能把字符串转换成数值，也不能超出已声明的模拟范围。
    assert.equal(project(value), null);
  }
});

// 混合输入覆盖换行、原本重复、不同编号碰撞和跳过项。
test('group the untouched row too and preserve original row offsets', () => {
  // 第 2 行为空，第 3 行没有变，第 5 行原本就与第 1 行相同。
  const result = analyze('\uFEFF000421\r\n\r\n421\rX-3\n000421\n0000\n0\n');
  assert.deepEqual(result.groups.map(g => g.map(e => e.row)), [[1, 3, 5], [6, 7]]);
  assert.deepEqual(result.stats, { lines: 7, blanks: 1, skipped: 1, numeric: 5, changed: 3, groups: 2, collisions: 5, duplicates: 2, long: 0, leading: 3, tail: 0 });
  assert.deepEqual(result.review.map(e => e.row), [1,3,4,5,6,7]);
  assert.equal(result.entries[1].duplicate, false);
  assert.equal(result.entries[1].group, 1);
});

// 相同原编号重复出现，和导入后变成相同编号，是不同问题。
test('exact duplicates alone never create a new collision', () => {
  // 不同位数的长编号即使 15 位前缀相同也不会误报相等。
  const a = analyze('30\n30\n1234567890123458\n12345678901234588\n');
  assert.equal(a.stats.groups, 0);
  assert.equal(a.stats.duplicates, 2);
  assert.equal(a.stats.tail, 2);
  assert.equal(a.review.length, 4);
});

// 浮点数无法区分末位，原文必须保持完整；没有改变的结果也要参与合并检查。
test('distinct long originals and a zero suffix share a prediction', () => {
  // 用同一前缀造出三个不同的 18 位虚构数字。
  const a = analyze('908117205443691957\n908117205443691214\n908117205443691000');
  assert.equal(a.stats.groups, 1);
  assert.equal(a.stats.duplicates, 0);
  assert.equal(a.stats.changed, 2);
  assert.equal(a.stats.long, 3);
  assert.equal(a.groups[0][0].raw, '908117205443691957');
  assert.equal(a.groups[0][2].tail, false);
  assert.equal(a.groups[0][2].group, 1);
});

// 用整数除法和乘法独立计算预期值，避免用待测字符串算法本身给自己制作答案。
test('independent integer check for 4096 generated inputs', () => {
  // 使用固定种子让每次测试产生完全相同的样例。
  let state = 143;
  for (let width = 1; width <= 64; width += 1) {
    // 每种宽度覆盖不同数量前导零以及自然产生的不同尾数。
    for (let n = 0; n < 64; n += 1) {
      // 仅生成虚构的数字序列，不读取任何真实的编号。
      let raw = '0'.repeat(n % (width + 1));
      while (raw.length < width) {
        // 使用确定性的余数序列，保证样本可重放。
        state = (state * 48271) % 2147483647;
        raw += String(state % 10);
      }
      // BigInt 只用于验证模型的精确整数规则，不代表运行过 Excel。
      const number = BigInt(raw);
      const unit = 10n ** BigInt(Math.max(0, number.toString().length - 15));
      assert.equal(project(raw).converted, ((number / unit) * unit).toString());
    }
  }
});

// 只导出行号、组号和固定 0 或 1 标记，原文、预计值和公式均不得进入 CSV。
test('report omits values and formula-like pasted text in both languages', () => {
  // 故意放入公式形文本和看似链接的字符串，检查其不会被复制到报告。
  const a = analyze('000893012\n893012\n=1+1\nhttps://example.invalid/demo\n00111980\n908117205443691957\n221');
  for (const zh of [false, true]) {
    // 验证表头、换行、行列数、标记及固定字符集合。
    const out = makeReport(a, zh);
    assert.ok(out.startsWith('\uFEFF'));
    assert.doesNotMatch(out, /893012|111980|908117|=1\+1|example\.invalid|https:|221/);
    const rows = out.trimEnd().split('\r\n').slice(1);
    assert.equal(rows.length, 6);
    assert.equal(rows[0], '1,G1,1,0,0,0,0');
    assert.equal(rows[1], '2,G1,0,0,0,0,0');
    assert.equal(rows[2], '3,,0,0,0,0,1');
    assert.equal(rows[5], '6,,0,1,1,0,0');
    assert.ok(rows.every(row => /^\d+,(?:G\d+)?,[01],[01],[01],[01],[01]$/.test(row)));
  }
  // 接口误用时也不输出可执行内容。
  assert.throws(() => makeReport({review:[{row:'=42'}]}, true), /row/);
});

// 边界下不静默截断，空行也不能改变后续的原始行号。
test('empty inputs, exact limits, obvious multi-column paste and overflows', () => {
  // 多种换行模式均只忽略最后一行的终止符。
  assert.equal(analyze('').stats.lines, 0);
  assert.equal(analyze('\n').stats.blanks, 1);
  assert.equal(analyze('\r\n\r\n').stats.blanks, 2);
  assert.equal(analyze('a'.repeat(bounds.characters)).stats.skipped, 1);
  assert.throws(() => analyze('a'.repeat(bounds.characters + 1)), /characters/);
  assert.throws(() => analyze('ID\tvalue\n0001\t123'), /columns/);
  assert.throws(() => analyze('1\n'.repeat(bounds.rows + 1)), /rows/);
  assert.throws(() => analyze('\n'.repeat(bounds.characters)), /rows/);
  // 五万行全部由两种不同的原值构成同一个组，检查末行和成员数。
  const largest = analyze('01\n1\n'.repeat(bounds.rows / 2));
  assert.equal(largest.stats.groups, 1);
  assert.equal(largest.stats.collisions, bounds.rows);
  assert.equal(largest.review.at(-1).row, bounds.rows);
  assert.equal(largest.groups[0].length, bounds.rows);
});
