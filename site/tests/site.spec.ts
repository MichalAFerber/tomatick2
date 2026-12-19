import { test, expect, type Page } from '@playwright/test';

// Relative to baseURL, which ends in the project page's path, /tomatick2/.
const PAGES = ['./', './docs/', './contact/', './privacy/', './terms/'];
const PRODUCTION = 'https://michalaferber.github.io/tomatick2/';

// Only the self-hosted Plausible instance is allowed to be unreachable in this
// sandbox (§15 analytics noise = pass). Everything else must load. We split
// signals: console errors catch CSP violations ("Refused to…") and JS errors;
// the network watch catches broken *local* assets (a 404 font would fail here).
const PLAUSIBLE = 'plausible.thompsonblack.us';

function watch(page: Page) {
  const consoleErrors: string[] = [];
  const resourceFailures: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    const url = msg.location()?.url || '';
    // "Failed to load resource" lines carry no CSP detail — the network watch
    // below judges those. Keep genuine errors (CSP "Refused to…", JS throws).
    if (/failed to load resource/i.test(text)) return;
    if (`${text} ${url}`.includes(PLAUSIBLE)) return;
    consoleErrors.push(text);
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    if (!req.url().includes(PLAUSIBLE)) resourceFailures.push(`FAILED ${req.url()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes(PLAUSIBLE)) {
      resourceFailures.push(`${res.status()} ${res.url()}`);
    }
  });
  return { consoleErrors, resourceFailures };
}

for (const path of PAGES) {
  test(`${path} loads clean under production CSP`, async ({ page }) => {
    const { consoleErrors, resourceFailures } = watch(page);
    const resp = await page.goto(path, { waitUntil: 'load' });
    expect(resp?.status(), `HTTP status for ${path}`).toBe(200);

    // The CSP is in the page, because GitHub Pages sends none, and it is strict.
    expect(resp?.headers()['content-security-policy']).toBeUndefined();
    const csp = page.locator('head > meta[http-equiv="Content-Security-Policy"]');
    await expect(csp).toHaveCount(1);
    await expect(csp).toHaveAttribute('content', /^default-src 'none'; /);
    await expect(csp).not.toHaveAttribute('content', /'unsafe-eval'/);
    // A <meta> policy governs only what follows it.
    await expect(
      page.locator(':is(script, style, link):has(~ meta[http-equiv="Content-Security-Policy"])'),
    ).toHaveCount(0);

    // Exactly one h1, and a canonical that names this page on the production host.
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new URL(path, PRODUCTION).href,
    );

    // No Google Fonts anywhere. §1
    const html = await page.content();
    expect(html).not.toContain('fonts.googleapis.com');
    expect(html).not.toContain('fonts.gstatic.com');

    // No CSP violations / unexpected console errors, and every local asset loaded.
    expect(consoleErrors, `console errors on ${path}: ${consoleErrors.join(' | ')}`).toEqual([]);
    expect(resourceFailures, `broken resources on ${path}: ${resourceFailures.join(' | ')}`).toEqual([]);
  });
}

// Presence is not enforcement: a misplaced or malformed <meta> policy is ignored
// in silence. Load something it forbids and require the browser to refuse.
test('the CSP is enforced', async ({ page }) => {
  await page.goto('./');
  const blocked = await page.evaluate(
    () =>
      new Promise((resolve) => {
        document.addEventListener('securitypolicyviolation', (e) => resolve(e.effectiveDirective));
        const img = new Image();
        img.onerror = () => setTimeout(() => resolve('not blocked'), 500);
        img.src = 'https://blocked.invalid/x.png';
      }),
  );
  expect(blocked).toBe('img-src');
});

test('footer carries the exact ❤️ credit line and Octocat', async ({ page }) => {
  await page.goto('./');
  const footer = page.locator('footer');
  await expect(footer).toContainText('Created with ❤️ by');
  await expect(footer).toContainText('Michal Ferber');
  await expect(footer).toContainText('TechGuyWithABeard');
  await expect(footer.locator('svg')).not.toHaveCount(0); // logo + github mark
});

test('header links to the repo and offers a download', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('header a[href*="github.com/MichalAFerber/tomatick"]')).not.toHaveCount(0);
  await expect(page.locator('a[href*="/releases"]')).not.toHaveCount(0);
});

test('theme toggle flips and persists', async ({ page }) => {
  await page.goto('./');
  const html = page.locator('html');
  const toggle = page.locator('#theme-toggle');
  await toggle.click();
  const theme = await html.getAttribute('data-theme');
  expect(['dark', 'light']).toContain(theme);
  expect(await toggle.getAttribute('aria-pressed')).toBe(theme === 'dark' ? 'true' : 'false');
  // Persisted for next load.
  await page.reload();
  expect(await page.locator('html').getAttribute('data-theme')).toBe(theme);
});

test('unknown URL returns branded 404', async ({ page }) => {
  const resp = await page.goto('./definitely-not-a-page/');
  expect(resp?.status()).toBe(404);
  await expect(page.locator('h1')).toContainText('404');
});

test('SEO essentials present on home', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${PRODUCTION}og.png`);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  await expect(page.locator('meta[name="twitter:creator"]')).toHaveAttribute('content', '@michalaferber');
  await expect(page.locator('script[type="application/ld+json"]')).not.toHaveCount(0);
});

// At a project page a root-relative "/docs/" leaves the site, and nothing in the
// build says so. Follow every reference each page makes to its own host.
for (const path of [...PAGES, './404.html']) {
  test(`${path} keeps every link and asset under the base path`, async ({ page, request, baseURL }) => {
    await page.goto(path);
    const urls = await page
      .locator('a[href], link[href], [src]')
      .evaluateAll((els) => els.map((el) => (el as HTMLAnchorElement).href || (el as HTMLImageElement).src));
    const own = [...new Set(urls)]
      .map((u) => u.replace(PRODUCTION, baseURL!))
      .filter((u) => new URL(u).origin === new URL(baseURL!).origin);
    expect(own.length).toBeGreaterThan(8);
    for (const url of own) {
      expect(url.startsWith(baseURL!), `${url} is outside ${baseURL}`).toBe(true);
      expect((await request.get(url)).status(), url).toBe(200);
    }
  });
}

// The files crawlers read carry absolute URLs that nothing on the page exercises.
for (const file of ['sitemap-index.xml', 'sitemap.xml', 'robots.txt', 'llms.txt', '.well-known/security.txt']) {
  test(`${file} lists only URLs this site serves`, async ({ request, baseURL }) => {
    const body = await (await request.get(file)).text();
    const urls = body.match(/https:\/\/michalaferber\.github\.io[^\s)<]*/g) ?? [];
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.startsWith(PRODUCTION), `${url} is outside ${PRODUCTION}`).toBe(true);
      expect((await request.get(url.replace(PRODUCTION, baseURL!))).status(), url).toBe(200);
    }
  });
}

test('web manifest resolves inside the base path', async ({ request, baseURL }) => {
  const manifestUrl = new URL('site.webmanifest', baseURL).href;
  const manifest = await (await request.get(manifestUrl)).json();
  expect(new URL(manifest.start_url, manifestUrl).href).toBe(baseURL);
  expect(new URL(manifest.scope, manifestUrl).href).toBe(baseURL);
  for (const { src } of manifest.icons) {
    expect((await request.get(new URL(src, manifestUrl).href)).status(), src).toBe(200);
  }
});
