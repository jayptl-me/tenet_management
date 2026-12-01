#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const A = '6b0f188bde1a9f0078a1e62f';
const MISSING = '6b0f00000000000000000997';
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
async function open(id = A, wait = 4300) {
  await page.goto(`http://localhost:3000/attendance/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// loading the detail does not render false content
await page.route(`**/api/v1/attendance/${A}`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(A, 1500);
let text = await textOf(page);
check(
  'attendance-detail-loading-safe',
  /loading|reading|Attendance/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-attendance-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// main read failure is exact
await page.route(`**/api/v1/attendance/${A}`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced attendance detail failure' },
    }),
  }),
);
await open();
text = await textOf(page);
check(
  'attendance-detail-error-visible',
  text.includes('forced attendance detail failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-attendance-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial: record renders while its audit trail failure is explicit
await page.route(`**/api/v1/audit-logs?resource=attendance&resourceId=${A}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced attendance audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'attendance-detail-partial-visible',
  text.includes('Rahul Sharma') &&
    text.includes('forced attendance audit failure') &&
    !text.includes('The server holds no write entry for this record'),
  text.slice(0, 2400),
);
await captureBoth(page, 'people-admin-attendance-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible id is safe
await open(MISSING);
text = await textOf(page);
check(
  'attendance-detail-impossible-safe',
  /no attendance|not found|reports no/i.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-attendance-detail-impossible');
await finishSpine(browser, result, 'attendanceDetailEdgeWalk');
