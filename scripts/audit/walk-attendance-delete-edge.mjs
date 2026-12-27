#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const A = '6b0f188bde1a9f0078a1e62f';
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
  await page.goto(`http://localhost:3000/attendance/${A}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3800);
  await page.getByRole('button', { name: /^Delete$/i }).click();
  await page.waitForTimeout(900);
}
// forced failure: intercepted before the server, so no attendance record is deleted
await openConfirm();
await page.route(`**/api/v1/attendance/${A}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced attendance delete failure' },
        }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Delete the record/i }).click();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'attendance-delete-error-visible',
  text.includes('forced attendance delete failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-attendance-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending write: aborted before it can mutate
await openConfirm();
await page.route(`**/api/v1/attendance/${A}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Delete the record/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'attendance-delete-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-attendance-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'attendanceDeleteEdgeWalk');
