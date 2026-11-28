import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';

const app = '/lab/training-log-matcher/';
const python = JSON.parse(execFileSync('python', [
  '-B', 'projects/ultratrain/sample.py', 'projects/ultratrain/examples/activities.csv',
  '--race-date', '2025-11-22', '--plan', 'projects/ultratrain/examples/plan.csv',
], { encoding: 'utf8' }));

test('Lab navigation launches the working matcher and agrees with Python', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Lab', exact: true }).click();
  await expect(page).toHaveURL(/\/lab\/$/);
  await page.getByRole('link', { name: 'Launch Training Log Matcher' }).click();
  await expect(page).toHaveURL(/\/lab\/training-log-matcher\/$/);
  await expect(page.locator('#run-count')).toHaveText(String(python.training_runs));
  await expect(page.locator('#total-miles')).toHaveText(python.training_miles.toFixed(1));
  await expect(page.locator('#race-miles')).toHaveText(python.race_miles.toFixed(1));
  for (const date of python.possible_overnight_plan_matches) {
    await expect(page.getByRole('heading', { name: 'Uncertain / ' + date })).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'Matched / 2025-10-15' })).toBeVisible();
  await expect(page.locator('#results')).toContainText('2025-11-05T06:30');
});

test('overnight boundary, same-date matching, edited mileage and reset work', async ({ page }) => {
  await page.goto(app);
  const start = page.locator('[name="start-1"]');
  await start.fill('2025-10-03T04:00');
  await page.getByRole('button', { name: 'Run matching' }).click();
  await expect(page.getByRole('heading', { name: 'Unmatched / 2025-10-02', exact: true })).toBeVisible();
  await start.fill('2025-10-02T23:30');
  await page.locator('[name="miles-1"]').fill('6');
  await page.getByRole('button', { name: 'Run matching' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Matched / 2025-10-02', exact: true })).toBeVisible();
  await expect(page.locator('#total-miles')).toHaveText('30.0');
  await page.getByRole('button', { name: 'Reset example' }).click();
  await expect(start).toHaveValue('2025-10-03T00:30');
  await expect(page.locator('#total-miles')).toHaveText('29.0');
  await expect(page.getByRole('heading', { name: 'Uncertain / 2025-10-02' })).toBeVisible();
});

test('invalid measurements and missing race candidates have useful errors', async ({ page }) => {
  await page.goto(app);
  await page.locator('[name="miles-1"]').fill('-1');
  await page.getByRole('button', { name: 'Run matching' }).click();
  expect(await page.locator('[name="miles-1"]').evaluate(input => input.validity.valid)).toBe(false);
  await page.getByRole('button', { name: 'Reset example' }).click();
  await page.locator('[name="race-date"]').fill('2025-11-23');
  await page.getByRole('button', { name: 'Run matching' }).click();
  await expect(page.getByRole('alert')).toContainText('No run found');
  await expect(page.locator('#result-context')).toContainText('Previous successful result');
});

test('logic rejects malformed data and retains review for ambiguous candidate runs', async ({ page }) => {
  await page.goto(app);
  const result = await page.evaluate(async () => {
    const { matchTraining } = await import('/lab/training-log-matcher/logic.js');
    const activity = { started: '2025-10-03T00:30', type: 'Run', miles: 5, elapsed: 56 };
    const race = { ...activity, started: '2025-11-22T07:00', miles: 50 };
    const plan = { date: '2025-10-02', miles: 5, done: 'yes' };
    let error;
    try { matchTraining([{ ...activity, miles: Infinity }, race], [plan], '2025-11-22'); } catch (cause) { error = cause.message; }
    return { error, ambiguous: matchTraining([activity, { ...activity, started: '2025-10-03T01:00' }, race], [plan], '2025-11-22').matches[0] };
  });
  expect(result.error).toContain('activity 1');
  expect(result.ambiguous.status).toBe('Uncertain');
  expect(result.ambiguous.candidates).toHaveLength(2);
});

test('no-JavaScript fallback explains the fixture and keeps actions disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(baseURL + app);
    await expect(page.getByText('JavaScript is required to run the matcher.', { exact: false })).toBeVisible();
    await expect(page.locator('#run')).toBeDisabled();
    await expect(page.locator('#total-miles')).toHaveText('29.0');
    await page.getByText('Inspect the other five activity records', { exact: true }).click();
    await expect(page.locator('[name="start-0"]')).toBeVisible();
  } finally { await context.close(); }
});
