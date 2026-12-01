#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const D = '2100-01-04';
const result = spineResult();
const check = (n, ok, notes = '') => {
  ok ? result.passed++ : (result.failed++, result.notes.push(`${n}: ${notes}`));
};
const textOf = (p) =>
  p
    .locator('body')
    .innerText()
    .catch(() => '');
const { browser, page } = await adminPage();
async function open(date = D, wait = 2600) {
  await page.goto(`http://localhost:3000/menus/new?date=${date}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
async function fillDish() {
  await page.getByLabel(/Breakfast dish 1 name/i).fill('Audit Edge Khichdi');
}
// forced create write failure is exact
await page.route('**/api/v1/menus', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced menu create failure' } }),
      })
    : r.continue(),
);
await open();
await fillDish();
await page.getByRole('button', { name: /Save the day/i }).click();
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'menus-create-error-visible',
  text.includes('forced menu create failure') && page.url().includes('/menus/new'),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-menus-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held create write never leaves or claims success
await page.route('**/api/v1/menus', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillDish();
await page.getByRole('button', { name: /Save the day/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'menus-create-loading-visible',
  page.url().includes('/menus/new') &&
    !text.includes('The day was planned') &&
    !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1100)}`,
);
await captureBoth(page, 'home-admin-menus-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// an all-empty menu is blocked locally with no write
let posts = 0;
await page.route('**/api/v1/menus', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByRole('button', { name: /Save the day/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'menus-create-impossible-blocked',
  posts === 0 && text.includes('At least one dish with a name is required'),
  `posts=${posts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-menus-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'menusCreateEdgeWalk');
