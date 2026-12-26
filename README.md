# ID Sheet

[Open the demo](https://weiwwwwww.github.io/id-sheet/) · [Download one offline HTML file](https://github.com/weiwwwwww/id-sheet/releases/latest/download/id-sheet.html) · [简体中文](README.zh-CN.md)

Keep `000421`, `03-04` and long tracking numbers intact when a CSV reaches Excel. **Check returned IDs** spots changed identifiers even after the rows move.

![ID Sheet highlights leading zeros, long numbers and date-like identifiers in the bundled example](assets/preview-en.png)

## Try it with zero setup

1. Open the demo and select **Download XLSX**. In the saved workbook, cell B2 reads `000421`, B3 has all 18 digits and B8 shows the literal text `=1+1`.
2. Switch to **Check returned IDs**. The sample return has shuffled rows, one stripped zero prefix, a possible loss of precision, one missing row and one addition.
3. Download the review. The first tab lists the four exceptions with source and return row numbers. The next two tabs hold the complete input tables.

For your own data, choose a CSV or TSV, drop it on the input panel, or paste delimited text with a header. For a comparison, load both tables and check the two column selectors in each. Use a stable, unique key **different from the ID being checked**. For example, align by order line and compare tracking numbers.

| Row key | Sent | Returned | Finding |
| --- | --- | --- | --- |
| R-01 | `000421` | `421` | Leading zero lost |
| R-05 | `000087` | `000087` | Matches |
| R-06 | `008900` | absent | Missing on return |

Every column is written as text, including dates and amounts. This is useful for lists and handoffs. If you need calculations, convert only the intended numeric columns later. [Microsoft describes Excel's automatic conversions and 15-digit precision limit](https://support.microsoft.com/en-us/excel/keeping-leading-zeros-and-large-numbers). **Already discarded digits cannot be reconstructed.** Keep your original export.

## What happens to the files?

- A single standalone page handles the data locally. No app server, third-party scripts, telemetry or persistent table storage. To work offline, save the HTML release and open it in a current browser.
- The writer uses literal text cells, no formulas, macros or external links. Leading spaces, embedded line breaks and quote characters in the fields are retained. A clipboard or earlier export may already have changed the input.
- Choose the actual encoding if the preview looks wrong. UTF-8 is the default. A BOM also enables UTF-16 LE/BE detection. Manual choices include GB18030, Big5, Shift_JIS and Windows-1252.
- Check the detected separator. Comma, tab, semicolon and pipe are supported. Automatic detection samples up to 24 records. Quoted multiline fields count as one record. The header is record 1.
- Input is delimited text. To check a returned XLSX, first export its data sheet to CSV or TSV, or paste the displayed table. Check which digits remain in that export.

## CLI

Node.js 20+ with full ICU. No install or package dependencies for the CLI, build or core tests.

```sh
node cli.mjs --sample -o sample.xlsx
node cli.mjs --sample --demo-return --key 1 --id 2 -o review.xlsx
node cli.mjs input.csv --encoding gb18030 --sep comma -o ids.xlsx
node cli.mjs input.csv --compare reply.tsv --key 1 --id 2 --return-key 3 --return-id 1 --fail-on-change
node cli.mjs --help
```

Column numbers start at 1. Without `-o`, the CLI prints a JSON summary without cell values. It refuses to overwrite existing files. Exit status is `0` for success, `1` for errors and `2` when `--fail-on-change` is enabled and the comparison needs review. Add `--zh` for Chinese worksheet names and review labels.

## Matching rules and bounds

- Keys are exact strings. Differences in case or outer whitespace can create missing and added groups. Choose the mapping explicitly if the headers differ.
- Duplicate keys count as one review group per key. Each occurrence is listed on its own line to prevent false pairings. Blank keys and empty IDs need review. A match must have two identical, non-empty ID strings.
- Highlights and precision warnings are heuristics. A highlighted cell can have several reasons. The tool keeps the original strings.
- Each input is limited to 12 MiB on disk and when encoded as UTF-8, 50,000 data records, 512 columns, 150,000 cells and 32,767 UTF-16 code units per field. Combined output is limited to 360,000 cells and 26 million UTF-16 code units. Split larger jobs on key boundaries.

## Build and test

```sh
node build.mjs
npm test
```

The build writes `docs/index.html`. For optional UI tests, make `playwright-core` available via Node module resolution or the `PW_CORE` environment variable, install the target browser separately and run `node test/browser.mjs chrome`, `msedge` or `webkit`. The suite blocks external requests and uses synthetic inputs.

For a problem report, share a tiny made-up example with the separator, encoding and expected behavior. Keep real orders and personal data private.
