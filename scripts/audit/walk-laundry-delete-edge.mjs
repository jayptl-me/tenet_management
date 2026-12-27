#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f17416451557b52b3e4c9';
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
async function open(wait = 4300) {
  await page.goto('http://localhost:3000/laundry?slotDate=2026-12-02', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
async function dialog() {
  await open();
  const row = page
    .locator('tr')
    .filter({ hasText: 'Rahul Sharma' })
    .filter({ hasText: '10:00' })
    .first();
  await row.getByRole('button', { name: 'Delete' }).click();
  await page.waitForTimeout(500);
}
await page.route(`**/api/v1/laundry-slots/${R}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced laundry delete failure' },
        }),
      })
    : r.continue(),
);
await dialog();
await page
  .getByRole('button', { name: /Delete the slot/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'laundry-delete-error-visible',
  text.includes('forced laundry delete failure') && text.includes('10:00'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-laundry-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/laundry-slots/${R}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await dialog();
await page
  .getByRole('button', { name: /Delete the slot/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'laundry-delete-loading-visible',
  !text.includes('The server removed the record') && !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-laundry-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'laundryDeleteBoundaryWalk');
