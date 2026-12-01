#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f069c070838d64cc7bf58';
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
async function open(wait = 4200) {
  await page.goto('http://localhost:3000/meals', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function dialog() {
  await open();
  const row = page.locator('tr').filter({ hasText: 'Audit edge meal correction' }).first();
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(600);
}
// forced delete failure is exact and the rating remains listed
await page.route(`**/api/v1/meals/${R}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced meal delete failure' } }),
      })
    : r.continue(),
);
await dialog();
await page
  .getByRole('button', { name: /Delete the rating/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'meals-delete-error-visible',
  text.includes('forced meal delete failure') && text.includes('Audit edge meal correction'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-meals-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held delete never claims the rating is gone
await page.route(`**/api/v1/meals/${R}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await dialog();
await page
  .getByRole('button', { name: /Delete the rating/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'meals-delete-loading-visible',
  !text.includes('The server deleted the rating') && !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-meals-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'mealsDeleteBoundaryWalk');
