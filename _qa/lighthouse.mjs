import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const origin = 'http://127.0.0.1:4175';
const pages = new Map([
  ['/', 'home'],
  ['/ultratrain.html', 'ultratrain'],
  ['/celtics.html', 'championship-dna'],
]);
const path = process.argv[2] ?? '/';
const slug = pages.get(path);
if (!slug) {
  throw new Error(`Choose one route: ${[...pages.keys()].join(', ')}`);
}

const url = new URL(path, origin);
const response = await fetch(url, { method: 'HEAD' }).catch(() => null);
if (!response?.ok) {
  throw new Error('Start the preview with python -B -m http.server 4175 --bind 127.0.0.1.');
}

const cli = fileURLToPath(new URL('../node_modules/lighthouse/cli/index.js', import.meta.url));
const reports = new URL('../qa-artifacts/lighthouse/', import.meta.url);
await mkdir(reports, { recursive: true });

for (const mode of ['mobile', 'desktop']) {
  const output = new URL(`${slug}-${mode}`, reports);
  const flags = [
    '--chrome-flags=--headless=new',
    '--no-enable-error-reporting',
    '--output=html',
    '--output=json',
    `--output-path=${fileURLToPath(output)}`,
    '--quiet',
  ];
  if (mode === 'desktop') flags.push('--preset=desktop');
  execFileSync(process.execPath, [cli, url.href, ...flags], { stdio: 'inherit', windowsHide: true });
  const result = JSON.parse(await readFile(new URL(`${slug}-${mode}.report.json`, reports), 'utf8'));
  const scores = Object.values(result.categories)
    .map(({ title, score }) => `${title} ${score === null ? 'unavailable' : Math.round(score * 100)}`)
    .join(', ');
  console.log(`${slug} ${mode} | ${scores}`);
}
