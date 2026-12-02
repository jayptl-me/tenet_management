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
async function open(wait = 4300) {
  await page.goto('http://localhost:3000/notices', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open();
await page.getByPlaceholder(/Search by title/i).fill('no-such-notice-edge-2026');
await page.waitForTimeout(1400);
let text = await textOf(page);
check(
  'notices-list-empty-visible',
  text.includes('No notices found') || text.includes('No notices'),
  text.slice(0, 1500),
);
await captureBoth(page, 'comms-admin-notices-list-empty');
await page.route('**/api/v1/notices?*', async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(1400);
text = await textOf(page);
check(
  'notices-list-loading-visible',
  !text.includes('No notices') && !/Application error/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'comms-admin-notices-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/notices?*', (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced notices list failure' } }),
      })
    : r.continue(),
);
await open(8500);
text = await textOf(page);
check(
  'notices-list-error-visible',
  text.includes('forced notices list failure') && !text.includes('No notices'),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-notices-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'noticesListEdgeWalk');
