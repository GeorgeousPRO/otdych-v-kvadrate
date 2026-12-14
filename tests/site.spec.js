import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  // No third-party network requests or real bookings during tests.
  await page.route('**/*', route => route.request().url().startsWith(baseURL)
    ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date('2026-12-14T09:00:00Z'));
  await page.goto('./');
  await expect(page.locator('.date-alt-input')).toHaveCount(2);
});

test.afterEach(async ({ page }) => {
  expect(await page.pageErrors()).toEqual([]);
});

async function pick(page, label, day) {
  await page.getByLabel(label, { exact: true }).click();
  await page.locator('.flatpickr-calendar.open .flatpickr-day:not(.prevMonthDay,.nextMonthDay)')
    .filter({ hasText: new RegExp("^" + day + "$") }).click();
}

async function weekend(page) {
  await page.locator('.hero-book').click();
  await pick(page, 'Дата заезда', 18);
  await pick(page, 'Дата отъезда', 20);
}

test('Calendar blocks past dates and invalid checkout, including changed arrival', async ({ page }) => {
  await page.locator('.hero-book').click();
  const submit = page.locator('#bookingForm button');
  await submit.click();
  await expect(page.locator('#dateError')).toHaveText('Выберите дату заезда.');
  await page.getByLabel('Дата заезда').click();
  const day = n => page.locator('.flatpickr-calendar.open .flatpickr-day').filter({ hasText: new RegExp("^" + n + "$") });
  await expect(day(13)).toHaveClass(/flatpickr-disabled/);
  await day(17).click();
  await submit.click();
  await expect(page.locator('#dateError')).toHaveText('Выберите дату отъезда.');
  await page.getByLabel('Дата отъезда').click();
  await expect(day(17)).toHaveClass(/flatpickr-disabled/);
  await day(18).click();
  await expect(page.locator('#estimateTotal')).toContainText('230 BYN');
  await pick(page, 'Дата заезда', 19);
  await expect(page.locator('#estimate')).toBeHidden();
  await expect(page.locator('#checkout')).toHaveValue('');
  await pick(page, 'Дата отъезда', 20);
  await expect(page.locator('#estimateTotal')).toContainText('280 BYN');
});

test('Prices match the table and the selected services', async ({ page }) => {
  await expect(page.locator('.hero-rates dd')).toHaveText(['от 230 BYN', 'от 280 BYN']);
  await expect(page.locator('.example-prices td')).toHaveText(
    [230, 280, 380, 430, 480, 530].map(n => 'от ' + n));
  await weekend(page);
  for (const [option, amount] of [['Баня', 626], ['Купель', 626], ['Баня и купель', 726], ['', 476]]) {
    await page.selectOption('#bookingExtras', option);
    await expect(page.locator('#estimateTotal')).toContainText(amount + ' BYN');
    await expect(page.locator('#estimateDetails')).toContainText('−15% на дом');
  }
});

test('Eight guests, required ages and messenger drafts', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await weekend(page);
  await page.selectOption('#bookingExtras', 'Баня и купель');
  await page.selectOption('#adults', '7');
  await page.selectOption('#children', '2');
  await expect(page.locator('#guestError')).toContainText('не более 8');
  const submit = page.locator('#bookingForm button');
  await submit.click();
  await expect(page.locator('#bookingModal')).toBeHidden();
  await page.selectOption('#adults', '6');
  await expect(page.locator('#guestError')).toBeEmpty();
  await submit.click();
  await expect(page.locator('#bookingModal')).toBeHidden();
  await page.selectOption('[name="childAge1"]', '0');
  await page.selectOption('[name="childAge2"]', '5');
  await submit.click();
  await expect(page.locator('#modalSummary')).toContainText('726 BYN');
  const message = await page.inputValue('#bookingMessage');
  for (const phrase of ['18 декабря 2026', '20 декабря 2026', '6 взрослых, 2 ребёнка',
    'до 1 года, 5 лет', 'Дополнительно: Баня и купель']) expect(message).toContain(phrase);
  for (const [id, url] of [['whatsappLink', 'https://wa.me/375295485248'],
    ['bookingTelegramLink', 'https://t.me/MaryiaKv']]) {
    const link = new URL(await page.getAttribute('#' + id, 'href'));
    expect(link.origin + link.pathname).toBe(url);
    expect(link.searchParams.get('text')).toBe(message);
  }
  await expect(page.locator('#bookingModal a[href^="viber:"]')).toHaveAttribute('href', 'viber://chat?number=%2B375295485248');
  await page.click('#copyBookingMessage');
  await expect(page.locator('#bookingCopyStatus')).toContainText('скопирована');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(message);
  await page.click('.modal-close');
  await page.selectOption('#children', '0');
  await page.selectOption('#bookingExtras', '');
  await submit.click();
  const next = await page.inputValue('#bookingMessage');
  expect(next).toContain('без детей');
  expect(next).not.toMatch(/Возраст детей|Дополнительно/);
});

test('Manual copy remains available when clipboard access fails', async ({page}) => {
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('Denied'));
  });
  await weekend(page);
  await page.click('#bookingForm button');
  await page.click('#copyBookingMessage');
  await expect(page.locator('#bookingMessage')).toBeVisible();
  await expect(page.locator('#bookingCopyStatus')).toContainText('Скопируйте');
});

test('All ten photos open, wrap and close', async ({ page, isMobile }) => {
  await page.click('.hero-photo');
  const caption = page.locator('#lightboxCaption');
  const sources = new Set();
  for (let i = 1; i <= 10; i++) {
    await expect(caption).toContainText(String(i).padStart(2, '0') + ' / 10');
    const photo = page.locator('#lightboxImage');
    await photo.evaluate(img => img.decode());
    sources.add(await photo.getAttribute('src'));
    await page.click('.lightbox-next');
  }
  expect(sources.size).toBe(10);
  await expect(caption).toContainText('01 / 10');
  if (isMobile) {
    const client = await page.context().newCDPSession(page);
    for (const [from, to, expected] of [[80, 240, '10 / 10'], [240, 80, '01 / 10']]) {
      for (const [type, x] of [['touchStart', from], ['touchMove', to], ['touchEnd', 0]]) {
        await client.send('Input.dispatchTouchEvent', {type, touchPoints: x ? [{x, y:300}] : []});
      }
      await expect(caption).toContainText(expected);
    }
  } else {
    await page.keyboard.press('ArrowLeft');
    await expect(caption).toContainText('10 / 10');
    await page.keyboard.press('ArrowRight');
    await expect(caption).toContainText('01 / 10');
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#lightbox')).toBeHidden();
});

test('Navigation, prices, reviews and responsive layouts', async ({ page, isMobile }) => {
  if (isMobile) {
    await page.click('#menuToggle');
    await expect(page.locator('#mobileNav')).toBeVisible();
    await page.click('#mobileNav a[href="#price"]');
    await expect(page.locator('#mobileNav')).toBeHidden();
  } else {
    await page.click('.desktop-nav a[href="#price"]');
  }
  await expect(page.locator('#price')).toBeInViewport();
  await expect(page.locator('#reviews blockquote:visible')).toHaveCount(2);
  await page.click('.more-reviews summary');
  await expect(page.locator('#reviews blockquote:visible')).toHaveCount(4);
  const rating = await page.innerText('.rating-link strong');
  await expect(page.locator('.rating-link')).toHaveAccessibleName(new RegExp(rating));
  for (const [width, height] of isMobile ? [[320,568],[360,720],[390,844],[430,932]]
    : [[768,1024],[1024,768],[1200,800],[1440,900]]) {
    await page.setViewportSize({width, height});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const selector of ['.hero-book', '#bookingExtras', '#bookingForm button', '.rating-link']) {
      const box = await page.locator(selector).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    }
  }
});
