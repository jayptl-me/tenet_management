#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const L = '6b0f3e8463af74ae04e0c2b5';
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
async function open() {
  await page.goto(`http://localhost:3000/leaves/${L}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3800);
}
async function openConfirm() {
  await open();
  await page.getByRole('button', { name: /^Cancel$/i }).click();
  await page.waitForTimeout(700);
}
// forced cancellation failure: intercepted before mutation
await openConfirm();
await page.route(`**/api/v1/leaves/${L}/cancel`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced leave cancel failure' } }),
  }),
);
await page.getByRole('button', { name: /Cancel the request/i }).click();
await page.waitForTimeout(2500);
let text = await textOf(page);
check(
  'leaves-cancel-error-visible',
  text.includes('forced leave cancel failure'),
  text.slice(0, 1500),
);
await captureBoth(page, 'people-admin-leaves-cancel-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// delayed cancellation stays pending and is aborted before mutation
await openConfirm();
await page.route(`**/api/v1/leaves/${L}/cancel`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Cancel the request/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'leaves-cancel-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-leaves-cancel-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real cancellation success on the disposable local fixture
await openConfirm();
await page.getByRole('button', { name: /Cancel the request/i }).click();
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'leaves-cancel-success-visible',
  /cancelled/i.test(text) && text.includes('Edge cancel proof leave'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-leaves-cancel-success');
// impossible repeat: cancelled leave exposes no cancel control
await open();
text = await textOf(page);
check(
  'leaves-cancel-impossible-safe',
  /cancelled/i.test(text) && (await page.getByRole('button', { name: /^Cancel$/i }).count()) === 0,
  text.slice(0, 1600),
);
await captureBoth(page, 'people-admin-leaves-cancel-impossible');
await finishSpine(browser, result, 'leavesCancelEdgeWalk');
