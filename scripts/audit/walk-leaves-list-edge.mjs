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
const leaveMain = (u) =>
  u.pathname.endsWith('/api/v1/leaves') &&
  u.searchParams.get('limit') === '100' &&
  u.searchParams.get('status') === 'pending';
async function open(url = 'http://localhost:3000/leaves', wait = 4200) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// explicit filtered empty state
await open('http://localhost:3000/leaves?search=NoSuchResidentLeave1796160000000');
let text = await textOf(page);
check(
  'leaves-list-empty-explicit',
  text.includes('No request is waiting under these filters'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-leaves-list-empty');
// pending queue read must stay loading, never false-empty
await page.route('**/api/v1/leaves?*', async (r) => {
  const u = new URL(r.request().url());
  if (!leaveMain(u)) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('http://localhost:3000/leaves', 1600);
text = await textOf(page);
check(
  'leaves-list-loading-visible',
  text.includes('Loading the queue...') && !text.includes('Nothing is waiting for an answer'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-leaves-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced queue error is exact and never false-empty
await page.route('**/api/v1/leaves?*', (r) => {
  const u = new URL(r.request().url());
  return leaveMain(u)
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced leaves queue failure' } }),
      })
    : r.continue();
});
await open();
text = await textOf(page);
check(
  'leaves-list-error-visible',
  text.includes('forced leaves queue failure') &&
    !text.includes('Nothing is waiting for an answer'),
  text.slice(0, 2000),
);
await captureBoth(page, 'people-admin-leaves-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// count failure is explicit while queue rows render
await page.route('**/api/v1/leaves?*', (r) => {
  const u = new URL(r.request().url());
  return u.pathname.endsWith('/api/v1/leaves') && u.searchParams.get('limit') === '1'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced leaves count failure' } }),
      })
    : r.continue();
});
await open();
text = await textOf(page);
check(
  'leaves-list-partial-visible',
  text.includes('forced leaves count failure') && text.includes('Waiting for a decision'),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-leaves-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible date order is explained by the shared range control
await open('http://localhost:3000/leaves?fromDate=2026-12-10&toDate=2026-12-01', 2800);
text = await textOf(page);
check(
  'leaves-list-impossible-explained',
  text.includes('From date must be on or before To date.'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-leaves-list-impossible');
await finishSpine(browser, result, 'leavesListEdgeWalk');
