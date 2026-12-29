# ID Sheet

**Will two orders turn into the same ID in Excel?** Try [seven sample rows](https://weiwwwwww.github.io/id-sheet/collision/) in your browser or [check one column with a local agent](#agent-skill). Neither demo needs your files.

<a href="https://weiwwwwww.github.io/id-sheet/collision/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="assets/ids-static.png">
    <img src="assets/ids.gif" alt="If imported as numbers, 000421 and 421 can both become 421. Exporting the source as text preserves both original IDs.">
  </picture>
</a>

[Check one column before import](https://weiwwwwww.github.io/id-sheet/collision/) · [Save CSV as text cells](https://weiwwwwww.github.io/id-sheet/) · [See changed digits](https://weiwwwwww.github.io/id-sheet/#en/compare) · [简体中文](README.zh-CN.md)

Keep `000421`, `03-04` and long tracking numbers intact when a CSV reaches Excel. **Check returned IDs** compares XLSX, CSV and TSV files by key, even after the rows move.

## Which IDs could turn into the same number?

[Try the seven sample rows](https://weiwwwwww.github.io/id-sheet/collision/). Rows 1 and 2 contain `000421` and `421`. Rows 3 and 4 have different 18-digit IDs with the same first 15 digits. Converting those cells to numbers could leave only two distinct values across four rows. The repeated ID on rows 5 and 6 was already the same in the source.

Paste one column without a heading and select **Check this column**. Line 1 is the first pasted line. Blank lines count toward row positions.

| What you need | Choose | File contents |
| --- | --- | --- |
| Ask a colleague to check a few rows | **Row report** | A CSV of all flagged row numbers, groups and reasons, with no original or simulated IDs. Available when at least one row is flagged. |
| Keep the full column for yourself | **Save original IDs to Excel** and confirm | An XLSX with a heading in A1 and the original text from A2 onward, including repeats, blanks and unmodeled rows. |

**Hide IDs** covers the input and results and blocks the original workbook download. The workbook keeps formula-like text literal. If a cell exceeds 32,767 UTF-16 units or contains unsupported characters, the page identifies the row and stops before saving anything.

The preview models one [Excel conversion rule](https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers) by removing leading zeros and replacing digits after the first 15 significant ones with zeros. It handles 1–64 ASCII digits per line, up to 50,000 lines and 2 million UTF-16 units. Check other formats manually. Your import options matter. Keep the source file because a converted number cannot tell you which original it came from.

For offline use, download [the one-column checker](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-check.html), [the Chinese version](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-check-zh.html) or [the table converter and return checker](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-sheet.html). Each HTML file works on its own.

![ID Sheet highlights leading zeros, long numbers and date-like identifiers in the bundled example](assets/preview-en.png)

## Find the change in a long ID

[Open the return check](https://weiwwwwww.github.io/id-sheet/#en/compare). In R-01 the leading zeros disappeared. R-02 still has 18 digits, but the last three went from `957` to `000`. The preview highlights the span between the common start and end of each matched pair. Separate edits inside one value can share one highlight. Highlighting only affects the screen. Copying a cell preserves its original text.

## Try it with zero setup

1. Open the demo and select **Download XLSX**. In the saved workbook, cell B2 reads `000421`, B3 has all 18 digits and B8 shows the literal text `=1+1`.
2. Switch to **Check returned IDs**. The sample return has shuffled rows, one stripped zero prefix, a possible loss of precision, one missing row and one addition.
3. Download the review. The first tab lists the four exceptions with source and return row numbers. The next two tabs hold text copies of both selected tables.

For your own data, drop a CSV, TSV or XLSX on the input panel or paste delimited text with a header. For a comparison, load both tables and check the two column selectors in each. Use a stable, unique key **different from the ID being checked**. For example, align by order line and compare tracking numbers.

| Row key | Sent | Returned | Finding |
| --- | --- | --- | --- |
| R-01 | `000421` | `421` | Leading zero lost |
| R-05 | `000087` | `000087` | Matches |
| R-06 | `008900` | absent | Missing on return |

Every column is written as text, including dates and amounts. This is useful for lists and handoffs. If you need calculations, convert only the intended numeric columns later. [Microsoft describes Excel's automatic conversions and 15-digit precision limit](https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers). **Already discarded digits cannot be reconstructed.** Keep your original export.

## A supplier sent back an Excel workbook

1. Choose **Check returned IDs**. Put the original on the left and the returned XLSX on the right. Choose the relevant worksheet for each file. If both tables are in one workbook, open it on the left and select **Use another tab as return**.
2. Check the column selections. The two tables can use different column orders. To rehearse with synthetic data, load the three-tab review from the example on the left, select **Source** and use **Returned** on the right. You should see the same four findings.
3. Review numeric warnings. An Excel cell displaying `000123` may store only `123`. The reader compares stored values, including date serials. An ID stored as a number or date goes to review even when the values agree. The finding tells you which side to check. Look up the original text before correcting anything.

The browser reads standard, unencrypted Transitional XLSX files. It uses the browser's built-in raw DEFLATE decoder for compressed workbooks. It lists visible worksheets and skips other tabs. On the chosen tab, formulas (even with cached results), error cells, hidden rows or columns and merged cells stop import. Copy only the values you intend to share to a clean worksheet if needed. XLS, XLSB, XLSM and Strict XML workbooks are unsupported. Styles, number formats and other tabs are omitted in the new file. The original file stays untouched.

## What happens to the files?

- A single standalone page handles the data locally. No app server, third-party scripts, telemetry or persistent table storage. To work offline, save the HTML release and open it in a current browser.
- The writer uses literal text cells, no formulas, macros or external links. Leading spaces, embedded line breaks and quote characters in the fields are retained. A clipboard or earlier export may already have changed the input.
- Choose the actual encoding if the preview looks wrong. UTF-8 is the default. A BOM also enables UTF-16 LE/BE detection. Manual choices include GB18030, Big5, Shift_JIS and Windows-1252.
- Check the detected separator. Comma, tab, semicolon and pipe are supported. Automatic detection samples up to 24 records. Quoted multiline fields count as one record. The header is record 1.
- On a worksheet, cell addresses preserve gaps and Excel row numbers. Blank rows between records require review. Empty trailing formatting is ignored. Check the entire selected table before sharing a review.

## Agent skill

[Download ID Sheet Check](https://weiwwwwww.github.io/id-sheet/id-sheet-check.zip) · [Read the instructions and audit the code](skills/id-sheet-check/) · [Run the example in Chinese](https://weiwwwwww.github.io/id-sheet/collision/zh/)

Ask “Before I import my orders, which record numbers need checking? Leave the IDs out of the answer.” Unzip the folder into a local skill directory supported by your client. Alternatively, run the script directly from this repository with Node.js 20+. No package installation or account is needed for the script.

```sh
# 内置的七行示例只返回组号、位置和原因。
node skills/id-sheet-check/scripts/check.mjs --demo
# 只检查 CSV 中带表头的第二列，不输出订单号。
node skills/id-sheet-check/scripts/check.mjs --file "orders.csv" --format csv --column 2 --header yes
```

The sample returns **2 possible collisions** on records 1–2 and 3–4, a pre-existing repeat on 5–6 and a manual check on 7. A flagged pair is a reason to preserve both originals. Never delete rows just because their numeric previews match.

Use a UTF-8 list without a heading (`--format lines`) or a rectangular CSV/TSV with an explicit 1-based column and `--header yes` or `no`. Record numbers include the header. Totals cover the full column. A non-null `nextOffset` means there are more review records. Use it with `--offset` on the same file. `--fail-on-risk` returns 2 for a completed run with review items, including blanks. An input error returns 1.

The checker reads one designated file and makes no writes or network calls. It omits IDs, transformed values, headers and paths from its JSON. Your agent's own privacy settings still matter. For XLSX or comparing two files, use the browser tools above.

## CLI

The CLI accepts delimited text. Use the browser for XLSX input. Node.js 20+ with full ICU. No install or package dependencies for the CLI, build or core tests.

```sh
# 用内置数据生成文本工作簿，不需要真实订单。
node cli.mjs --sample -o sample.xlsx
# 用模拟回传表生成核对报告，第 1 列对齐，第 2 列核对。
node cli.mjs --sample --demo-return --key 1 --id 2 -o review.xlsx
# 指定源文件编码和分隔符，将编号按纯文本写入。
node cli.mjs input.csv --encoding gb18030 --sep comma -o ids.xlsx
# 核对列顺序不同的原表与回传表，有变化时返回非零退出码。
node cli.mjs input.csv --compare reply.tsv --key 1 --id 2 --return-key 3 --return-id 1 --fail-on-change
# 查看完整的参数和选项。
node cli.mjs --help
```

Column numbers start at 1. Without `-o`, the CLI prints a JSON summary without cell values. It refuses to overwrite existing files. Exit status is `0` for success, `1` for errors and `2` when `--fail-on-change` is enabled and the comparison needs review. Add `--zh` for Chinese worksheet names and review labels.

## Matching rules and bounds

- Keys are exact strings. Differences in case or outer whitespace can create missing and added groups. Choose the mapping explicitly if the headers differ.
- Duplicate keys count as one review group per key. Each occurrence is listed on its own line to prevent false pairings. Blank keys and empty IDs need review. A match requires two identical, non-empty text IDs.
- Highlights and precision warnings are heuristics. A highlighted cell can have several reasons. The tool keeps the original strings.
- Each input is limited to 12 MiB on disk and when encoded as UTF-8, 50,000 data records, 512 columns, 150,000 cells and 32,767 UTF-16 code units per field. Combined output is limited to 360,000 cells and 26 million UTF-16 code units. XLSX limits also include 1,024 ZIP entries, 20 MiB per uncompressed part, 48 MiB total and 250,000 shared strings. Split larger jobs on key boundaries.

## Build and test

```sh
# 同时构建原有表格页和两种语言的单列检查页。
npm run build
# 运行表格读写、回传核对、命令行和编号合并风险测试。
npm test
```

Version 1.3.0 stays private to npm. Node 20+ runs the local scripts. The build script runs `node build.mjs` for the table tool and `node collision/build.mjs` for the two one-column HTML files in `docs/collision/`. The test script includes `test/collision.test.mjs` for row-only reports and exact duplicates and `test/text-column.test.mjs` for original text, literal formulas, invalid cells and 50,000-row workbooks.

`test/agent.test.mjs` compares the portable and browser rules, checks CSV and TSV against the table reader and verifies privacy, row numbering and pagination. To verify the optional agent download, run `python tools/skill_zip.py` with Python 3.10+. To rebuild that ZIP, add `--write`. Keep the copy of `collision/rules.mjs` inside the skill identical to the browser version.

The build writes `docs/index.html`. Use Node 24 for the compressed workbook tests, which exercise native `DecompressionStream('deflate-raw')`. For optional UI tests, make `playwright-core` available via Node module resolution or the `PW_CORE` environment variable, install the target browser separately and run both commands below with `chrome`, `msedge` or `webkit`. Both suites block external requests and use synthetic inputs.

```sh
# 在浏览器中核对分隔文本转换和下载。
node test/browser.mjs chrome
# 核对工作表读取及回传对比中的真实文件。
node test/workbook-browser.mjs chrome
```

For a problem report, share a tiny made-up example with the separator, encoding and expected behavior. Keep real orders and personal data private.
