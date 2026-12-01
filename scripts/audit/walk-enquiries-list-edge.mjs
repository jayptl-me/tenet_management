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
const mainList = (u) =>
  u.pathname.endsWith('/api/v1/enquiries') && u.searchParams.get('limit') === '25';
async function open(url = 'http://localhost:3000/enquiries', wait = 4000) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// explicit filtered empty state
await open('http://localhost:3000/enquiries?search=NoSuchEnquiry1796161000000');
let text = await textOf(page);
check(
  'enquiries-list-empty-explicit',
  text.includes('No enquiries found') && text.includes('Try adjusting your search or filters'),
  text.slice(0, 1600),
);
await captureBoth(page, 'people-admin-enquiries-list-empty');
// delayed list read stays loading, never false-empty
await page.route('**/api/v1/enquiries?*', async (r) => {
  const u = new URL(r.request().url());
  if (!mainList(u)) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('http://localhost:3000/enquiries', 1500);
text = await textOf(page);
check(
  'enquiries-list-loading-visible',
  !text.includes('No enquiries found') && !/Application error/.test(text),
  text.slice(0, 1600),
);
await captureBoth(page, 'people-admin-enquiries-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced list error exact, never false-empty
await page.route('**/api/v1/enquiries?*', (r) => {
  const u = new URL(r.request().url());
  return mainList(u)
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced enquiries list failure' },
        }),
      })
    : r.continue();
});
await open();
text = await textOf(page);
check(
  'enquiries-list-error-visible',
  text.includes('forced enquiries list failure') && !text.includes('No enquiries found'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-enquiries-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// stats failure is explicit while rows render
await page.route('**/api/v1/enquiries/stats*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced enquiry stats failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'enquiries-list-partial-visible',
  text.includes('forced enquiry stats failure') && text.includes('New Enquiry'),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-enquiries-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// inverted valid date range is explained by the shared control
await open('http://localhost:3000/enquiries?fromDate=2026-12-10&toDate=2026-12-01', 2800);
text = await textOf(page);
check(
  'enquiries-list-impossible-explained',
  text.includes('From date must be on or before To date.'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-enquiries-list-impossible');
await finishSpine(browser, result, 'enquiriesListEdgeWalk');
