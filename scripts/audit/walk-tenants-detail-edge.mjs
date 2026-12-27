#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';

const TENANT = '6b0ee20236b9fb7376debe64';
const MISSING = '6b0ee20236b9fb7376deffff';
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

// Detail loading.
await page.route(`**/api/v1/tenants/${TENANT}`, async (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  await new Promise((resolve) => setTimeout(resolve, 10000));
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late loading probe failure' } }),
  });
});
await page.goto(`http://localhost:3000/tenants/${TENANT}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
let text = await bodyText(page);
check(
  'tenant-detail-loading-visible',
  !/No Tenant found|Application error/i.test(text),
  text.slice(0, 500),
);
await captureBoth(page, 'people-admin-tenants-detail-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Core detail server failure.
await page.route(`**/api/v1/tenants/${TENANT}`, (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  return route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced tenant detail failure' } }),
  });
});
await page.goto(`http://localhost:3000/tenants/${TENANT}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5600);
text = await bodyText(page);
check(
  'tenant-detail-error-visible',
  text.includes('forced tenant detail failure') && !/No residents yet/.test(text),
  text.slice(0, 800),
);
await captureBoth(page, 'people-admin-tenants-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Partial detail: resident core renders while money/related reads fail and degrade truthfully.
await page.route(`**/api/v1/tenants/${TENANT}/dues*`, (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced tenant dues failure' } }),
  }),
);
await page.route(`**/api/v1/tenants/${TENANT}/payments*`, (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced tenant payments failure' } }),
  }),
);
await page.goto(`http://localhost:3000/tenants/${TENANT}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6200);
text = await bodyText(page);
check(
  'tenant-detail-partial-safe',
  /Rahul Sharma/.test(text) && /Not reported|no payment|No payment|reading/i.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'people-admin-tenants-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Valid-shaped but nonexistent resident id.
await page.goto(`http://localhost:3000/tenants/${MISSING}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5600);
text = await bodyText(page);
check(
  'tenant-detail-impossible-safe',
  /No Tenant found|not found|could not be found|does not exist/i.test(text) &&
    !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'people-admin-tenants-detail-impossible');
await finishSpine(browser, result, 'tenantsDetailEdgeWalk');
