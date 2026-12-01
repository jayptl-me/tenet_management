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

// Empty state for a real filtered view.
await page.goto('http://localhost:3000/assets?search=no-such-asset-20261201', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2800);
let text = await bodyText(page);
check(
  'assets-list-empty-filtered',
  /No asset in this view/.test(text) && !/No assets yet/.test(text),
  text.slice(0, 700),
);
await captureBoth(page, 'money-admin-assets-list-empty');

// Loading state with the register read held pending.
await page.route('**/api/v1/assets?*', async (route) => {
  await new Promise((resolve) => setTimeout(resolve, 10000));
  await route.continue();
});
await page.goto('http://localhost:3000/assets', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
text = await bodyText(page);
check('assets-list-loading-visible', !/No assets yet/.test(text), text.slice(0, 500));
await captureBoth(page, 'money-admin-assets-list-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Server failure: the register must not pretend to be empty.
await page.route('**/api/v1/assets?*', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced assets list failure' } }),
  }),
);
await page.goto('http://localhost:3000/assets?search=error-edge', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(5200);
text = await bodyText(page);
check(
  'assets-list-error-visible',
  text.includes('forced assets list failure') && !/No assets yet/.test(text),
  text.slice(0, 800),
);
await captureBoth(page, 'money-admin-assets-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Partial state: the register rows render while one server clock set fails.
await page.route('**/api/v1/assets/low-stock*', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced low stock clock failure' } }),
  }),
);
await page.goto('http://localhost:3000/assets', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5200);
text = await bodyText(page);
check(
  'assets-list-partial-visible',
  text.includes('forced low stock clock failure') && !/No assets yet/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'money-admin-assets-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Impossible filter state in a shared/deep link is clamped rather than crashing.
await page.goto('http://localhost:3000/assets?status=not-a-real-state', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3600);
text = await bodyText(page);
check(
  'assets-list-impossible-filter-safe',
  /Assets/.test(text) && !text.includes('not-a-real-state') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 700)}`,
);
await captureBoth(page, 'money-admin-assets-list-impossible');
await finishSpine(browser, result, 'assetsListEdgeWalk');
