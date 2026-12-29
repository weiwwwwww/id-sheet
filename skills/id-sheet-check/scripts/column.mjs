// 只读选定的一列，保留逻辑记录号。其他列只检查引号和分隔符，不复制进结果。
import { analyze, bounds } from './rules.mjs';

// 超过这些限制就整体报错，绝不从文件开头截一段作结论。
export const maxBytes = 12 * 1024 * 1024;
const maxColumns = 512;
const maxCells = 150000;

// 错误只携带预定义的类型，不携带列名、编号、文件路径或某一整行。
function requireInput(ok, reason) {
  // 统一用明确的错误码终止本次检查。
  if (!ok) throw new RangeError(reason);
}

// 读取 UTF-8 表格，要求明确列号和表头参数。引号内换行归在同一条记录中。
export function selectedColumn(text, sep, column, header) {
  // 一次只支持一列和一种分隔符，不按相似列名自动猜测。
  requireInput(sep === ',' || sep === '\t', 'options');
  requireInput(Number.isInteger(column) && column >= 1 && column <= maxColumns, 'options');
  requireInput(typeof header === 'boolean', 'options');
  requireInput(text.length > 0 && !text.includes('\0'), 'input');

  // 计数索引均从一开始。引号解析用状态机，使长文本也只需线性扫描。
  const values = [];
  let field = 1, record = 1, width = 0, cells = 0, units = 0;
  let cell = '', quoted = false, ended = false, first = true, waiting = false;

  // 只把目标列中的短数字串送入网页同款模型。换行、空格、公式等同样只标为需要人工核对。
  function append(ch) {
    // 表头和旁列不参与数值转换，任何内容都不应该被写到日志。
    if (field !== column || (header && record === 1)) return;
    // 累计目标列真实字符数，防止隐藏过大的单列输入。
    requireInput(++units <= bounds.characters, 'characters');
    // 占位符只用于将非建模内容映射为“待人工核对”，不参与数字重复计数。
    if (cell === '?') return;
    cell = ch >= '0' && ch <= '9' && cell.length < bounds.digits ? cell + ch : '?';
  }

  // 保留空单元格与首条数据的位置关系，不允许缺列、多列或意外的空白记录。
  function endField() {
    // 限制整表单元格数和宽度，拒绝非矩形的表格。
    requireInput(field <= maxColumns && ++cells <= maxCells, 'grid');
    // 只存目标列，跳过表头但保留原始记录的起始偏移。
    if (field === column && !(header && record === 1)) {
      // 两条数据之间也需要一个换行单位，用于与网页长度限制保持一致。
      if (values.length) units++;
      requireInput(units <= bounds.characters && values.length < bounds.rows, 'grid');
      values.push(cell);
    }
    // 开始下一个单元格，清理上一格的引号状态。
    cell = '';
    field++;
    ended = false;
    first = true;
  }

  // 在逻辑记录结束时核对表格宽度，首列不能因编号空白而向左移。
  function endRecord() {
    // 第一行决定整个文件的宽度。
    if (record === 1) width = field - 1;
    requireInput(width >= column && field - 1 === width, 'shape');
    field = 1;
    record++;
    waiting = false;
  }

  // 引号只能出现在单元格起始处。连续两个双引号表示一个原始引号。
  for (let i = 0; i < text.length; i++) {
    // 记录末尾的换行符本身不产生一条额外记录。
    const ch = text[i];
    waiting = true;
    // 引号内部允许分隔符和跨行字段。
    if (quoted) {
      // 字面引号需要吃掉下一个双引号。
      if (ch === '"' && text[i + 1] === '"') {
        // 转义后的双引号是值的一部分，不能丢失或合并。
        append('"');
        i++;
      } else if (ch === '"') {
        // 引号已经闭合，接下来只允许分隔符、换行或文件结束。
        quoted = false;
        ended = true;
      } else {
        // 按一个字段处理引号中的逗号和换行，不产生伪造的行号。
        append(ch);
      }
      continue;
    }
    // 在引号外识别字段或整条记录结束，Windows 的 CRLF 只计一次。
    if (ch === sep || ch === '\n' || ch === '\r') {
      // 行尾也完成最后一个空字段。
      endField();
      // 逗号或制表符只切列，真正的换行才完成一条逻辑记录。
      if (ch !== sep) {
        // 新记录开始，必要时跳过同一 CRLF 的后半段。
        endRecord();
        // 成对出现的回车和换行只算一条记录的结束。
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
      continue;
    }
    // 不能把闭引号后面的多余内容当作正常编号。
    requireInput(!ended, 'quote');
    // 第一个字符是双引号才进入带引号字段，否则保留原始字符。
    if (ch === '"') {
      // 中间插入引号会改变字段边界，直接拒绝。
      requireInput(first, 'quote');
      quoted = true;
    } else {
      // 原始字符不能自动去空格、转科学计数或变成浮点数。
      append(ch);
    }
    first = false;
  }
  // 未闭合的引号和只有表头的文件都没有可靠结论。
  requireInput(!quoted, 'quote');
  // 文件刚好以行尾结束时，不再补出一个新空行。
  if (waiting) {
    // 最后一行可以不带换行符。
    endField();
    endRecord();
  }
  requireInput(values.length > 0, 'empty');
  // 用一个末尾换行保住真实空行，随后由同款网页规则执行去重和碰撞分析。
  return values.join('\n') + (values.at(-1) === '' ? '\n' : '');
}

// 只返回固定枚举、数字和布尔值。一个编号本身就重复时，还可能和另一个编号产生碰撞。
export function inspect(text, options) {
  // 只支持固定三种输入。列参数必须由调用者主动给出。
  const {format, column, header, offset, limit} = options;
  requireInput(typeof text === 'string' && !text.includes('\0'), 'input');
  requireInput(['lines','csv','tsv'].includes(format), 'options');
  requireInput(Number.isInteger(offset) && offset >= 0 && offset <= bounds.rows, 'options');
  requireInput(Number.isInteger(limit) && limit >= 1 && limit <= 100, 'options');
  const table = format !== 'lines';
  // 纯文本一行一个编号。常见的整行 CSV 粘贴失误需要明确提示，不能默认只看一格。
  if (!table) {
    // 其他非数字的单行仍由模型标为人工核对项。
    requireInput(!text.includes(',') && !text.includes('\t'), 'columns');
    requireInput(!header && column === 1, 'options');
  }
  // 不会将字符串内容写出。组号按预期数值首次出现的顺序计算，翻页不改变结果。
  const source = table ? selectedColumn(text,format === 'csv' ? ',' : '\t',column,header) : text;
  const {stats, review} = analyze(source);
  requireInput(stats.lines > 0, 'empty');
  requireInput(offset <= review.length, 'offset');
  const shift = header ? 1 : 0;
  const page = review.slice(offset,offset+limit);
  // 安全投影必须显式逐项选择，不把内部原始行、模拟值或其他单元格带出。
  const rows = page.map(item => {
    // 原值未变的行也可能与其他行冲突，因此组号与风险标志分开。
    const reasons = [];
    // 模拟值去除了前导零时标明原因。
    if (item.leading) reasons.push('leading_zero');
    // 数字末位被覆盖时显示独立提示。
    if (item.tail) reasons.push('tail_changed');
    // 超长数字即使尾部本来就是零，仍需提示按文本导入。
    if (item.long) reasons.push('over_15_digits');
    // 重复编号不等同于导入造成碰撞。
    if (item.duplicate) reasons.push('already_repeated');
    // 不对混合文字、空格、日期等猜测结果。
    if (item.skipped) reasons.push('manual');
    return {record:item.row + shift, group:item.group || null, reasons};
  });
  // 总数来自全表。空白不计为重复或碰撞，但会提示使用者核实。
  const next = offset + rows.length;
  return {format, column, header, stats, reviewCount:review.length, offset, rows,
    nextOffset:next < review.length ? next : null, needsReview:review.length > 0 || stats.blanks > 0};
}
