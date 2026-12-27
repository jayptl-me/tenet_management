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
const isMain = (u) =>
  u.pathname.endsWith('/api/v1/visitors') && u.searchParams.get('limit') === '25';
const isCount = (u) =>
  u.pathname.endsWith('/api/v1/visitors') && u.searchParams.get('limit') === '1';
// filtered empty state
await page.goto('http://localhost:3000/visitors?search=no-such-visitor-20261202', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3600);
let text = await textOf(page);
check('visitors-list-empty-filtered', text.includes('No visitor in this view'), text.slice(0, 900));
await captureBoth(page, 'people-admin-visitors-list-empty');
// loading the main list must not render empty copy
await page.route('**/api/v1/visitors?*', async (r) => {
  const u = new URL(r.request().url());
  if (!isMain(u)) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      success: true,
      data: [],
      meta: { total: 0, page: 1, limit: 25, totalPages: 0 },
    }),
  });
});
await page.goto('http://localhost:3000/visitors', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
text = await textOf(page);
check(
  'visitors-list-loading-visible',
  !text.includes('No visitor has been registered yet'),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-visitors-list-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// server failure is visible and never an empty table
await page.route('**/api/v1/visitors?*', (r) => {
  const u = new URL(r.request().url());
  return isMain(u)
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced visitors list failure' },
        }),
      })
    : r.continue();
});
await page.goto('http://localhost:3000/visitors?search=error-edge', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(6200);
text = await textOf(page);
check(
  'visitors-list-error-visible',
  text.includes('forced visitors list failure') && !text.includes('No visitor in this view'),
  text.slice(0, 1200),
);
await captureBoth(page, 'people-admin-visitors-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial: rows load but the status-count reads fail; the page must say so exactly
await page.route('**/api/v1/visitors?*', (r) => {
  const u = new URL(r.request().url());
  return isCount(u)
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced visitor count failure' },
        }),
      })
    : r.continue();
});
await page.goto('http://localhost:3000/visitors', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6800);
text = await textOf(page);
check(
  'visitors-list-partial-count-visible',
  text.includes('forced visitor count failure') && /Register Visitor/.test(text),
  text.slice(0, 1500),
);
await captureBoth(page, 'people-admin-visitors-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// invalid impossible status in the URL is normalized safely
await page.goto('http://localhost:3000/visitors?status=not-a-real-state', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'visitors-list-impossible-filter-safe',
  /Visitors/.test(text) && !text.includes('not-a-real-state') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-visitors-list-impossible');
await finishSpine(browser, result, 'visitorsListEdgeWalk');
