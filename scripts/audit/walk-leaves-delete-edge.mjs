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
async function openConfirm() {
  await page.goto('http://localhost:3000/leaves?status=cancelled', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(4200);
  const row = page.locator('tr', { hasText: 'Edge cancel proof leave' }).first();
  await row.getByRole('button', { name: /^Delete$/i }).click();
  await page.waitForTimeout(700);
}
// forced failure: intercepted before the server, so no leave record is deleted
await openConfirm();
await page.route(`**/api/v1/leaves/${L}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced leave delete failure' } }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Delete the record/i }).click();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'leaves-delete-error-visible',
  text.includes('forced leave delete failure'),
  text.slice(0, 1600),
);
await captureBoth(page, 'people-admin-leaves-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending write: aborted before it can mutate
await openConfirm();
await page.route(`**/api/v1/leaves/${L}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Delete the record/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'leaves-delete-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-leaves-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'leavesDeleteEdgeWalk');
