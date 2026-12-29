// 与页面检查共用分行规则；写入时复用项目已有的离线 Excel 文本单元格实现。
import { splitColumn } from './rules.mjs';
import { workbook } from '../src/xlsx.mjs';

// 一列数据按粘贴顺序写入 A 列。A1 是表头，粘贴行号加一就是输出工作表行号。
export function makeTextColumn(input, zh = false) {
  // 绝不使用预测值、筛选结果或分页数据，所有条目均从当前原始文本取得。
  const lines = splitColumn(input);
  // 全为空行时不生成空表，保留空格的行为与页面的原始检查一致。
  if (!lines.some(Boolean)) throw new RangeError('empty');
  // 表头单独占用首行，避免第一条记录被误认作列名。
  const rows = [[zh ? '原始编号' : 'Original ID']];
  // 按 Excel 单元格上限完整验证后再生成文件，拒绝截断或自动跳过任何一行。
  for (const [index, value] of lines.entries()) {
    // 用固定的错误类型和物理行号定位问题，不将用户输入写入诊断。
    if (value.length > 32767 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/u.test(value)) {
      const error = new RangeError(value.length > 32767 ? 'cellLength' : 'cellText');
      error.row = index + 1;
      throw error;
    }
    // 即使是空行、公式形状的文字、长编号或未参加模拟的货号，也原样作为字符串写入。
    rows.push([value]);
  }
  // 工作簿只包含这张原表，不写模拟数字、计算公式、外部连接或隐藏工作表。
  return workbook({ rows }, { zh });
}
