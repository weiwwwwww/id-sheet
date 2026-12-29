#!/usr/bin/env node
// 只读取指定的一个本机文件。没有写文件、下载、子进程、远程服务和第三方依赖。
import { open, lstat } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { inspect, maxBytes } from './column.mjs';

// 七行虚构示例与网页一致，分别涵盖两类碰撞、已有重复、未建模项。
const sample = '000421\n421\n908117205443691957\n908117205443691214\n775021\n775021\nWH-07A';
// 帮助信息仅列出虚构文件名和可选开关。
const usage = [
  'ID Sheet Check / Node.js 20+',
  '  node check.mjs --demo',
  '  node check.mjs --file list.txt --format lines',
  '  node check.mjs --file orders.csv --format csv --column 2 --header yes',
  '  node check.mjs --file orders.tsv --format tsv --column 1 --header no',
  '  Optional: --offset 0 --limit 20 --fail-on-risk',
  '  UTF-8 only. Column and record numbers start at 1. File contents are not echoed.'
].join('\n');
// 仅允许固定错误码离开进程，即使原生异常包含文件名或用户输入也不回显。
const errors = new Set(['options','input','characters','rows','columns','quote','grid','shape','offset','empty','file','large','utf8','node']);

// 解析严格的十进制参数，避免把负数、科学计数和带空格的字符串当作有效列号。
function integer(input) {
  // 最大六位足以容纳所有合法的行号、偏移和列号。
  if (!/^(0|[1-9][0-9]{0,5})$/.test(input)) throw new RangeError('options');
  return Number(input);
}

// 参数只能明确选择示例或单个文件，重复参数和位置参数都不接受。
function argumentsFor(args) {
  // 禁止额外的位置参数，避免读取未被用户指定的路径。
  let opts;
  // 字符串与布尔参数分开定义，所有解析异常都转为固定的参数错误。
  try {
    // 由标准解析器处理带空格的文件名，程序不拼 shell 命令。
    const config = Object.fromEntries(['file','format','column','header','limit','offset'].map(k=>[k,{type:'string'}]));
    const toggles = Object.fromEntries(['demo','help','fail-on-risk'].map(k=>[k,{type:'boolean'}]));
    opts = parseArgs({args, options:{...config,...toggles}, strict:true, allowPositionals:false, tokens:true});
  } catch {
    // 参数错误不透出被错误传成参数的编号或路径。
    throw new RangeError('options');
  }
  // 不接受后面的开关静默覆盖前一项。
  if (opts.tokens.length !== Object.keys(opts.values).length) throw new RangeError('options');
  const v = opts.values;
  // 只显示帮助时无须接触输入文件。
  if (v.help && opts.tokens.length === 1) return {help:true};
  // 帮助不与检查混用，正常检查必须在内置样例和给定文件中二选一。
  if (v.help || Boolean(v.demo) === Object.hasOwn(v,'file')) throw new RangeError('options');
  // 一列清单无表头。多列表格必须明确指定格式、列号和是否含表头。
  if (v.demo && Object.hasOwn(v,'format')) throw new RangeError('options');
  const format = v.demo ? 'lines' : v.format;
  // 文件模式不能自动猜测分隔符，避免把整张表当成一个字段。
  if (!['lines','csv','tsv'].includes(format)) throw new RangeError('options');
  const table = format !== 'lines';
  // 拒绝缺参、错误表头选项和可能误用的纯文本列选择。
  if (table && !['yes','no'].includes(v.header)) throw new RangeError('options');
  // 纯文本行总是完整的一列，要求表头或列号会让行号产生歧义。
  if (!table && (Object.hasOwn(v,'column') || Object.hasOwn(v,'header'))) throw new RangeError('options');
  // 文件读取前就拒绝会造成错误定位的数字。
  const column = table ? integer(v.column) : 1;
  const offset = integer(v.offset ?? '0'), limit = integer(v.limit ?? '20');
  // 列上限、最大行数和单页记录数与检查模块保持一致。
  if (column < 1 || column > 512 || offset > 50000 || limit < 1 || limit > 100) throw new RangeError('options');
  return {demo:Boolean(v.demo), filename:v.file, format, column, header:v.header === 'yes',
    offset,limit,fail:Boolean(v['fail-on-risk'])};
}

// 拒绝网络地址、设备名、链接目标和二进制。所有读取都有上限，不允许把一批数据静默截断。
async function readColumn(filename) {
  // 接收普通文件路径，显式排除 URL、UNC 和 Windows 备用数据流。
  if (!filename || /^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})|[\0\r\n]/iu.test(filename)) throw new RangeError('file');
  const file = isAbsolute(filename) ? filename : resolve(filename);
  // Windows 盘符后的冒号可能标记另一条数据流，保留设备名也不代表普通文件。
  if (process.platform === 'win32' && (file.slice(2).includes(':') || /(?:^|[\\/])(?:con|nul|prn|aux|com\d|lpt\d)(?:\.|$)/i.test(file))) throw new RangeError('file');
  // 不追踪文件本身的符号链接，要求为普通文件。
  const listed = await lstat(file);
  // 目录、管道、套接字和末端符号链接一律拒绝。
  if (!listed.isFile() || listed.isSymbolicLink()) throw new RangeError('file');
  // 打开前先排除超过 12 MiB 的文件。
  if (listed.size > maxBytes) throw new RangeError('large');
  // 只读打开，不创建文件。后续任何检查失败都要关闭句柄。
  const handle = await open(file,'r');
  try {
    // 对打开后的同一对象复核身份与初始长度。
    const before = await handle.stat();
    // 打开过程中目标若发生替换，不能用新对象继续。
    if (!before.isFile() || before.ino !== listed.ino || before.dev !== listed.dev) throw new RangeError('file');
    // 分配缓冲区前再次检查大小，避免文件刚刚增长。
    if (before.size > maxBytes) throw new RangeError('large');
    // 多留一个字节用于识别读取过程中增长的文件。
    const bytes = Buffer.alloc(before.size + 1);
    let n = 0;
    // 每轮只读取剩余容量，短读时继续，到达末尾或上限就结束。
    while (n < bytes.length) {
      // 允许普通文件出现短读，直到末尾或达到预定上限。
      const part = await handle.read(bytes,n,bytes.length-n,null);
      // 返回零字节代表没有更多内容。
      if (!part.bytesRead) break;
      n += part.bytesRead;
    }
    // 发现文件变化不把两份不同时间的结果拼到一起。
    const after = await handle.stat();
    // 字节数或修改时间对不上时整批失败，不返回部分统计。
    if (n !== before.size || after.size !== n || after.mtimeMs !== before.mtimeMs) throw new RangeError('file');
    // 按严格 UTF-8 读取，拒绝猜测编码后替换乱码。
    try {
      // 文件开头正常 UTF-8 字节顺序标记由解码器处理。
      return new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n));
    } catch {
      // 解码异常只返回可操作的编码提示。
      throw new RangeError('utf8');
    }
  } finally {
    // 正常和异常情况都释放只读文件句柄。
    await handle.close();
  }
}

// 只产生固定 JSON 摘要，一次最多 100 条待复核记录，不显示编号、列名或路径。
async function main() {
  // 必须具备支持这些标准接口的 Node 版本。
  if (Number(process.versions.node.split('.')[0]) < 20) throw new RangeError('node');
  const opts = argumentsFor(process.argv.slice(2));
  // 帮助页不产生任何文件或读取操作。
  if (opts.help) {
    console.log(usage);
    return;
  }
  // 示例只使用内置字符串，真实文件仅由指定参数确定。
  const text = opts.demo ? sample : await readColumn(opts.filename);
  const result = inspect(text,opts);
  console.log(JSON.stringify({schema:1,demo:opts.demo,...result}));
  // 自动化检查可选择非零返回码，区分发现风险与无法读取。
  if (opts.fail && result.needsReview) process.exitCode = 2;
}

// 常规系统错误统称文件不可读，底层异常不得未经处理进入日志。
main().catch(err=>{
  // 只输出经过允许清单筛选的固定错误码。
  const error = err instanceof RangeError && errors.has(err.message) ? err.message : 'file';
  console.error(JSON.stringify({schema:1,error}));
  process.exitCode = 1;
});
