#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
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
async function open(q = '', wait = 4300) {
  await page.goto(`http://localhost:3000/attendance${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
const mainAttendance = (url) =>
  url.pathname.endsWith('/api/v1/attendance') && url.searchParams.get('limit') === '25';
// empty filtered result is explicit
await open('?search=NoSuchAttendanceResident1770000000');
let text = await textOf(page);
check(
  'attendance-list-empty-explicit',
  text.includes('No record in this view'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-attendance-list-empty');
// loading the ledger does not render false empty
await page.route('**/api/v1/attendance?*', async (r) => {
  const u = new URL(r.request().url());
  if (!mainAttendance(u)) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('', 1700);
text = await textOf(page);
check(
  'attendance-list-loading-not-false-empty',
  !text.includes('No attendance record yet') && !text.includes('No record in this view'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-attendance-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// main ledger error must be exact and must not fall through to empty
await page.route('**/api/v1/attendance?*', (r) => {
  const u = new URL(r.request().url());
  if (!mainAttendance(u)) return r.continue();
  return r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced attendance ledger failure' },
    }),
  });
});
await open();
text = await textOf(page);
check(
  'attendance-list-error-visible',
  text.includes('forced attendance ledger failure') &&
    !text.includes('No attendance record yet') &&
    !text.includes('No record in this view'),
  text.slice(0, 2400),
);
await captureBoth(page, 'people-admin-attendance-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial: roster read fails while the ledger succeeds; the day board cannot claim everybody is marked
await page.route('**/api/v1/tenants?*', (r) => {
  const u = new URL(r.request().url());
  if (u.searchParams.get('isActive') !== 'true') return r.continue();
  return r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced attendance roster failure' },
    }),
  });
});
await open();
text = await textOf(page);
check(
  'attendance-list-partial-visible',
  text.includes('forced attendance roster failure') &&
    !text.includes('Every active resident has a record'),
  text.slice(0, 2600),
);
await captureBoth(page, 'people-admin-attendance-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible range in a shared link is explained rather than silently empty
await open('?fromDate=2026-12-31&toDate=2026-12-01');
text = await textOf(page);
check(
  'attendance-list-impossible-explained',
  /From date must be on or before To date/i.test(text),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-attendance-list-impossible');
await finishSpine(browser, result, 'attendanceListEdgeWalk');
