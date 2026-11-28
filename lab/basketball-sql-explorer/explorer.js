const examples = [
  ['All five champions', 'SELECT lists the available records.', 'SELECT * FROM championship_teams ORDER BY year;'],
  ['Find the Celtics', 'WHERE selects one team.', "SELECT * FROM championship_teams WHERE team_name = '2024 Celtics';"],
  ['Rank by wins', 'ORDER BY compares regular-season win totals. Season lengths differ.', 'SELECT team_name, wins, losses FROM championship_teams ORDER BY wins DESC;'],
  ['Win percentage', 'A calculated field normalizes by games played.', 'SELECT team_name, year, wins, losses, ROUND(100.0 * wins / (wins + losses), 1) AS win_pct FROM championship_teams ORDER BY win_pct DESC, year DESC;'],
  ['Aggregate records', 'COUNT, SUM and AVG summarize only these five champions.', 'SELECT COUNT(*) AS teams, SUM(wins) AS wins, SUM(losses) AS losses, ROUND(AVG(wins), 1) AS mean_wins FROM championship_teams;'],
  ['Group season lengths', 'GROUP BY shows the different numbers of regular-season games.', 'SELECT wins + losses AS games, COUNT(*) AS teams FROM championship_teams GROUP BY games ORDER BY games;'],
];
const form = document.getElementById('sql-form');
const editor = document.getElementById('query');
const choice = document.getElementById('example');
const explanation = document.getElementById('example-explanation');
const status = document.getElementById('sql-status');
const errorBox = document.getElementById('sql-error');
const runButton = document.getElementById('run-query');
const resetButton = document.getElementById('reset-query');
const exportButton = document.getElementById('export-csv');
const output = document.getElementById('query-results');
let worker;
let timer;
let pendingQuery;
let result;
let generation = 0;

for (const [title] of examples) choice.add(new Option(title));
choice.selectedIndex = 3;
function loadExample() {
  const [, description, sql] = examples[choice.selectedIndex];
  editor.value = sql;
  explanation.textContent = description;
}
loadExample();
choice.addEventListener('change', () => {
  loadExample();
  status.textContent = 'Example loaded. Run Query to calculate results.';
});
editor.addEventListener('input', () => { status.textContent = 'Query edited. Results reflect the last successful execution.'; });

function stop() {
  clearTimeout(timer);
  worker?.terminate();
  worker = undefined;
}

function fail(message) {
  stop();
  pendingQuery = undefined;
  runButton.removeAttribute('aria-disabled');  runButton.disabled = false;
  errorBox.textContent = message;
  status.textContent = 'Query stopped. Reset or run a corrected query.';
}

function render(data) {
  result = data;
  output.replaceChildren();
  const table = document.createElement('table');
  table.className = 'case-table';
  const caption = table.createCaption();
  caption.textContent = 'SQL query results';
  const head = table.createTHead().insertRow();
  for (const name of data.columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = name;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const row of data.rows) {
    const tr = body.insertRow();
    for (const value of row) tr.insertCell().textContent = value === null ? 'NULL' : String(value);
  }
  output.append(table);
  status.textContent = data.rows.length + ' row(s) · ' + data.milliseconds.toFixed(1) + ' ms execution'
    + (data.limited ? ' · Output limit reached; showing a partial result.' : '')
    + (data.shortened ? ' · Long text or binary cells shortened.' : '');
  if (!data.rows.length) status.textContent += ' · Query returned no rows.';
  exportButton.disabled = !data.rows.length;
}

function start(sql) {
  stop();
  const current = ++generation;
  pendingQuery = sql;
  errorBox.textContent = '';
  runButton.disabled = !sql;
  if (sql) runButton.setAttribute('aria-disabled', 'true');
  else runButton.removeAttribute('aria-disabled');
  exportButton.disabled = true;
  result = undefined;
  output.replaceChildren();
  status.textContent = sql ? 'Preparing a fresh database…' : 'Initializing SQL.js…';
  try {
    if (!window.Worker || !window.WebAssembly) throw new Error('This browser needs Web Workers and WebAssembly. The static sample and Python source remain available below.');
    worker = new Worker('./worker.js');
    timer = setTimeout(() => fail('Initialization timed out. Reset to retry loading the local assets.'), 15000);
    worker.onerror = event => {
      event.preventDefault();
  if (worker) return;
      if (current === generation) fail('The SQL worker could not start or ran out of resources. Reset to retry.');
    };
    worker.onmessage = event => {
      if (current !== generation) return;
      const data = event.data;
      if (data.type === 'ready') {
        clearTimeout(timer);
        if (pendingQuery) {
          status.textContent = 'Executing query…';
          timer = setTimeout(() => fail('Execution timed out after 2 seconds. The worker was discarded. Try a smaller query.'), 2000);
          worker.postMessage({ sql: pendingQuery });
        } else {
          stop();
          status.textContent = 'SQL.js ready. Choose an example or edit SQL, then Run Query.';
          runButton.removeAttribute('aria-disabled');          runButton.disabled = false;
        }
      } else if (data.type === 'result') {
        stop();
        pendingQuery = undefined;
        render(data);
        runButton.removeAttribute('aria-disabled');        runButton.disabled = false;
      } else if (data.type === 'error') {
        fail(data.message + ' Use one SELECT or WITH query; writes and PRAGMAs are unavailable.');
      }
    };
  } catch (error) { fail(error.message); }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (worker) return;
  if (!editor.value.trim()) { errorBox.textContent = 'Enter a SQL query.'; return; }
  start(editor.value);
});
resetButton.addEventListener('click', () => {
  choice.selectedIndex = 3;
  loadExample();
  start();
  editor.focus();
});
function csvCell(value) {
  let text = value === null ? '' : String(value);
  if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
exportButton.addEventListener('click', () => {
  if (!result) return;
  const csv = [result.columns, ...result.rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'basketball-query-results.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.getElementById('sql-script-note').hidden = true;
resetButton.disabled = false;
start();
