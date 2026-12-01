#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f03296451557b52b3e463';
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
async function open(wait = 3800) {
  await page.goto(`http://localhost:3000/menus/${R}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function dialog() {
  await open();
  await page
    .getByRole('button', { name: /Delete the day/i })
    .first()
    .click();
  await page.waitForTimeout(500);
}
// forced delete failure is exact and stays on the day
await page.route(`**/api/v1/menus/${R}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced menu delete failure' } }),
      })
    : r.continue(),
);
await dialog();
await page
  .getByRole('button', { name: /Delete the day/i })
  .last()
  .click();
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'menus-delete-error-visible',
  text.includes('forced menu delete failure') && page.url().includes(`/menus/${R}`),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-menus-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held delete never claims the day is gone
await page.route(`**/api/v1/menus/${R}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await dialog();
await page
  .getByRole('button', { name: /Delete the day/i })
  .last()
  .click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'menus-delete-loading-visible',
  page.url().includes(`/menus/${R}`) &&
    !text.includes('The day was deleted') &&
    !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1100)}`,
);
await captureBoth(page, 'home-admin-menus-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'menusDeleteBoundaryWalk');
