import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4174';
const repoRoot = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [{
    command: 'python -B _qa/serve-release.py',
    cwd: repoRoot,
    url: baseURL,
    reuseExistingServer: false,
    stderr: 'ignore',
  }, {
    command: 'python -B _qa/running-preview.py --port 4176 --synthetic',
    cwd: repoRoot,
    url: 'http://127.0.0.1:4176',
    reuseExistingServer: false,
    stderr: 'ignore',
  }],
});
