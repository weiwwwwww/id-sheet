# ID Sheet · 编号保真与回传核对

**两笔订单，怎么撞号了？** [打开七行示例](https://weiwwwwww.github.io/id-sheet/collision/zh/)直接看结果。也可[让本机助手检查一列](#本机技能)，只报记录号，不回显订单号。两种演示都不用真实订单。

<a href="https://weiwwwwww.github.io/id-sheet/collision/zh/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/ids-static.png">
    <img src="assets/ids.gif" alt="模拟按数值导入时，000421 和 421 都可能变成 421。把原始数据按文本存入工作簿可以保留两个编号。">
  </picture>
</a>

[导入前检查一列编号](https://weiwwwwww.github.io/id-sheet/collision/zh/) · [CSV 转文本表](https://weiwwwwww.github.io/id-sheet/#zh) · [查看回传变化](https://weiwwwwww.github.io/id-sheet/#zh/compare) · [English](README.md)

把 CSV 转成 Excel，保留编号开头的 0、超过 15 位的数字和 `03-04` 这样的货号。收到回传的 XLSX、CSV 或 TSV，直接按记录号核对。即使对方打乱了行序，也能找出变过的编号。

## 导入前查出可能变得相同的编号

[打开 7 行示例](https://weiwwwwww.github.io/id-sheet/collision/zh/)。前两行的 `000421` 和 `421` 可能都变成 `421`。第 3、4 行的两个 18 位编号只差末三位，按数值导入后也可能完全相同。第 5、6 行在原表里就一样，单独标为「原值重复」。

复制不带表头的一列，粘贴后点 **检查这一列**。粘贴的第一行是第 1 行，空行也占行号。

| 想做什么 | 选择哪个按钮 | 得到什么 |
| --- | --- | --- |
| 请同事核对有疑问的行 | **导出行号** | CSV 只含全部需核对行的行号、组号和原因标记，不含原编号或模拟值。没有需核对行时，这个按钮不可用。 |
| 自己留一份能用 Excel 打开的原始列 | **把原编号存成 Excel**，再确认下载 | XLSX 的 A1 是表头，从 A2 起按原顺序存为文本。重复、空白和未模拟的行都保留。 |

共享屏幕时可勾选 **隐藏编号**，同时遮住输入和结果，禁止下载原值表。工作簿会把 `=1+1` 等形似公式的内容存为文字。任一行超过 32,767 个 UTF-16 单元或含不支持的字符时，会指出行号并停止保存。

这里只模拟一种[常见的 Excel 数据转换](https://support.microsoft.com/zh-cn/excel/data-import-and-analysis-options-in-excel)。按数字导入时，去掉多余的前导零，第 15 位有效数字之后的位数变成零。不同设置会影响实际结果。每行仅检查 1 到 64 位半角数字，其他格式需人工核实。上限为 5 万行、200 万个 UTF-16 单元。请保留原文件，已经丢失的位数无法从结果推算回来。

可以下载[单列检查中文版](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-check-zh.html)、[单列检查英文版](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-check.html)和[表格转换与回传核对工具](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-sheet.html)。每个 HTML 文件都能单独打开，断网也可用。

![核对示例，展示丢失前导零、疑似精度丢失、缺少记录和新增记录](assets/preview-zh.png)

## 看出 18 位编号哪里变了

[打开回传核对示例](https://weiwwwwww.github.io/id-sheet/#zh/compare)。R-01 丢了开头三个零。R-02 仍是 18 位，但末三位从 `957` 变成了 `000`。预览会标出相同开头和结尾之间的差异段，多处改动可能合并在同一个高亮区。复制编号和下载核对表都保留原文。

## 先试一遍

1. 打开示例，点 **下载 Excel**。打开文件后，B2 还是 `000421`，B3 保留了 18 位数字，B8 显示原文 `=1+1`。
2. 切到 **核对回传编号**。示例已打乱顺序。你会看到 4 组需要核对的记录，分别是丢了前导零、疑似精度丢失、少了一行、多了一行。
3. 点 **下载核对表**。第一张工作表列出差异、原表行号与回传行号，后两张是所选表格的文本副本。

换成自己的数据时，可选文件、拖入文件，或粘贴带表头的文本。核对两份表格时，需要选两列不同的信息。

| 选择项 | 适合用什么 | 举例 |
| --- | --- | --- |
| 用哪列对齐行 | 始终不变的唯一记录号 | 订单行号 R-01 |
| 核对哪列编号 | 担心被改动的编号 | 快递单号 `000421` |

**所有列都按文本保存**，包括金额和日期。需要求和时，再单独转换金额列。[微软说明了 Excel 对前导零和长数字的处理](https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers)。已经丢失的位数无法推算回来，请留好原始导出文件。

## 对方回传了 Excel，怎么查

1. 点 **核对回传编号**，左边选原表，右边选对方发回的文件，分别确认工作表。两张表在同一个文件里时，左边打开一次，选好原表，再点 **用另一页作回传表**。
2. 确认两边的列。想先演练，可把刚才下载的示例核对表放到左边，选第二页 **原表**，把第三页 **回传表** 作为回传。你会再次得到 4 组差异。
3. 看到数字提示时，核对原始记录。比如单元格显示为 `000123`，内部可能只存了 `123`。工具按实际存储值核对，日期也可能显示为序列号。编号存成数字或日期时，哪怕两边的值相同，报告也会标明是哪边需要核对。

网页版支持未加密的常规 XLSX（过渡版 XML），压缩文件需使用支持原始 DEFLATE 解压的新版浏览器。只列出可见的普通工作表。所选页含公式、错误值、合并单元格或隐藏行列时会暂停读取，公式有缓存结果也一样。可以另建一页，只粘贴需要的值。暂不支持 XLS、XLSB、XLSM 和严格版 XML。导出文件不保留格式及其他工作表，原文件不变。

## 数据与格式

- 网页在本机处理表格，不上传数据，不引入第三方脚本，不记录使用情况。下载的 HTML 可断网使用。点“清空”清掉页面里的表格，已下载的文件由你保留。
- Excel 表格按单元格位置对齐，保留中间的空行和原始行号。夹在记录间的空行也要核对。表尾只有格式的空白格会忽略。分享前请检查两张表的全部内容。剪贴板可能已改变数字或换行。
- 导出使用文本单元格，不写公式、宏或外链。首尾空格、引号和字段内换行均保留。高亮只为提醒，不对原始值作猜测性修复。
- 默认尝试 UTF-8，并识别带字节序标记的 UTF-16 LE/BE。也可手动选择 GB18030、Big5、Shift_JIS、Windows-1252 等编码。遇到乱码，先核对编码。
- 支持逗号、制表符、分号和竖线。自动模式参考前 24 条记录。请确认分隔符和列数是否正确。引号里的多行文本算一条记录，表头是第 1 行。

## 怎么判定差异

记录号逐字匹配，大小写、前后空格不同均可能产生缺少或新增记录。两表列名不同时，请分别选列。重复记录号按一组计数，每条记录单列一行，避免凭顺序配错。空记录号逐条保留，空编号也要核对。工具只标记可疑变化，不能单凭结果判定变化原因。

每份输入在磁盘上和转成 UTF-8 后均不超过 12 MiB，最多 5 万条数据、512 列、15 万个单元格。每格最多 32,767 个 UTF-16 单元。合并导出上限为 36 万格、2,600 万个 UTF-16 单元。XLSX 压缩包最多 1,024 项，解压后单项不超过 20 MiB，合计不超过 48 MiB，共享字符串最多 25 万条。分批时让同一个记录号留在同一批。

## 本机技能

[下载 ID Sheet Check](https://weiwwwwww.github.io/id-sheet/id-sheet-check.zip) · [查看完整指令和脚本](skills/id-sheet-check/)

解压后把完整的 `id-sheet-check` 文件夹放进你使用的客户端支持的本地技能目录。启用后可以说“先用示例试一下，把导入后可能撞号的行和原本就重复的行分开说，别显示编号”。也可以在仓库根目录直接运行以下命令，只需要 Node.js 20 或更高版本。

```sh
# 用七行虚构数据验证，不读取任何文件。
node skills/id-sheet-check/scripts/check.mjs --demo
# 检查带表头 CSV 的第 2 列，文件名可含空格。
node skills/id-sheet-check/scripts/check.mjs --file "orders.csv" --format csv --column 2 --header yes
```

示例有两组可能撞号，分别在第 1、2 行和第 3、4 行。第 5、6 行本来就重复，第 7 行需要人工核对。请先保留原始文件，不能凭这份结果删行。

单列纯文本选 `--format lines`，不含表头。CSV 和 TSV 要指定从 1 开始的列号，并用 `--header yes` 或 `--header no` 明确有无表头。记录号包含表头，引号内的换行仍属同一条记录。只支持 UTF-8，文件上限 12 MiB，最多 5 万条数据、512 列、15 万个单元格，选定列上限 200 万个 UTF-16 单元。

统计覆盖整列，默认只显示前 20 条待查记录。`nextOffset` 有数值时，在同一份未变更文件上用 `--offset` 加该值继续查看。加 `--fail-on-risk` 后，存在待查行或空白时返回 2，输入错误返回 1。脚本只读指定文件，不联网、不写盘，输出不含原编号、转换值、标题或文件路径。使用助手前仍要核对宿主的资料处理设置。

## 命令行

命令行读取分隔文本，读取 XLSX 请用网页版。使用带完整 ICU 的 Node.js 20 或更高版本。运行、构建和基础测试不需要安装依赖。

```sh
# 用内置示例生成中文页签的工作簿。
node cli.mjs --sample --zh -o sample.xlsx
# 模拟一份回传表，按第 1 列对齐并检查第 2 列。
node cli.mjs --sample --demo-return --key 1 --id 2 --zh -o review.xlsx
# 将指定编码的逗号分隔文件另存为全列文本表。
node cli.mjs input.csv --encoding gb18030 --sep comma -o ids.xlsx
# 对照两张列顺序不同的表格，有差异时返回非零退出码。
node cli.mjs input.csv --compare reply.tsv --key 1 --id 2 --return-key 3 --return-id 1 --fail-on-change
# 查看所有支持的命令行选项。
node cli.mjs --help
```

列号从 1 开始。省略 `-o` 只输出不含单元格内容的 JSON 汇总，指定新文件名才会导出，已有文件不会被覆盖。退出码 0 表示成功，1 表示错误，启用 `--fail-on-change` 后发现待核对记录时返回 2。

仓库的 `package.json` 将版本设为 1.3.0，保留不发布到 npm 的设置，要求 Node.js 20 或更新版本。构建命令 `npm run build` 依次生成原有表格页面 `docs/index.html` 和 `docs/collision/` 下的中英文单列检查页。`npm test` 会检查表格读写、回传对齐、命令行、高亮和单列导入风险，新增的 `test/text-column.test.mjs` 还核对原文保留、公式形状的文字、非法单元格及五万行边界。压缩工作簿用例使用原始 DEFLATE 解压，建议用 Node 24 跑测试。可选浏览器测试见 [英文说明](README.md#build-and-test)。

`npm test` 还会运行 `test/agent.test.mjs`，核对独立技能与网页的判断一致、记录号准确、分页完整、日志不含原值。打包或校验独立技能时可以使用 Python 3.10 以上的标准库，运行 `python tools/skill_zip.py` 只做核验，增加 `--write` 才会重建 ZIP。独立技能内的 `scripts/rules.mjs` 须与 `collision/rules.mjs` 保持一致。

反馈问题时，请用几行虚构数据复现，并说明编码、分隔符和预期结果。请勿附上真实订单或个人资料。
