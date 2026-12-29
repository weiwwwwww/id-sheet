// 浏览器模板和 Node 测试引用同一个纯函数模块，构建器会移除本地导入行并把模块内联到单个文件。
import { analyze, makeReport, bounds } from './rules.mjs';

// 示例有两组不同编号、一组原有重复和一个待人工核对的货号，全是演示用文本。
const sample = '000421\n421\n908117205443691957\n908117205443691214\n775021\n775021\nWH-07A';
const el = id => document.getElementById(id);
const input = el('source-text');
const size = 12;
let zh = document.documentElement.lang === 'zh-CN';
let data = null;
let mode = 'pairs';
let cursor = 0;
let failure = '';
let demo = true;

// 本机切换语言，不导航或改写 URL，以免把用户内容带到另一页。
function tr(en, cn) {
  // 由当前界面语言决定显示文本，不修改编号。
  return zh ? cn : en;
}

// 更新浏览器标题与明确的帮助链接，不把用户数据放在链接、标题或参数中。
function language() {
  // 静态文档的原语言和浏览器标题保持一致。
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.title = tr('Will Excel merge your IDs? Check leading zeros and 15-digit precision · ID Sheet', 'Excel 编号导入前检查 · 前导零与 15 位精度会让哪些编号相同？');
  input.placeholder = tr('Paste one column here', '在这里粘贴一列编号');
  el('home').href = el('save-text').href = 'https://weiwwwwww.github.io/id-sheet/' + tr('#en', '#zh');
  el('compare').href = el('save-text').href + '/compare';
  el('reference').href = tr('https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers', 'https://support.microsoft.com/zh-cn/excel/data-import-and-analysis-options-in-excel');
  document.querySelector('.tabs').setAttribute('aria-label', tr('Show rows', '筛选行'));
}

// 没有使用粘贴板接口。编号栏只根据当前输入内容的换行数量同步滚动。
function numbers() {
  // 最多给五万行生成行号，超限由检查按钮明确报错。
  const value = input.value;
  const count = Math.min(bounds.rows, value.split('\n', bounds.rows + 1).length);
  const gutter = el('gutter');
  gutter.textContent = Array.from({ length: Math.max(1, count) }, (_, i) => String(i + 1)).join('\n');
  gutter.scrollTop = input.scrollTop;
}

// 选择隐藏编号后，输入框和结果中的原文及模拟值会一并隐藏，保护屏幕共享场景。
function privacy() {
  // 隐藏后原文只保留在本页内存，清空时再彻底丢弃。
  const masked = el('mask').checked && Boolean(data?.review.length);
  input.hidden = masked;
  el('gutter').hidden = masked;
  el('covered').hidden = !masked;
}

// 用准确的错误建议代替部分结果，避免用户误以为超限部分检查完毕。
function explainError(code) {
  // 多列表格需要先选择真正的编号列。
  if (code === 'columns') return tr('Tabs found. Paste just the ID column, without a heading.', '发现制表符。请只复制编号所在的一列，去掉表头后再检查。');
  // 行数超限无法保证跨批次重复均能发现，提醒用户区分批次范围。
  if (code === 'rows') return tr('Over 50,000 lines. Check a smaller selection. Separate batches cannot detect overlaps between them.', '超过 5 万行，请缩小范围。不同批次之间的相同结果无法互相发现。');
  // 总字符数上限按 JavaScript 的文本单元计数。
  if (code === 'characters') return tr('Over 2,000,000 text units. Reduce this selection before checking.', '文本超过 200 万个 UTF-16 单元，请缩小范围后再检查。');
  // 空白输入与其他错误分别处理，不将没有数据的状态误报为安全。
  if (code === 'empty') return tr('Paste at least one non-empty line or use the sample.', '请至少粘贴一行非空内容，或先加载示例。');
  return tr('This check could not finish. Clear the input and try a smaller selection.', '这次没有完成检查。请清空后用更小的一段重试。');
}

// 一个物理行的核对原因可以同时有好几种，显示变化和原有重复各自的意义。
function reason(row) {
  // 跳过项不能推断具体原因或原数据。
  if (row.skipped) return tr('Check manually', '人工核对');
  const text = [];
  // 开头的零、变化的尾数分别注明。
  if (row.leading) text.push(tr('Leading zeros', '去前导零'));
  // 只能在预计尾数和原文不同时提示尾数改动。
  if (row.tail) text.push(tr('Tail changed', '尾数改变'));
  // 超长但尾部本来全是零时，只告知长度风险。
  if (row.long && !row.tail) text.push(tr('Over 15 digits', '超过 15 位'));
  // 原来就有重复的记录也要让用户看见。
  if (row.duplicate) text.push(tr('Repeated', '原值重复'));
  return text.join(' · ') || tr('Unchanged', '原值未变');
}

// 分段创建原文与模拟数字的高亮，避免把未验证的 HTML 插入页面。
function showDigits(cell, item, original) {
  // 隐藏模式不把编号放进表格节点。无法建模的内容一律用短横线。
  if (item.skipped || el('mask').checked) {
    // 隐藏后不透露编号长度或原始字符。
    cell.textContent = item.skipped ? '—' : '••••';
    return;
  }
  // 标明多少位前导零会消失，以及第 15 个有效数字之后将被清零的范围。
  const value = original ? item.raw : item.converted;
  const from = original ? item.raw.length - item.converted.length : 0;
  const cut = item.tail ? from + 15 : value.length;
  if (from > 0) {
    // 仅原表列需要显示将消失的零。
    const mark = document.createElement('mark');
    mark.textContent = value.slice(0, from);
    cell.append(mark);
  }
  // 这部分数字在模型中保持不变。
  cell.append(document.createTextNode(value.slice(from, cut)));
  if (cut < value.length) {
    // 模拟值与原文在同一段上标亮，方便对位比较。
    const mark = document.createElement('mark');
    mark.textContent = value.slice(cut);
    cell.append(mark);
  }
}

// 一次仅绘制十二行。相同组的记录相邻展示，同时保留每一行在原输入中的行号。
function renderRows() {
  // 每次先丢弃上一批次的显示内容，包括原文，避免残留过期信息。
  const rows = el('rows');
  rows.replaceChildren();
  // 数据过期时不再画出上一批输入结果。
  if (!data) return;
  // 选择按组查看或按物理行查看，切换条件不会影响完整 CSV。
  const source = mode === 'pairs' ? data.pairs : data.review;
  const end = Math.min(cursor + size, source.length);
  for (const item of source.slice(cursor, end)) {
    // 每个项目独立建行，不复用上一页上的文本。
    const row = rows.insertRow();
    row.insertCell().textContent = String(item.row);
    showDigits(row.insertCell(), item, true);
    showDigits(row.insertCell(), item, false);
    const note = row.insertCell();
    // 只有确有碰撞的行才有组号。
    if (item.group) {
      // 组号是文字标签，弱视读者无需依赖颜色识别。
      const badge = document.createElement('span');
      badge.className = 'group' + (item.group % 2 === 0 ? ' even' : '');
      badge.textContent = 'G' + item.group;
      note.append(badge);
    }
    note.append(document.createTextNode(reason(item)));
  }
  // 更新筛选提示和分页边界，不允许负页码或空页。
  el('pairs').setAttribute('aria-pressed', String(mode === 'pairs'));
  el('review').setAttribute('aria-pressed', String(mode === 'review'));
  el('pairs').disabled = data.pairs.length === 0;
  el('pager').hidden = source.length <= size;
  el('position').textContent = (cursor + 1) + '–' + end + ' / ' + source.length;
  el('prev').disabled = cursor === 0;
  el('next').disabled = end >= source.length;
}

// 分开说明合并、单独变化和未模拟项，绝不把“未发现合并”等同于“导入无损”。
function summary() {
  // 动态显示虚构示例和真实输入的区别。
  el('source').textContent = demo ? tr('Sample', '虚构示例') : tr('Your column', '自填数据');
  el('source').hidden = !input.value;
  // 有用户输入时，示例按钮需要先清空才能恢复。示例态提供直接改用自己的编号入口。
  el('example').disabled = !demo && !!input.value;
  el('example').textContent = demo ? tr('Use my IDs', '改用我的编号') : tr('Load sample', '加载示例');
  el('clear').disabled = !input.value && !failure;
  el('report').hidden = !data?.review.length;
  el('download').disabled = !data?.review.length;
  el('status').hidden = !failure;
  el('status').textContent = failure ? explainError(failure) : '';
  privacy();
  renderRows();
  // 输入更改后不得继续下载之前的结果。
  if (!data) {
    // 清楚指出尚未检查或本次被拒绝，隐藏旧数字和建议。
    el('headline').textContent = failure ? tr('Check paused', '本次未检查') : tr('Ready to check', '等待检查');
    el('summary').textContent = tr('Use the button after pasting one column.', '粘贴好一列后点「检查这一列」。');
    el('advice').textContent = tr('For example, 000421 and 421 may both become 421 if stored as numbers. Clear your input to reload the sample.', '例如 000421 和 421 按数值保存后都可能成为 421。清空后可重新加载示例。');
    return;
  }
  // 主要数字以组为单位，受影响行数单独显示。
  const s = data.stats;
  const count = tr(s.groups + (s.groups === 1 ? ' potential collision' : ' potential collisions'), s.groups + ' 组合并风险');
  el('headline').textContent = s.numeric ? count : tr('No numeric IDs modeled', '没有可模拟的纯数字编号');
  el('summary').textContent = tr(
    s.numeric + ' numeric · ' + s.changed + ' would change · ' + s.duplicates + ' repeated rows · ' + s.skipped + ' to check manually',
    s.numeric + ' 行纯数字 · ' + s.changed + ' 行可能改变 · ' + s.duplicates + ' 行原值重复 · ' + s.skipped + ' 行需人工核对');
  el('pairs').textContent = tr('In groups · ' + s.collisions, '涉及 ' + s.collisions + ' 行');
  el('review').textContent = tr('All flagged · ' + data.review.length, '需核对 ' + data.review.length + ' 行');
  // 根据风险类型给一条有针对性的下一步，不尝试修复丢失的尾数。
  let tip = tr('No change predicted for these digit strings. Still store identifiers as text.', '这些数字在当前模型下没有变化。标识符仍建议按文本保存。');
  // 同时存在不同风险时，优先告知真正存在的合并问题。
  if (s.groups > 0) {
    // 只用生成的行号点明第一组，隐藏原数据时也不泄露编号。
    const pair = data.groups[0];
    const second = pair.find(entry => entry.raw !== pair[0].raw);
    tip = tr('Rows ' + pair[0].row + ' and ' + second.row + ' start with different IDs but could become the same number. Import this column as text.',
      '第 ' + pair[0].row + ' 行和第 ' + second.row + ' 行的原编号不同，按数字导入后却可能相同。请在导入前将这一列设为文本。');
  } else if (!s.numeric) {
    // 未覆盖任何纯数字时明确说明模拟范围。
    tip = tr('Only 1–64 plain digits per line are modeled. Check spaces, dates and other formats against the original.', '每行仅模拟 1 到 64 位半角数字。请对照原文核实空格、日期等其他格式。');
  } else if (s.changed || s.long) {
    // 没有碰撞也可能发生单个编号的改写。
    tip = tr('Even without collisions some IDs could change or exceed 15 significant digits. Keep the original and import as text.', '即使没有合并，某些编号仍可能被改写或超过 15 位有效数字。保留原件，按文本导入。');
  } else if (s.duplicates) {
    // 单独提示已有重复，避免用户把业务中合法的重复删掉。
    tip = tr('These IDs were already repeated in your source. Check the original rows before deciding whether to merge anything.', '重复的原编号在输入时就已存在。请先找原表确认业务含义，不要直接合并。');
  }
  // 若有未覆盖的行，即使其他行正常也明确提示手工检查。
  if (s.skipped && s.numeric) tip += tr(' Review the unmodeled rows separately.', ' 未模拟的行请单独复核。');
  el('advice').textContent = tip;
}

// 每当输入变化或切换数据源，清理旧报告、当前页码和错误信息。
function resetResult() {
  // 清除当前页面的历史引用，空白粘贴不保留旧报告。
  data = null;
  failure = '';
  cursor = 0;
  mode = 'pairs';
  el('mask').checked = false;
  numbers();
}

// 只在用户主动检查或切入虚构示例时运行耗时操作，降低大批量粘贴的输入延时。
function run() {
  // 先去掉旧报告，错误时不会出现旧数据仍能下载的情况。
  resetResult();
  try {
    // 检查全部输入，展开分组仅做一次，分页时只取一小段。
    const result = analyze(input.value);
    // 无非空行时终止，不显示误导性的“零风险”。
    if (!result.entries.length) throw new RangeError('empty');
    data = { ...result, pairs: result.groups.flat() };
    mode = data.pairs.length ? 'pairs' : 'review';
  } catch (err) {
    // 报错只显示固定提示，不回显输入。
    failure = err instanceof RangeError ? err.message : 'unexpected';
  }
  summary();
}

// 加载虚构示例。已有用户输入时需先清空，避免示例误覆盖原文。
function loadExample() {
  // 示例不会自动覆盖已粘贴内容。
  if (input.value && !demo) return;
  demo = true;
  input.value = sample;
  input.scrollTop = input.scrollLeft = 0;
  run();
}

// 释放本页内存里的原始值和显示内容。离开页面时恢复空表，不在返回缓存中展示旧数据。
function wipe() {
  // 不写剪贴板、磁盘缓存或历史记录。
  input.value = '';
  demo = false;
  resetResult();
  summary();
}

// 点击下载后才生成 CSV 文件，仅包含全部需核对行在本次粘贴中的位置与固定标记。
function exportRows() {
  // 没有有效结果时，即使代码触发按钮事件也不导出。
  if (!data?.review.length) return;
  const file = new Blob([makeReport(data, zh)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'id-sheet-review-rows.csv';
  document.body.append(a);
  a.click();
  a.remove();
  // 给浏览器足够时间读取刚生成的内容，然后释放内存链接。
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// 首次粘贴直接替换示例，不读取系统剪贴板，用户在自己的数据上粘贴时保留浏览器原本的选择行为。
input.addEventListener('paste', () => {
  // 只选中示例的虚构文本，粘贴操作仍由浏览器处理。
  if (demo) input.select();
});
// 任意键入都会使上一份报告失效。输入时仅刷新行号和待检查状态。
input.addEventListener('input', () => {
  // 不按数字解释文本，也不将输入写进历史。
  demo = false;
  resetResult();
  summary();
});
// 同步输入栏的垂直滚动，不影响页面其余部分。
input.addEventListener('scroll', () => {
  // 只滚动内置行号列。
  el('gutter').scrollTop = input.scrollTop;
});
// 检查完成后在窄屏滚动到结果区域，宽屏保持原位置。
el('check').addEventListener('click', () => {
  // 先重新计算，再同步结果位置。
  const masked = el('mask').checked;
  run();
  // 用户已开启隐藏时继续遮住输入，防止屏幕共享时暴露原值。
  if (masked && data?.review.length) {
    // 复核同一批数据时维持用户选择的隐藏模式。
    el('mask').checked = true;
    summary();
  }
  // 两栏并排时不改变阅读位置，只在上下排列的屏幕上定位结果。
  if (window.matchMedia('(max-width: 890px)').matches) el('result').scrollIntoView({ block: 'start' });
});
// 从示例显式切换到自己的数据区。清空后才能重新载入虚构示例。
el('example').addEventListener('click', () => {
  // 示例模式下点“改用我的编号”即可进入空白输入区。
  if (demo) {
    // 不读取剪贴板，由用户自行输入。
    wipe();
    input.focus();
    return;
  }
  // 未输入数据时允许重新加载示例。
  loadExample();
});
// 普通清空按钮对所有模式生效。
el('clear').addEventListener('click', () => {
  // 清空后让用户直接输入新的编号。
  wipe();
  input.focus();
});
// 切换语言只重绘本机文案，保留当前页码、筛选与掩码。
el('language').addEventListener('click', () => {
  // 重绘标题和当前结果，不刷新或发起请求。
  zh = !zh;
  language();
  summary();
});
// 两类视图独立筛选，只有真正存在风险组时才允许切回合并组。
for (const tab of ['pairs', 'review']) {
  // 选中另一个视图之后统一回到第一页。
  el(tab).addEventListener('click', () => {
    // 防止旧按钮事件指向已经失效的输入。
    if (!data || (tab === 'pairs' && !data.pairs.length)) return;
    mode = tab;
    cursor = 0;
    renderRows();
  });
}
// 页面跳转用固定步长，边界交给当前筛选后的实际长度判断。
for (const [id, step] of [['prev', -size], ['next', size]]) {
  // 只在有下一页或上一页时更新当前视图。
  el(id).addEventListener('click', () => {
    // 事件被重复触发时也不显示空白页。
    if (!data || cursor + step < 0 || cursor + step >= data[mode].length) return;
    cursor += step;
    renderRows();
  });
}
// 隐藏开关只改变可见内容，报告始终不含原始编号。
el('mask').addEventListener('change', () => {
  // 同时隐藏输入区和当前结果中的编号。
  privacy();
  renderRows();
});
// 注册用户主动导出和离开页时清空的处理逻辑。
el('download').addEventListener('click', exportRows);
window.addEventListener('pagehide', wipe);
// 页面首次载入使用内置示例，不读取浏览器历史、其他页面或外部接口。
language();
loadExample();
