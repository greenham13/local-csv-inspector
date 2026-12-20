(() => {
  'use strict';

  const MAX_BYTES = 1024 * 1024;
  const MAX_ROWS = 5_000;
  const MAX_COLUMNS = 64;
  const SIZE_ERROR = 'CSV is over 1 MiB. Use a smaller file or paste fewer rows.';
  const PAGE_SIZE = 50;
  const SAMPLE = [
    'Project,Open tasks,Done tasks,Note',
    'Website,3,8,"Check the home page, footer, and form"',
    'Docs,2,5,"Review the ""Quick start"" page"',
    'Shop,0,12,Ready to share',
    'Support,4,9,"Sort new tickets',
    'Then check old replies"',
  ].join('\r\n');

  function fitsByteLimit(text) {
    return text.length <= MAX_BYTES && new TextEncoder().encode(text).length <= MAX_BYTES;
  }

  function parseCsv(text) {
    if (typeof text !== 'string') throw new TypeError('CSV input must be text.');
    if (!fitsByteLimit(text)) throw new Error(SIZE_ERROR);

    const records = [];
    let row = [];
    let field = '';
    let mode = 'plain';
    let line = 1;
    let recordLine = 1;
    let quoteLine = 1;

    function endField() {
      if (row.length === MAX_COLUMNS) {
        throw new Error(`Line ${recordLine}: CSV has more than ${MAX_COLUMNS} columns.`);
      }
      row.push(field);
      field = '';
      mode = 'plain';
    }

    function endRecord() {
      if (!row.length && field === '' && mode === 'plain') return;
      endField();
      const header = records[0];
      if (header && row.length !== header.length) {
        throw new Error(`Line ${recordLine}: found ${row.length} fields; the header has ${header.length}.`);
      }
      if (records.length > MAX_ROWS) throw new Error('CSV has more than 5,000 data rows.');
      records.push(row);
      row = [];
    }

    for (let index = text.charCodeAt(0) === 0xFEFF ? 1 : 0; index < text.length; index++) {
      const char = text[index];
      if (char === '\n' || char === '\r') {
        const crlf = char === '\r' && text[index + 1] === '\n';
        if (mode === 'quoted') {
          field += crlf ? '\r\n' : char;
        } else {
          endRecord();
          recordLine = line + 1;
        }
        if (crlf) index++;
        line++;
      } else if (mode === 'quoted') {
        if (char !== '"') {
          field += char;
        } else if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          mode = 'closed';
        }
      } else if (char === ',') {
        endField();
      } else if (mode === 'closed') {
        throw new Error(`Line ${line}: expected a comma or line break after the closing quote.`);
      } else if (char === '"') {
        if (field !== '') throw new Error(`Line ${line}: a quote must start a field, or be doubled inside quotes.`);
        mode = 'quoted';
        quoteLine = line;
      } else {
        field += char;
      }
    }

    if (mode === 'quoted') throw new Error(`Line ${quoteLine}: quoted field is not closed.`);
    endRecord();
    if (!records.length) throw new Error('CSV is empty. Add a header row first.');
    const [header, ...rows] = records;
    return { header, rows };
  }

  function filterRows(rows, query) {
    const needle = query.trim().toLowerCase();
    return needle === '' ? rows : rows.filter(row => row.some(cell => cell.toLowerCase().includes(needle)));
  }

  function start(doc) {
    const id = name => doc.getElementById(name);
    const form = id('csv-form');
    const input = id('csv-text');
    const fileInput = id('csv-file');
    const dropZone = id('drop-zone');
    const feedback = id('feedback');
    const results = id('results');
    const counts = id('counts');
    const filter = id('row-filter');
    const tableHead = id('table-head');
    const tableBody = id('table-body');
    const emptyRows = id('empty-rows');
    const pagination = id('pagination');
    const prev = id('previous-page');
    const next = id('next-page');
    const pageInfo = id('page-info');
    let rows = [];
    let matching = [];
    let page = 0;
    let readVersion = 0;

    function message(text, error = false) {
      feedback.textContent = text;
      feedback.classList.toggle('error', error);
    }

    function clearResults() {
      results.hidden = true;
      tableHead.replaceChildren();
      tableBody.replaceChildren();
      filter.value = '';
      rows = [];
      matching = [];
    }

    function appendCell(row, tag, value) {
      const cell = doc.createElement(tag);
      if (tag === 'th') cell.scope = 'col';
      if (value.length <= 500) {
        cell.textContent = value;
      } else {
        const details = doc.createElement('details');
        const summary = doc.createElement('summary');
        const preview = value.slice(0, 100).replace(/[\uD800-\uDBFF]$/, '').replace(/\s+/g, ' ');
        summary.textContent = `${preview}… (show full text)`;
        const full = doc.createElement('pre');
        full.textContent = value;
        full.tabIndex = 0;
        details.append(summary, full);
        cell.append(details);
      }
      row.append(cell);
    }

    function renderPage() {
      const offset = page * PAGE_SIZE;
      const body = doc.createDocumentFragment();
      for (const values of matching.slice(offset, offset + PAGE_SIZE)) {
        const row = doc.createElement('tr');
        for (const value of values) appendCell(row, 'td', value);
        body.append(row);
      }
      tableBody.replaceChildren(body);
      const pages = Math.ceil(matching.length / PAGE_SIZE);
      pagination.hidden = pages <= 1;
      pageInfo.textContent = pages > 1 ? `Page ${page + 1} of ${pages}` : '';
      prev.setAttribute('aria-disabled', String(page === 0));
      next.setAttribute('aria-disabled', String(page + 1 >= pages));
      emptyRows.hidden = matching.length !== 0;
      emptyRows.textContent = rows.length ? 'No rows match your filter.' : 'The CSV has a header but no data rows.';
    }

    function renderFilter() {
      matching = filterRows(rows, filter.value);
      page = 0;
      counts.textContent = `${matching.length.toLocaleString('en-US')} of ${rows.length.toLocaleString('en-US')} rows`;
      renderPage();
    }

    function inspect(text, label) {
      clearResults();
      let parsed;
      try {
        parsed = parseCsv(text);
      } catch (error) {
        message(error.message, true);
        return;
      }
      rows = parsed.rows;
      const heading = doc.createElement('tr');
      for (const value of parsed.header) appendCell(heading, 'th', value);
      tableHead.append(heading);
      results.hidden = false;
      renderFilter();
      message(`Loaded ${label}. ${parsed.header.length} ${parsed.header.length === 1 ? 'column' : 'columns'}.`);
    }

    async function loadFiles(files) {
      const version = ++readVersion;
      clearResults();
      if (files.length !== 1) {
        message('Choose or drop one local CSV file.', true);
        return;
      }
      const file = files[0];
      if (file.size > MAX_BYTES) {
        message(SIZE_ERROR, true);
        return;
      }
      message('Reading the local file…');
      let bytes;
      try {
        bytes = await file.arrayBuffer();
      } catch {
        if (version === readVersion) message('Could not read the file. Choose it again.', true);
        return;
      }
      if (version !== readVersion) return;
      let text;
      try {
        text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      } catch {
        message('The file is not valid UTF-8. Save it as UTF-8 CSV and try again.', true);
        return;
      }
      input.value = text;
      inspect(text, file.name);
    }

    form.addEventListener('submit', event => {
      event.preventDefault();
      readVersion++;
      inspect(input.value, 'the text');
    });
    input.addEventListener('input', () => {
      readVersion++;
      if (!results.hidden) clearResults();
      message('Text changed. Press Inspect CSV to check it.');
    });
    input.addEventListener('paste', event => {
      const pasted = event.clipboardData?.getData('text/plain');
      if (!pasted) return;
      const before = input.value.slice(0, input.selectionStart);
      const after = input.value.slice(input.selectionEnd);
      if (before.length + pasted.length + after.length > MAX_BYTES || !fitsByteLimit(before + pasted + after)) {
        event.preventDefault();
        message(SIZE_ERROR, true);
      }
    });
    id('load-sample').addEventListener('click', () => {
      readVersion++;
      input.value = SAMPLE;
      inspect(SAMPLE, 'the sample');
    });
    fileInput.addEventListener('change', () => {
      if (!fileInput.files?.length) return;
      loadFiles(fileInput.files);
      fileInput.value = '';
    });

    function hasFile(event) {
      return Array.from(event.dataTransfer?.types ?? []).includes('Files');
    }

    dropZone.addEventListener('dragover', event => {
      event.preventDefault();
      if (hasFile(event)) dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', event => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('dragging');
    });
    dropZone.addEventListener('drop', event => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      loadFiles(event.dataTransfer?.files ?? []);
    });
    // Prevent browser navigation when a file or link misses the drop zone.
    for (const type of ['dragover', 'drop']) {
      doc.addEventListener(type, event => {
        if (hasFile(event) || Array.from(event.dataTransfer?.types ?? []).includes('text/uri-list')) {
          event.preventDefault();
        }
      });
    }

    filter.addEventListener('input', renderFilter);
    prev.addEventListener('click', () => {
      if (page === 0) return;
      page--;
      renderPage();
    });
    next.addEventListener('click', () => {
      if ((page + 1) * PAGE_SIZE >= matching.length) return;
      page++;
      renderPage();
    });
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { parseCsv, filterRows };
  if (typeof document !== 'undefined') start(document);
})();
