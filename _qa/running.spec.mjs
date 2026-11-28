import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

test('approved source and static fallbacks stay synchronized', async ({ page }) => {
  execFileSync('python', ['-B', '_qa/update-running.py', '--check']);
  const data = JSON.parse(readFileSync(new URL('../running/training.json', import.meta.url), 'utf8'));
  await page.goto('/running/');
  const values = await page.locator('[data-chart-view="weekly"] td[data-value]').evaluateAll(cells => cells.map(cell => Number(cell.dataset.value)));
  expect(values).toEqual(data.historical.weeks.map(week => week.miles));
  await expect(page.locator('#current-title')).toHaveCount(1);
});

test('running navigation, published series and derived summaries agree', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Running', exact: true }).click();
  await expect(page).toHaveURL(/\/running\/$/);
  await expect(page.getByRole('link', { name: 'Running', exact: true })).toHaveAttribute('aria-current', 'page');
  const values = await page.locator('[data-chart-view="weekly"] td[data-value]').evaluateAll(cells => cells.map(cell => Number(cell.dataset.value)));
  expect(values).toHaveLength(19);
  expect(values.reduce((sum, value) => sum + value, 0)).toBeCloseTo(295.1);
  await expect(page.locator('[data-summary="mean"]')).toHaveText('15.5 mi');
  await expect(page.locator('[data-summary="peak"]')).toHaveText('31.1 mi');
  await expect(page.locator('[data-summary="zero"]')).toHaveText('3');
  await page.getByRole('combobox', { name: 'Inspect a week' }).selectOption({ label: 'Jul 21' });
  await expect(page.locator('[data-chart-view="weekly"] output')).toHaveText('Jul 21 · 0.0 mi');
  await page.getByRole('radio', { name: 'Race splits' }).check();
  await expect(page.locator('[data-chart-view="pace"] output')).toHaveText('20–30 mi · 8:34 min/mi');
  await page.getByRole('link', { name: 'Read the UltraTrain case study' }).click();
  await expect(page).toHaveURL(/\/ultratrain.html$/);
});

for (const [date, label] of [
  ['2027-04-02T16:00:00Z', '1 day to go'],
  ['2027-04-03T03:59:00Z', '1 day to go'],
  ['2027-04-03T04:00:00Z', 'Goal date is today'],
  ['2027-04-04T04:00:00Z', 'Goal date has passed'],
]) {
  test('countdown uses New York calendar days at ' + date, async ({ page }) => {
    await page.clock.install({ time: new Date(date) });
    await page.goto('/running/');
    await expect(page.locator('#countdown')).toHaveText(label);
  });
}

test('countdown updates across midnight without a reload', async ({ page }) => {
  await page.clock.install({ time: new Date('2027-04-03T03:59:30Z') });
  await page.goto('/running/');
  await page.clock.runFor(60000);
  await expect(page.locator('#countdown')).toHaveText('Goal date is today');
});

test('running retains dated evidence and tables without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await page.goto('http://127.0.0.1:4174/running/');
    await expect(page.locator('#countdown')).toHaveText('Race date set');
    await expect(page.locator('time')).toHaveAttribute('datetime', '2027-04-03');
    await page.getByText('Open the weekly mileage table', { exact: true }).click();
    await expect(page.getByRole('table', { name: 'Running miles by week before the 2025 JFK 50' })).toBeVisible();
    await page.getByText('Open the race split table', { exact: true }).click();
    await expect(page.getByRole('table', { name: 'Approximate 10-mile segments by elapsed pace' })).toBeVisible();
  } finally {
    await context.close();
  }
});
