import AxeBuilder from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';

const canonicalOrigin = 'https://jacknoble.org';
const routes = ['/', '/ultratrain.html', '/celtics.html', '/running/', '/lab/', '/lab/training-log-matcher/', '/lab/basketball-sql-explorer/'];
const aliases = {
  '/nyc-opportunity-index.html': '/index.html#work',
  '/strava-analytics.html': '/ultratrain.html',
  '/celtics_championship_dna.html': '/celtics.html',
};
const sections = ['work', 'experience', 'lab', 'running', 'about', 'contact'];

const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    // Keep external services out of deterministic first-party checks.
    await page.context().route('**/*', async route => {
      if (new URL(route.request().url()).origin === baseURL) {
        await route.continue();
      } else if (route.request().resourceType() === 'stylesheet') {
        await route.fulfill({ status: 200, contentType: 'text/css', body: '' });
      } else {
        await route.fulfill({ status: 204 });
      }
    });
    await use(page);
  },
});

test('homepage shows the six sections, with two selected cases in order', async ({ page }) => {
  await page.goto('/');
  for (const id of sections) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  const caseLinks = await page
    .locator('#work a[href$="ultratrain.html"], #work a[href$="celtics.html"]')
    .evaluateAll(links => links.map(link => new URL(link.href).pathname));
  expect([...new Set(caseLinks)]).toEqual(['/ultratrain.html', '/celtics.html']);
  await expect(page.locator('main a[href^="mailto:"]').first()).toBeVisible();
  await expect(page.locator('a[href$="Jack-Noble-Resume.pdf"]').first()).toBeVisible();
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`primary pages reflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of routes) {
      await page.goto(path);
      const dimensions = await page.evaluate(async () => {
        await document.fonts.ready;
        const { clientWidth, scrollWidth } = document.documentElement;
        return { clientWidth, scrollWidth };
      });
      expect(dimensions.scrollWidth, `${path} at ${width}px`).toBeLessThanOrEqual(dimensions.clientWidth + 1);
      await expect(page.locator('main h1')).toBeVisible();
      if (width <= 768) {
        const header = page.getByRole('banner');
        const navLinks = header.getByRole('navigation').getByRole('link');
        const resume = header.locator('a[href$="Jack-Noble-Resume.pdf"]');
        await expect(navLinks.first()).toBeVisible();
        await expect(resume).toBeVisible();
        const sizes = await navLinks.or(resume).evaluateAll(links => links.map(link => {
          const { width, height } = link.getBoundingClientRect();
          return { label: link.textContent.trim(), width, height };
        }));
        for (const size of sizes) {
          expect(size.width, `${path} ${size.label} touch width`).toBeGreaterThanOrEqual(24);
          expect(size.height, `${path} ${size.label} touch height`).toBeGreaterThanOrEqual(44);
        }
      }
    }
  });
}

test.describe('200% equivalent desktop reflow', () => {
  test.use({ viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 });

  test('keeps the three pages readable in a 1440px window', async ({ page }) => {
    for (const path of routes) {
      await page.goto(path);
      const dimensions = await page.evaluate(async () => {
        await document.fonts.ready;
        const { clientWidth, scrollWidth } = document.documentElement;
        return { clientWidth, scrollWidth, scale: window.devicePixelRatio };
      });
      expect(dimensions.scale).toBe(2);
      expect(dimensions.scrollWidth, `${path} at 200% equivalent`).toBeLessThanOrEqual(dimensions.clientWidth + 1);
      await expect(page.locator('main h1')).toBeVisible();
    }
  });
});

for (const path of routes) {
  test(`keyboard skip link visibly focuses main on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to content' });
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeInViewport();
    const outline = await skipLink.evaluate(element => {
      const styles = getComputedStyle(element);
      return { style: styles.outlineStyle, width: Number.parseFloat(styles.outlineWidth) };
    });
    expect(outline.style).not.toBe('none');
    expect(outline.width).toBeGreaterThanOrEqual(2);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
    await expect(page.getByRole('main')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('main :focus')).toBeVisible();
  });
}

test('reduced motion keeps scrolling and primary work interactions still', async ({ page }) => {
  await page.goto('/');
  const behavior = await page.locator('html').evaluate(html => ({
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    scroll: getComputedStyle(html).scrollBehavior,
  }));
  expect(behavior).toEqual({ reduced: true, scroll: 'auto' });
  await page.locator('#work a[href$="ultratrain.html"]').first().hover();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('Championship DNA requests Tableau only on activation and preserves its fallback', async ({ page }) => {
  const requests = [];
  await page.route('https://public.tableau.com/**', route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/celtics.html');
  const trigger = page.getByRole('button', { name: 'Load Tableau dashboard' });
  const dashboard = page.locator('#celtics-dashboard');
  await trigger.scrollIntoViewIfNeeded();
  await expect(dashboard).toHaveCount(0);
  expect(requests).toEqual([]);
  await trigger.press('Enter');
  await expect(trigger).toHaveCount(0);
  const hide = page.getByRole('button', { name: 'Hide Tableau dashboard' });
  await expect(hide).toBeFocused();
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await expect(dashboard).toHaveAttribute('src', /^https:\/\/public\.tableau\.com\/views\/.*[?&]device=desktop(?:&|$)/);
  await expect.poll(() => requests.length).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dashboard).toHaveAttribute('src', /[?&]device=phone(?:&|$)/);
  await expect(page.getByRole('status').filter({ hasText: /Tableau dashboard requested/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Key findings' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Published figures across the study' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the dashboard on Tableau Public' })).toBeVisible();
  await hide.press('Space');
  await expect(dashboard).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('UltraTrain charts preserve the published observations and support keyboard inspection', async ({ page }) => {
  await page.goto('/ultratrain.html');
  const weekly = page.locator('[data-chart-view="weekly"]');
  const weeklyValues = [6, 0, 3.2, 19.5, 15.5, 18, 27.6, 23.9, 25.6, 27.6, 31.1, 0, 9.1, 23.7, 18, 15, 16.4, 14.9, 0];
  expect(await weekly.locator('td[data-value]').evaluateAll(cells => cells.map(cell => Number(cell.dataset.value)))).toEqual(weeklyValues);
  await expect(weekly.locator('[data-chart-point]')).toHaveCount(19);
  await expect(weekly.locator('output')).toHaveText('Sep 22 · 31.1 mi');
  const week = weekly.getByRole('combobox', { name: 'Inspect a week' });
  await week.focus();
  await week.press('ArrowDown');
  await expect(weekly.locator('output')).toHaveText('Sep 29 · 0.0 mi');
  await expect(weekly.locator('[data-chart-point][data-active]')).toHaveAttribute('title', 'Sep 29 · 0.0 mi');

  const mileage = page.getByRole('radio', { name: 'Weekly mileage' });
  await mileage.focus();
  await mileage.press('ArrowRight');
  const pace = page.locator('[data-chart-view="pace"]');
  await expect(page.getByRole('radio', { name: 'Race splits' })).toBeChecked();
  await expect(weekly).toBeHidden();
  await expect(pace.locator('[data-chart-point]')).toHaveCount(5);
  expect(await pace.locator('td[data-value]').allTextContents()).toEqual(['11:02', '10:19', '8:34', '10:14', '10:48']);
  expect(await pace.locator('td[data-value]').evaluateAll(cells => cells.map(cell => Number(cell.dataset.value)))).toEqual([662, 619, 514, 614, 648]);
  await expect(pace.locator('output')).toHaveText('20–30 mi · 8:34 min/mi');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('the published UltraTrain pacing fragment selects the visible race splits', async ({ page }) => {
  await page.goto('/ultratrain.html#pacing-title');
  await expect(page.getByRole('radio', { name: 'Race splits' })).toBeChecked();
  await expect(page.locator('#pacing-title')).toBeVisible();
});

test.describe('touch charts at phone width', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('can compare the Celtics with the regular-season runner-up', async ({ page }) => {
    await page.goto('/celtics.html');
    const history = page.locator('[data-chart-view="history"]');
    await expect(history.locator('td[data-value]')).toHaveText(['+11.63', '+11.34']);
    await page.getByText('2023–24 season', { exact: true }).tap();
    const season = page.locator('[data-chart-view="season"]');
    await expect(season.locator('td[data-value]')).toHaveText(['+11.34', '+7.41']);
    await expect(history).toBeHidden();
    const control = season.getByRole('combobox', { name: 'Inspect a team-season' });
    expect(await control.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await season.locator('[data-chart-point]').last().tap();
    await expect(season.locator('output')).toHaveText('2023–24 Thunder · +7.41 points per game');
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('keeps key sections and case-study content available', async ({ page }) => {
    await page.goto('/');
    for (const id of sections) {
      await expect(page.locator(`#${id} h2`)).toBeVisible();
    }
    await page.locator('#work a[href$="ultratrain.html"]').first().click();
    await expect(page).toHaveURL(/\/ultratrain\.html$/);
    const dataSummary = page.getByText('Open the weekly mileage table', { exact: true });
    await dataSummary.press('Space');
    await expect(page.getByRole('table', { name: 'Running miles by week before the 2025 JFK 50' })).toBeVisible();
    await page.getByText('Open the race split table', { exact: true }).press('Space');
    await expect(page.getByRole('table', { name: 'Approximate 10-mile segments by elapsed pace' })).toBeVisible();
    await page.goto('/celtics.html');
    await expect(page.getByRole('heading', { name: 'Key findings' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Published figures across the study' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Published figures for the 2023–24 season' })).toBeVisible();
    await expect(page.locator('#celtics-dashboard')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /open the dashboard on tableau public/i })).toBeVisible();
  });

  for (const [alias, destination] of Object.entries(aliases)) {
    test(`legacy URL ${alias} redirects`, async ({ page }) => {
      await page.goto(alias);
      await expect(page).toHaveURL(destination);
    });
  }
});

test('internal links, anchors, and referenced assets resolve', async ({ page, request, baseURL }) => {
  const urls = new Map();
  for (const path of routes) {
    await page.goto(path);
    const references = await page.locator('a[href], img[src], script[src], link[rel="stylesheet"], link[rel~="icon"], meta[property="og:image"]').evaluateAll(elements => (
      elements.map(element => element.getAttribute('href') ?? element.getAttribute('src') ?? element.getAttribute('content'))
    ));
    for (const reference of references) {
      expect(reference?.trim(), `empty reference in ${path}`).toBeTruthy();
      const target = new URL(reference, page.url());
      if (target.origin !== baseURL && target.origin !== canonicalOrigin) continue;
      if (!urls.has(target.pathname + target.search)) urls.set(target.pathname + target.search, new Set());
      if (target.hash) urls.get(target.pathname + target.search).add(decodeURIComponent(target.hash.slice(1)));
    }
  }
  for (const [path, fragments] of urls) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    if (path.endsWith('.pdf')) {
      expect(response.headers()['content-type'], path).toContain('application/pdf');
      expect((await response.body()).subarray(0, 5).toString(), path).toBe('%PDF-');
    }
    if (fragments.size > 0) {
      await page.goto(path);
      for (const fragment of fragments) {
        const found = await page.evaluate(id => Boolean(document.getElementById(id)), fragment);
        expect(found, `${path}#${fragment}`).toBe(true);
      }
    }
  }
  expect(urls.has('/assets/Jack-Noble-Resume.pdf')).toBe(true);
});

for (const path of routes) {
  test(`metadata, semantics and first-party requests on ${path}`, async ({ page, baseURL }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && message.location().url.startsWith(baseURL)) errors.push(message.text());
    });
    page.on('response', response => {
      if (response.url().startsWith(baseURL) && response.status() >= 400) {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on('requestfailed', request => {
      if (request.url().startsWith(baseURL)) errors.push(`${request.failure()?.errorText} ${request.url()}`);
    });
    await page.goto(path);
    await page.evaluate(async () => { await document.fonts.ready; });
    for (const disclosure of await page.locator('details:not([open]):has(img)').all()) {
      await disclosure.locator(':scope > summary').click();
    }
    for (const img of await page.locator('img').all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate(element => element.complete && element.naturalWidth > 0)).toBe(true);
    }
    expect(errors).toEqual([]);
    await expect(page.locator('html')).toHaveAttribute('lang', /^en(?:-|$)/i);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    if (path !== '/') {
      const footer = page.getByRole('navigation', { name: 'Footer navigation' });
      await expect(footer.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', path.endsWith('/') ? '/#contact' : 'index.html#contact');
      await expect(footer.getByRole('link', { name: 'Email' })).toHaveAttribute('href', /^mailto:/);
    }
    await expect(page).toHaveTitle(/Jack Noble/);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /width=device-width/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonicalOrigin + path);
    await expect(page.locator('link[rel~="icon"]')).toHaveAttribute('href', /\S/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonicalOrigin + path);
    const ids = await page.locator('[id]').evaluateAll(elements => elements.map(element => element.id));
    expect([...new Set(ids)]).toHaveLength(ids.length);
  });

  test(`axe WCAG A/AA checks on ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const violations = results.violations.map(({ id, nodes }) => ({
      id,
      targets: nodes.map(node => node.target),
    }));
    expect(violations).toEqual([]);
  });
}
