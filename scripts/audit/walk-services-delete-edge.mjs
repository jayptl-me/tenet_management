#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const S = '6b0f46e863af74ae04e0c2db';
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
  await page.goto(`http://localhost:3000/services/${S}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function dialog() {
  await open();
  await page
    .getByRole('button', { name: /Remove the row/i })
    .first()
    .click();
  await page.waitForTimeout(500);
}
// forced delete failure is exact and stays truthful
await page.route(`**/api/v1/services/${S}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced service delete failure' },
        }),
      })
    : r.continue(),
);
await dialog();
await page
  .getByRole('button', { name: /Remove the row/i })
  .last()
  .click();
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'services-delete-error-visible',
  text.includes('forced service delete failure') && page.url().includes(`/services/${S}`),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-services-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held delete never claims the row is gone
await page.route(`**/api/v1/services/${S}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await dialog();
await page
  .getByRole('button', { name: /Remove the row/i })
  .last()
  .click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'services-delete-loading-visible',
  page.url().includes(`/services/${S}`) &&
    !text.includes('row was removed') &&
    !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1100)}`,
);
await captureBoth(page, 'home-admin-services-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'servicesDeleteBoundaryWalk');
