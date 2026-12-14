import { test, expect } from '@playwright/test';

const canonical = 'https://georgeouspro.github.io/otdych-v-kvadrate/';

test.use({javaScriptEnabled: false});
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => route.request().url().startsWith(baseURL)
    ? route.continue() : route.abort());
  const response = await page.goto('./');
  expect(response.status()).toBe(200);
  expect(response.headers()['x-robots-tag'] || '').not.toContain('noindex');
});

test('Search and social metadata are in the original HTML', async ({page}) => {
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  const title = await page.title();
  for (const word of ['баней', 'купелью', 'Могилёвом', 'Отдых в квадрате']) expect(title).toContain(word);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText('Дом с баней');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Прокшеничах.*Могилёва.*230.*280/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index,follow/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
  const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(schema).toMatchObject({
    '@context': 'https://schema.org', '@type': 'GuestHouse', url: canonical,
    name: 'Отдых в квадрате', occupancy: { maxValue: 8 },
    address: { addressLocality: 'Прокшеничи', addressCountry: 'BY' }
  });
  await expect(page.locator('a[href="tel:' + schema.telephone + '"]').first()).toBeAttached();
  const cover = await page.locator('meta[property="og:image"]').getAttribute('content');
  for (const url of [cover, ...schema.image]) {
    expect(url).toMatch(/^https:/);
    expect(url.startsWith(canonical)).toBe(true);
    const image = await page.request.get(url.slice(canonical.length));
    expect(image.status(), url).toBe(200);
    expect(image.headers()['content-type']).toMatch(/^image\//);
  }
});

test('Sitemap, robots directives and ownership files survive packaging', async ({page, request}) => {
  const get = async path => {
    const result = await request.get(path);
    expect(result.status(), path).toBe(200);
    return result.text();
  };
  const robots = await get('robots.txt');
  expect(robots).toContain('Sitemap: ' + canonical + 'sitemap.xml');
  expect(robots).not.toMatch(/^Disallow:\s*\//mi);
  const xml = await get('sitemap.xml');
  const urls = await page.evaluate(text => {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror') || doc.documentElement.namespaceURI !== 'http://www.sitemaps.org/schemas/sitemap/0.9') {
      throw new Error('Invalid sitemap');
    }
    return [...doc.querySelectorAll('urlset > url > loc')].map(loc => loc.textContent.trim());
  }, xml);
  expect(urls).toContain(canonical);
  for (const url of urls) {
    expect(url.startsWith(canonical)).toBe(true);
    await get(url.slice(canonical.length) || './');
  }
  const google = 'google70a2d01daa10c08b.html';
  expect((await get(google)).trim()).toBe('google-site-verification: ' + google);
  expect(await get('yandex_2037c3ea8ee035ae.html')).toContain('Verification: 2037c3ea8ee035ae');
});

test('No broken anchors, links, images, scripts or styles in the published folder', async ({page, baseURL, request}) => {
  const { broken, local } = await page.evaluate(base => {
    const broken = [];
    const local = new Set();
    const ids = new Set();
    for (const {id} of document.querySelectorAll('[id]')) {
      if (ids.has(id)) broken.push('duplicate: ' + id);
      ids.add(id);
    }
    for (const e of document.querySelectorAll('[href], [src]')) {
      const ref = e.getAttribute('href') ?? e.getAttribute('src');
      if (!ref || ref.startsWith('#') && !ids.has(ref.slice(1))) broken.push(ref);
      if (ref.startsWith('#')) continue;
      const url = new URL(ref, base);
      if (url.href.startsWith(base)) local.add(url.href);
      else if (!['https:', 'tel:', 'viber:'].includes(url.protocol)) broken.push(ref);
    }
    for (const img of document.images) {
      if (!img.alt.trim() && img.id !== 'lightboxImage') broken.push(img.src);
    }
    return { broken, local: [...local] };
  }, baseURL);
  expect(broken).toEqual([]);
  for (const url of local) expect((await request.get(url)).status(), url).toBe(200);
  await page.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())));
  const css = await (await request.get('styles.css')).text();
  for (const [, path] of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    if (path.startsWith('data:')) continue;
    const url = new URL(path, baseURL).href;
    expect(url.startsWith(baseURL)).toBe(true);
    expect((await request.get(url)).status(), path).toBe(200);
  }
});
