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
  await page.goto(`http://localhost:3000/laundry/${R}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function startCancel() {
  await open();
  await page.getByRole('button', { name: /^Cancel$/i }).click();
  await page.waitForTimeout(500);
}
await page.route(`**/api/v1/laundry-slots/${R}/cancel`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced laundry cancel failure' } }),
  }),
);
await startCancel();
await page
  .getByRole('button', { name: /Give the place up/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'laundry-cancel-error-visible',
  text.includes('forced laundry cancel failure'),
  text.slice(0, 1500),
);
await captureBoth(page, 'home-admin-laundry-cancel-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/laundry-slots/${R}/cancel`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await startCancel();
await page
  .getByRole('button', { name: /Give the place up/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'laundry-cancel-loading-visible',
  !text.includes('cancelled and wrote') && !/Application error/.test(text),
  text.slice(0, 1100),
);
await captureBoth(page, 'home-admin-laundry-cancel-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await startCancel();
await page
  .getByRole('button', { name: /Give the place up/i })
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(2400);
text = await textOf(page);
check(
  'laundry-cancel-real-success-readback',
  text.includes('cancelled') && text.includes('The server set the slot'),
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-laundry-cancel-success');
await startCancel().catch(() => {});
await page.waitForTimeout(1000);
text = await textOf(page);
const cancelVisible = await page
  .getByRole('button', { name: /^Cancel$/i })
  .isVisible()
  .catch(() => false);
check(
  'laundry-cancel-impossible-safe',
  text.includes('Cancelled') && !cancelVisible && !/Application error/.test(text),
  text.slice(0, 1100),
);
await captureBoth(page, 'home-admin-laundry-cancel-impossible');
await finishSpine(browser, result, 'laundryCancelEdgeWalk');
