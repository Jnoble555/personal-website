import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const app = '/lab/basketball-sql-explorer/';
const pythonRows = JSON.parse(execFileSync('python', ['-B', '-c', `
import csv, sqlite3, json
import importlib.util
spec = importlib.util.spec_from_file_location("sample", "projects/championship-dna/analyze.py")
sample = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sample)
rows = list(csv.DictReader(sample.DATA.open()))
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE championship_teams (team_name TEXT NOT NULL, year INTEGER NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL)")
db.executemany("INSERT INTO championship_teams VALUES (?, ?, ?, ?)", [(r["team_name"],int(r["year"]),int(r["wins"]),int(r["losses"])) for r in rows])
print(json.dumps(db.execute(sample.QUERY).fetchall()))
`], { encoding: 'utf8' }));

async function run(page, sql) {
  if (sql !== undefined) await page.getByRole('textbox', { name: 'SQL query' }).fill(sql);
  await expect(page.getByRole('button', { name: 'Run Query' })).toBeEnabled();
  await page.getByRole('button', { name: 'Run Query' }).click();
  await expect(page.getByRole('button', { name: 'Run Query' })).toBeEnabled();
}

test('Lab launch, initialization and actual query agree with Python SQLite', async ({ page }) => {
  await page.goto('/lab/');
  await page.getByRole('link', { name: 'Launch Basketball SQL Explorer' }).click();
  await expect(page.getByRole('status')).toContainText('SQL.js ready');
  await run(page);
  const rows = await page.locator('#query-results tbody tr').evaluateAll(rows => rows.map(row => [...row.cells].map(cell => cell.textContent)));
  expect(rows).toEqual(pythonRows.map(row => row.map(String)));
  await expect(page.getByRole('status')).toContainText('5 row(s)');
  await expect(page.getByRole('status')).toContainText('ms execution');
  await run(page, 'SELECT * FROM pragma_query_only');
  await expect(page.locator('#query-results tbody td')).toHaveText('1');
});

test('all six examples execute and empty results stay clear', async ({ page }) => {
  await page.goto(app);
  for (let i = 0; i < 6; i++) {
    await page.locator('#example').selectOption({ index: i });
    await run(page);
    await expect(page.getByRole('alert')).toBeEmpty();
    await expect(page.locator('#query-results tbody tr').first()).toBeVisible();
  }
  await run(page, 'SELECT * FROM championship_teams WHERE wins < 0;');
  await expect(page.getByRole('status')).toContainText('Query returned no rows');
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
});

test('writes, PRAGMA bypasses and multi-statements fail; Reset restores the query', async ({ page }) => {
  await page.goto(app);
  for (const sql of ['DELETE FROM championship_teams;', 'PRAGMA query_only=OFF; DELETE FROM championship_teams;', 'SELECT 1; DROP TABLE championship_teams;', 'SELECT missing FROM championship_teams;']) {
    await run(page, sql);
    await expect(page.getByRole('alert')).not.toBeEmpty();
  }
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('SQL.js ready');
  await expect(page.getByRole('textbox', { name: 'SQL query' })).toBeFocused();
  await run(page);
  await expect(page.getByRole('status')).toContainText('5 row(s)');
});

test('result limits and timeout discard expensive work and permit recovery', async ({ page }) => {
  await page.goto(app);
  await run(page, 'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<1000) SELECT x FROM n');
  await expect(page.locator('#query-results tbody tr')).toHaveCount(200);
  await expect(page.getByRole('status')).toContainText('Output limit reached');
  await run(page, "SELECT printf('%03000d', 1) AS long_text");
  await expect(page.getByRole('status')).toContainText('shortened');
  await run(page, 'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n) SELECT SUM(x) FROM n');
  await expect(page.getByRole('alert')).toContainText('timed out');
  await run(page, 'SELECT COUNT(*) AS teams FROM championship_teams');
  await expect(page.locator('#query-results tbody td')).toHaveText('5');
});

test('CSV escapes formulas and HTML results remain literal text', async ({ page }) => {
  await page.goto(app);
  await run(page, `SELECT '=2+2' AS "=header", '<img src=x onerror=alert(1)>' AS markup`);
  await expect(page.locator('#query-results img')).toHaveCount(0);
  await expect(page.locator('#query-results')).toContainText('<img src=x onerror=alert(1)>');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  const csv = readFileSync(await download.path(), 'utf8');
  expect(csv).toContain("\"'=header\"");
  expect(csv).toContain("\"'=2+2\"");
});

test('initialization failure and JavaScript-disabled fallback are usable', async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.route('**/sql-wasm.wasm', route => route.abort());
    await page.goto(baseURL + app);
    await expect(page.getByRole('alert')).toContainText(/Initialization failed|could not start/);
    await expect(page.getByRole('button', { name: 'Reset', exact: true })).toBeEnabled();
  } finally { await context.close(); }
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await noScript.newPage();
    await page.goto(baseURL + app);
    await expect(page.locator('#sql-script-note')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Verified source records' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run Query' })).toBeDisabled();
  } finally { await noScript.close(); }
});

test('SQL.js assets load exclusively on the explorer', async ({ page }) => {
  const requests = [];
  page.on('request', request => { if (request.url().includes('/assets/vendor/sqljs-')) requests.push(request.url()); });
  for (const route of ['/', '/celtics.html', '/ultratrain.html', '/running/', '/lab/', '/lab/training-log-matcher/']) await page.goto(route);
  expect(requests).toEqual([]);
  await page.goto(app);
  await expect(page.getByRole('status')).toContainText('SQL.js ready');
  expect(requests.some(url => url.endsWith('sql-wasm.js'))).toBe(true);
  expect(requests.some(url => url.endsWith('sql-wasm.wasm'))).toBe(true);
});

test('keyboard execution and wide results remain usable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(app);
  const editor = page.getByRole('textbox', { name: 'SQL query' });
  await editor.fill("SELECT printf('%0300d', 1) AS long_value, team_name, year, wins, losses FROM championship_teams");
  await expect(page.getByRole('button', { name: 'Run Query' })).toBeEnabled();
  await editor.focus();
  await editor.press('Tab');
  await expect(page.getByRole('button', { name: 'Run Query' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('5 row(s)');
  await expect(page.getByRole('button', { name: 'Run Query' })).toBeFocused();
  const sizes = await page.evaluate(() => ({
    page: document.documentElement.clientWidth, content: document.documentElement.scrollWidth,
    table: document.querySelector('#query-results').getBoundingClientRect().width,
    internalOverflow: document.querySelector('#query-results').scrollWidth > document.querySelector('#query-results').clientWidth,
  }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.page + 1);
  expect(sizes.table).toBeLessThanOrEqual(sizes.page);
  expect(sizes.internalOverflow).toBe(true);
});

test('unsupported browser receives an actionable explanation', async ({ page }) => {
  await page.addInitScript(() => { window.Worker = undefined; });
  await page.goto(app);
  await expect(page.getByRole('alert')).toContainText('Web Workers and WebAssembly');
});
