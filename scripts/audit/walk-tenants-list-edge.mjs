#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';

const result = spineResult();
const check = (name, ok, notes = '') => {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
};
const bodyText = (page) =>
  page
    .locator('body')
    .innerText()
    .catch(() => '');
const { browser, page } = await adminPage();

// Empty filtered roster.
await page.goto('http://localhost:3000/tenants?search=no-such-resident-20261202', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3200);
let text = await bodyText(page);
check(
  'tenants-list-empty-filtered',
  /No resident in this view/.test(text) && !/No residents yet/.test(text),
  text.slice(0, 700),
);
await captureBoth(page, 'people-admin-tenants-list-empty');

// Loading roster read.
await page.route('**/api/v1/tenants?*', async (route) => {
  await new Promise((resolve) => setTimeout(resolve, 10000));
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late loading probe failure' } }),
  });
});
await page.goto('http://localhost:3000/tenants', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
text = await bodyText(page);
check('tenants-list-loading-visible', !/No residents yet/.test(text), text.slice(0, 500));
await captureBoth(page, 'people-admin-tenants-list-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Server failure: explicit error, not a false empty roster.
await page.route('**/api/v1/tenants?*', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced tenants list failure' } }),
  }),
);
await page.goto('http://localhost:3000/tenants?search=error-edge', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(5600);
text = await bodyText(page);
check(
  'tenants-list-error-visible',
  text.includes('forced tenants list failure') && !/No residents yet/.test(text),
  text.slice(0, 800),
);
await captureBoth(page, 'people-admin-tenants-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Partial roster: rows render while the per-resident dues reads fail.
await page.route('**/api/v1/tenants/*/dues*', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced dues read failure' } }),
  }),
);
await page.goto('http://localhost:3000/tenants?isActive=true', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6200);
text = await bodyText(page);
check(
  'tenants-list-partial-dues-safe',
  /Rahul|Amit|resident/i.test(text) &&
    /Not reported|reading/.test(text) &&
    !/No residents yet/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-tenants-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Impossible deep-link filter value is clamped safely.
await page.goto('http://localhost:3000/tenants?status=not-a-real-state', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(4200);
text = await bodyText(page);
check(
  'tenants-list-impossible-filter-safe',
  /Tenants|Residents/.test(text) &&
    !text.includes('not-a-real-state') &&
    !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 700)}`,
);
await captureBoth(page, 'people-admin-tenants-list-impossible');
await finishSpine(browser, result, 'tenantsListEdgeWalk');
