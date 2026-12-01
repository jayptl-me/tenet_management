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
async function open(path = '', wait = 5000) {
  await page.goto(`http://localhost:3000/complaints${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open('?search=no-such-complaint-edge-2026');
let text = await textOf(page);
check(
  'complaints-list-empty-visible',
  text.includes('No complaints found') && text.includes('No complaints match'),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-complaints-list-empty');
await page.route('**/api/v1/complaints?*', async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('', 1500);
text = await textOf(page);
check(
  'complaints-list-loading-visible',
  !text.includes('No complaints found') && !/Application error/.test(text),
  text.slice(0, 1600),
);
await captureBoth(page, 'comms-admin-complaints-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/complaints?*', (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced complaints list failure' },
        }),
      })
    : r.continue(),
);
await open('', 8500);
text = await textOf(page);
check(
  'complaints-list-error-visible',
  text.includes('forced complaints list failure') &&
    !text.includes('No complaints found') &&
    !/Open Tickets\n0/.test(text),
  text.slice(0, 2400),
);
await captureBoth(page, 'comms-admin-complaints-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/complaints/stats*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced complaints stats failure' } }),
  }),
);
await open('', 6000);
text = await textOf(page);
check(
  'complaints-list-partial-visible',
  text.includes('forced complaints stats failure') && text.includes('Portal spine issue'),
  text.slice(0, 2600),
);
await captureBoth(page, 'comms-admin-complaints-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'complaintsListEdgeWalk');
