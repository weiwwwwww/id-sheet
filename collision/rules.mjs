// 页面和测试共用同一组限制，最长 64 位的纯数字标识足以覆盖常见订单、运单和商品编号。
export const bounds = Object.freeze({ rows: 50000, characters: 2000000, digits: 64 });

// 仅对 ASCII 数字建模。返回预计保存的数字和原因，永不把原字符串传给 Number 或浮点运算。
export function project(value) {
  // 空白、正负号、日期、科学计数法和混合字符无法按本模型确定，保留给人核对。
  if (typeof value !== 'string' || value.length > bounds.digits || !/^[0-9]+$/.test(value)) return null;
  // 数值导入会去掉开头多余的零。全零时保留一个零，不允许把它变成空白。
  const digits = value.replace(/^0+(?=[0-9])/, '');
  const leading = digits.length < value.length;
  // 超过前 15 个有效数字的部分用同等位数的零代替，仅模拟这一种常见转换。
  const converted = digits.slice(0, 15).padEnd(digits.length, '0');
  // 只有原尾数确实发生变化才标记为改写。末尾本来是零的长编号仍需提示用户按文本导入。
  return { converted, leading, tail: converted !== digits, long: digits.length > 15 };
}

// 检查和另存 Excel 从同一个入口分行，保留中间空行，防止导出的编号和核对位置错位。
export function splitColumn(input) {
  // 数量超限时整批拒绝，不用截断后的部分数据提供误导性结论。
  if (typeof input !== 'string' || input.length > bounds.characters) throw new RangeError('characters');
  // 兼容常见换行格式和导出文本最前面的 BOM，空行计入行号，但不参与配对。
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // 多取两个位置才能区分刚好达到行数上限且以换行结尾的情况，以及后面还有内容的输入。
  const lines = text === '' ? [] : text.split('\n', bounds.rows + 2);
  // 忽略复制一列时多出的最后一个换行符，保留中间所有真实的空行。
  if (lines.at(-1) === '') lines.pop();
  // 每次最多五万行，避免超长输入阻塞界面。
  if (lines.length > bounds.rows) throw new RangeError('rows');
  // 出现制表符时要求只选一列，避免整张表都被当成不支持的混合字符串。
  if (text.includes('\t')) throw new RangeError('columns');
  return lines;
}

// 按物理行编号，先归类每一项，再找出由不同原值组成同一结果的组，保留输入顺序。
export function analyze(input) {
  // 每次仅拆分待检查的这一列，不从上一批的模拟结果还原数据。
  const lines = splitColumn(input);
  // 两张映射表分别统计完全相同的原文与按模拟结果产生的分组，防止混淆两种重复。
  const frequency = new Map();
  const buckets = new Map();
  const entries = [];
  const stats = { lines: lines.length, blanks: 0, skipped: 0, numeric: 0, changed: 0,
    groups: 0, collisions: 0, duplicates: 0, long: 0, leading: 0, tail: 0 };
  // 空行和不支持的内容保留原始位置，结果及脱敏行号表均不回显非数字原文。
  for (let i = 0; i < lines.length; i += 1) {
    // 用表格中的自然行号，首行编号为 1。
    const raw = lines[i];
    // 空字符串不参加数值碰撞计算，但需要计入物理行和工作簿行数。
    if (!raw) {
      // 空行不表示编号 0。
      stats.blanks += 1;
      continue;
    }
    // 无法建模时只保存行号，避免公式或特殊文本进入导出的核对单。
    const projected = project(raw);
    // 超过模型范围的内容只标记位置，由使用者决定是否需要核实。
    if (projected === null) {
      // 同时记录一条可操作的“手动核对”提示。
      entries.push({ row: i + 1, skipped: true });
      stats.skipped += 1;
      continue;
    }
    // 每项数字原文只计一次，统计预计变化、长数字、前导零与尾数改写各自的行数。
    const item = { row: i + 1, raw, ...projected, group: 0, duplicate: false, skipped: false };
    entries.push(item);
    stats.numeric += 1;
    stats.changed += Number(raw !== item.converted);
    stats.long += Number(item.long);
    stats.leading += Number(item.leading);
    stats.tail += Number(item.tail);
    frequency.set(raw, (frequency.get(raw) || 0) + 1);
    // 给每个预计结果存下第一条原文及成员。再次看到不同原文时，才确认存在合并风险。
    let bucket = buckets.get(item.converted);
    // 首次遇到该模拟值时才创建分组容器，后续项目共享同一组号。
    if (!bucket) {
      // 按首次出现顺序保存，便于把报告与原表对齐。
      bucket = { first: raw, different: false, rows: [] };
      buckets.set(item.converted, bucket);
    }
    // 使用完整原始字符串比较，首位或末位有差异都不会丢失。
    if (bucket.first !== raw) bucket.different = true;
    bucket.rows.push(item);
  }

  // 不能只标出被改写的行。原样不变却与别人的编号相同的那一行同样需要核对。
  const groups = [];
  // 逐个比对预测值相同的行，只有包含不同原值才属于新碰撞。
  for (const bucket of buckets.values()) {
    // 相同原文的重复记录单独统计，不能伪报为导入造成的碰撞。
    if (!bucket.different) continue;
    stats.groups += 1;
    stats.collisions += bucket.rows.length;
    groups.push(bucket.rows);
    // 最终在全部成员上标出一个可引用的组号。
    for (const item of bucket.rows) item.group = stats.groups;
  }
  // 记录本来就重复的数字编号，同一行可以既有重复也处于碰撞组。
  for (const item of entries) {
    // 不对手工核对项做原文比较。
    if (!item.skipped && frequency.get(item.raw) > 1) {
      // 这里统计涉及的行数，包括首次出现的那行。
      item.duplicate = true;
      stats.duplicates += 1;
    }
  }
  // 需要复核的项目包括风险组、预计变化、原有重复、超长和无法建模的行。
  const review = entries.filter(item => item.skipped || item.group || item.duplicate || item.leading || item.long);
  return { entries, groups, review, stats };
}

// 生成可安全交接的行号报告。内容仅由本模块生成的行号、组号和固定中文或英文标记组成。
export function makeReport(analysis, zh) {
  // 列名来自固定字典，不把任何原编号、预计值、跳过的文本或公式复制进下载文件。
  const headings = zh
    ? ['粘贴行号', '合并风险组', '去前导零', '尾数改变', '超过15位有效数字', '原编号重复', '需人工检查']
    : ['Pasted row', 'Collision group', 'Leading zeros removed', 'Tail changed', 'Over 15 significant digits', 'Original repeated', 'Not modeled'];
  const report = [headings.join(',')];
  // 只允许正整数行号和组号以及固定的布尔值，保留原来的行序。
  for (const item of analysis.review) {
    // 即使被错误传入自造对象也不写入原始输入。
    if (!Number.isSafeInteger(item.row) || item.row < 1 || item.row > bounds.rows) throw new RangeError('row');
    const group = Number.isSafeInteger(item.group) && item.group > 0 && item.group <= bounds.rows ? 'G' + item.group : '';
    const flags = [item.leading, item.tail, item.long, item.duplicate, item.skipped].map(Boolean).map(Number);
    report.push([item.row, group, ...flags].join(','));
  }
  // 带 UTF-8 标记、逗号及 Windows 换行，方便用 Excel 打开中文表头。
  return '\uFEFF' + report.join('\r\n') + '\r\n';
}
