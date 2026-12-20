# Local CSV Inspector

Check a CSV export before importing it into another tool. Search across columns, inspect multiline cells and spot rows with the wrong field count. A browser is all you need. No server, packages or account required.

## Try it offline

1. Select **Code → Download ZIP** on GitHub and extract it. Open `index.html` in a current browser. Keep `styles.css` and `app.js` beside it.
2. Choose **Try sample**. Search for `support` in **Filter rows**. You should see one of four rows, with a note split across two lines.
3. Choose or drop one local file to open it immediately. You can also paste text and select **Inspect CSV**. After editing the text, select **Inspect CSV** again. Your original file stays unchanged.

![The four sample projects with task counts, a quoted note and a two-line note](sample.png)

Search ignores case and checks each cell separately. Results show 50 rows per page. Open long cells to read the full text. On narrow screens, focus the table with Tab and use the arrow keys to scroll sideways.

## Input rules

Use UTF-8, commas and a header row. Limits are 1 MiB, 5,000 data rows and 64 columns. Blank lines outside quotes are skipped. LF, CRLF and CR line endings work.

Wrap a field in double quotes if it contains commas or line breaks. Double each quote inside it.

```csv
Item,Count,Note
Pencils,12,"Blue, green and red"
Labels,4,"Marked ""fragile"""
```

Each row must have the same number of fields as the header. If one field is empty, keep its comma. For example, `Labels,4,` has three fields. A malformed row stops the import and shows a line number.

## Build your own version

Choose **Use this template → Create a new repository**. The parser and filter live in `app.js`. Run `node --test app.test.cjs` with Node.js 20 or newer to check changes. Then open the page offline and try the sample, a malformed row and a cell containing `<b>text</b>`. The angle brackets should remain visible.

Give your AI coding tool only the source and invented examples. Keep real exports outside the project folder. Try this prompt:

> Add a summary of empty cells per column for the filtered rows across all pages. Count an empty string as empty and keep zero as a value. Identify duplicate column names by position. Add Node tests for empty fields, duplicate headers and no matches. Keep the current input limits, keyboard controls and Content Security Policy. Use textContent for every label and value. Keep the app usable from a local file with no dependencies, network calls, storage, analytics or ads. Test with synthetic rows only.

## Privacy

This page reads the file you select in browser memory. It makes no network requests and writes no CSV data to browser storage. It displays markup and formulas as text. A spreadsheet may still run formulas if you copy them there. Only open code you trust and check which browser extensions can read the page.

**Optional commercial link.** If you publish a separate public guide for your version, [Rocket Sloth](https://rocketsloth.ai/connect) offers ad setup for that guide. Use a separate origin. Never put ads on the inspector, embed it in the guide or pass CSV data between them.

See [LICENSE](LICENSE) for reuse terms.
