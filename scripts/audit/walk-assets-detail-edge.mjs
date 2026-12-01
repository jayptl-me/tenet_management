#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';

const ASSET = '6b0efc8c6451557b52b3e40d';
const MISSING = '6b0efc8c6451557b52b3ffff';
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

// Loading state with the detail read held pending.
await page.route(`**/api/v1/assets/${ASSET}`, async (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  await new Promise((resolve) => setTimeout(resolve, 10000));
  await route.continue();
});
await page.goto(`http://localhost:3000/assets/${ASSET}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
let text = await bodyText(page);
check('asset-detail-loading-visible', !/not found|No asset/i.test(text), text.slice(0, 500));
await captureBoth(page, 'money-admin-assets-detail-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Server failure state.
await page.route(`**/api/v1/assets/${ASSET}`, (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  return route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced asset detail failure' } }),
  });
});
await page.goto(`http://localhost:3000/assets/${ASSET}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5600);
text = await bodyText(page);
check(
  'asset-detail-error-visible',
  text.includes('forced asset detail failure') && !/No assets yet/.test(text),
  text.slice(0, 800),
);
await captureBoth(page, 'money-admin-assets-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Partial state: the asset core renders while its audit trail read fails.
await page.route('**/api/v1/audit-logs?*', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced asset audit failure' } }),
  }),
);
await page.goto(`http://localhost:3000/assets/${ASSET}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5200);
text = await bodyText(page);
check(
  'asset-detail-partial-visible',
  /Audit Spine Asset 20261201/.test(text) && text.includes('forced asset audit failure'),
  text.slice(0, 1000),
);
await captureBoth(page, 'money-admin-assets-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Impossible state: a valid-shaped but nonexistent id gets a truthful not-found outcome.
await page.goto(`http://localhost:3000/assets/${MISSING}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5200);
text = await bodyText(page);
check(
  'asset-detail-impossible-safe',
  /No Asset found|not found|could not be found|does not exist/i.test(text) &&
    !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-assets-detail-impossible');
await finishSpine(browser, result, 'assetsDetailEdgeWalk');
