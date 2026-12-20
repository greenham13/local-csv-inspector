const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCsv, filterRows } = require('./app.js');

test('parses quoted commas, escaped quotes, and CRLF inside and between records', () => {
  assert.deepEqual(
    parseCsv('\uFEFF"Project, name",Note\r\nDocs,"Use ""Quick start"", then\r\ncheck links"\r\nShop,Ready\r\n'),
    { header: ['Project, name', 'Note'], rows: [['Docs', 'Use "Quick start", then\r\ncheck links'], ['Shop', 'Ready']] },
  );
});

test('accepts LF and CR, skips blank lines, and keeps real empty fields', () => {
  assert.deepEqual(parseCsv('\nA,B,C\r\r left,,\n,,\r\n'), {
    header: ['A', 'B', 'C'],
    rows: [[' left', '', ''], ['', '', '']],
  });
  assert.deepEqual(parseCsv('Name\n""'), { header: ['Name'], rows: [['']] });
});

test('accepts a header without data and rejects an empty document with a useful error', () => {
  assert.deepEqual(parseCsv('Project,Count'), { header: ['Project', 'Count'], rows: [] });
  assert.throws(() => parseCsv('\uFEFF\r\n\n'), /empty.*header row/i);
});

test('keeps markup-like text literal in both header and data', () => {
  const heading = '<b>Project</b>';
  const cell = '<script>not code</script> & text';
  assert.deepEqual(parseCsv(`${heading}\n${cell}`), { header: [heading], rows: [[cell]] });
});

test('reports an unclosed quote at the line where it starts', () => {
  assert.throws(() => parseCsv('a,b\r\nvalue,"x\r\ny'), /Line 2: quoted field is not closed/);
});

test('rejects quotes in bare fields and stray text after a closing quote', () => {
  assert.throws(() => parseCsv('a\nx"z'), /Line 2: a quote must start a field/);
  assert.throws(() => parseCsv('a\n"x\ny"z'), /Line 3: expected a comma or line break/);
});

test('rejects ragged rows and gives the physical start line after a multiline field', () => {
  assert.throws(() => parseCsv('a,b\r\n"left\r\nright",ok\r\nextra,here,now'), /Line 4: found 3 fields; the header has 2/);
  assert.throws(() => parseCsv('a,b\r\n"left\r\nright"'), /Line 2: found 1 fields; the header has 2/);
});

test('accepts exactly 1 MiB and rejects oversized ASCII and multibyte text', () => {
  const limit = 1024 * 1024;
  const ascii = 'x'.repeat(limit);
  const utf8 = 'é'.repeat(limit / 2);
  assert.equal(parseCsv(ascii).header[0], ascii);
  assert.equal(parseCsv(utf8).header[0], utf8);
  assert.throws(() => parseCsv(ascii + 'x'), /over 1 MiB/);
  assert.throws(() => parseCsv(utf8 + 'x'), /over 1 MiB/);
});

test('accepts exactly 5,000 data rows after the header and rejects the next row', () => {
  const text = 'Header\r\n' + 'one\r\n\r\n'.repeat(4_999) + 'last';
  const data = parseCsv(text);
  assert.equal(data.rows.length, 5_000);
  assert.deepEqual(data.rows.at(-1), ['last']);
  assert.throws(() => parseCsv(`${text}\r\none more`), /more than 5,000 data rows/);
});

test('accepts 64 columns and rejects wider headers or rows', () => {
  const line = Array.from({ length: 64 }, (_, i) => String(i)).join(',');
  assert.equal(parseCsv(line + '\n' + line).rows[0].length, 64);
  assert.throws(() => parseCsv(`${line},too wide`), /Line 1:.*more than 64 columns/);
  assert.throws(() => parseCsv(`${line}\n${line},too wide`), /Line 2:.*more than 64 columns/);
});

test('filters literally and without case across any individual cell, preserving row order', () => {
  const rows = [['Docs', 'Fix (QA)'], ['shop', 'Ready'], ['Help', 'Other (qa)']];
  assert.deepEqual(filterRows(rows, ' (Qa) '), [rows[0], rows[2]]);
  assert.deepEqual(filterRows(rows, 'SHOP'), [rows[1]]);
  assert.deepEqual(filterRows(rows, '   '), rows);
  assert.deepEqual(filterRows(rows, '.*'), []);
  assert.deepEqual(filterRows(rows, 'shopReady'), []);
  assert.deepEqual(rows, [['Docs', 'Fix (QA)'], ['shop', 'Ready'], ['Help', 'Other (qa)']]);
});
