import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const preview = 'http://127.0.0.1:4176/running/';

test('public empty state preserves history and contains no synthetic/current observations', async ({ page }) => {
  await page.goto('/running/');
  await expect(page.getByRole('heading', { name: 'A clear starting line.' })).toBeVisible();
  await expect(page.locator('[data-training-summary]')).toHaveCount(0);
  await expect(page.locator('[data-training-chart]')).toHaveCount(0);
  const data = JSON.parse(readFileSync(new URL('../running/training.json', import.meta.url)));
  expect(data.current.data_kind).toBe('approved'); expect(data.current.weeks).toEqual([]);
  expect(data.historical.weeks).toHaveLength(19);
  await expect(page.locator('[data-chart-view="weekly"] td[data-value]')).toHaveCount(19);
  await expect(page.locator('body')).not.toContainText('Synthetic training demonstration');
});

test('synthetic preview calculates completed, missing and upcoming weeks accurately', async ({ page }) => {
  await page.goto(preview);
  await expect(page.getByRole('note')).toContainText('Synthetic demonstration');
  await expect(page.locator('[data-training-summary="known-total"]')).toHaveText('121.0 mi');
  await expect(page.locator('[data-training-summary="average"]')).toHaveText('20.2 mi');
  await expect(page.locator('[data-training-summary="longest"]')).toHaveText('14.0 mi');
  await expect(page.locator('[data-training-summary="adherence"]')).toHaveText('98.0%');
  await expect(page.locator('.training-consistency')).toContainText('5 of 6 observed');
  await expect(page.getByText('First 4 contiguous completed, observed weeks', { exact: false })).toBeVisible();
  const weekly = page.locator('[data-training-view="weekly"]');
  await expect(weekly.locator('table tbody tr')).toHaveCount(8);
  const missing = weekly.locator('table tbody tr').filter({ hasText: '2024-01-29' });
  await expect(missing).toContainText('missing'); await expect(missing.locator('td').last()).toHaveText('Unknown');
  const zero = weekly.locator('table tbody tr').filter({ hasText: '2024-01-15' });
  await expect(zero.locator('td').last()).toHaveAttribute('data-value', '0');
  await page.getByRole('radio', { name: 'Cumulative mileage', exact: true }).check();
  const cumulative = page.locator('[data-training-view="cumulative"]');
  await expect(cumulative.locator('table tbody tr').filter({ hasText: '2024-01-22' }).locator('td').last()).toHaveText('74.0');
  await expect(cumulative.locator('table tbody tr').filter({ hasText: '2024-02-05' }).locator('td').last()).toHaveText('Unknown');
  // A null record breaks the path instead of drawing a zero or connecting later weeks.
  expect(await cumulative.locator('path[data-series="Cumulative recorded"]').getAttribute('d')).not.toContain('NaN');
  await page.getByRole('radio', { name: 'Four-week average', exact: true }).check();
  const rolling = page.locator('[data-training-view="rolling"]');
  await expect(rolling.locator('table [data-value]')).toHaveCount(1);
  await expect(rolling.locator('table [data-value]')).toHaveText('18.5');
});

test('keyboard inspection includes unknown weeks and works at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(preview);
  const weekly = page.locator('[data-training-view="weekly"]');
  const inspector = weekly.getByRole('combobox');
  await inspector.selectOption({ label: '2024-01-29' });
  await expect(weekly.locator('output')).toContainText('Recorded: unknown');
  await inspector.focus(); await page.keyboard.press('End'); await page.keyboard.press('Enter');
  await expect(weekly.locator('output')).toContainText('upcoming');
  await expect(weekly.locator('output')).toContainText('Planned: 35.0 mi');
  await page.getByRole('radio', { name: 'Cumulative mileage', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('[data-training-view="cumulative"]')).toBeVisible();
});

test('populated charts resize, reflow and pass accessibility scans', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(preview);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('[data-training-view="weekly"] svg')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator('[data-training-view="weekly"] svg').getAttribute('viewBox')).toMatch(/^0 0 (2\d\d|3\d\d) 280$/);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations).toEqual([]); expect(errors).toEqual([]);
});

test('JavaScript-disabled preview retains all summaries and analytical tables', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage(); await page.goto(preview);
    await expect(page.locator('[data-training-summary="known-total"]')).toHaveText('121.0 mi');
    for (const name of ['weekly', 'cumulative', 'rolling']) {
      await expect(page.locator(`[data-training-view="${name}"]`)).toBeVisible();
      await expect(page.locator(`[data-training-view="${name}"] table`)).toBeVisible();
    }
    await expect(page.locator('[data-training-controls]')).toBeHidden();
    await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  } finally { await context.close(); }
});

test('public regeneration rejects synthetic data and excludes maintenance files from the artifact', async ({ request }) => {
  execFileSync('python', ['-B', '_qa/update-running.py', '--check']);
  expect((await request.get('http://127.0.0.1:4176/running/', { headers: { Origin: 'https://outside.invalid' } })).status()).toBe(403);
  for (const path of ['/running/training.json', '/running/UPDATE-GUIDE.md', '/check_2024_data.py', '/_qa/fixtures/running.synthetic.json', '/work/race-weather-analytics/', '/lab/race-performance-predictor/']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  const publicPage = await (await request.get('/running/')).text();
  expect(publicPage).not.toContain('Synthetic training demonstration');
  expect(publicPage).not.toContain('2024-01-01');
});
