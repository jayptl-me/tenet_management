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
async function open(path = '/laundry', wait = 4600) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open('/laundry?slotDate=2100-01-04');
let text = await textOf(page);
check(
  'laundry-list-empty-visible',
  /No slot in this view|No laundry slot/i.test(text),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-laundry-list-empty');
await page.route('**/api/v1/laundry-slots?*', async (r) => {
  if (r.request().method() !== 'GET' || r.request().url().includes('limit=100'))
    return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('/laundry?slotDate=2100-01-04', 1400);
text = await textOf(page);
check(
  'laundry-list-loading-visible',
  !/No slot in this view|No laundry slot/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-laundry-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/laundry-slots?*page=1&limit=25*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced laundry ledger failure' } }),
  }),
);
await open('/laundry');
text = await textOf(page);
check(
  'laundry-list-error-visible',
  text.includes('forced laundry ledger failure') && !text.includes('No laundry slot is booked yet'),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-laundry-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/laundry-slots?*limit=100*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced laundry set failure' } }),
  }),
);
await open('/laundry');
text = await textOf(page);
check(
  'laundry-list-partial-visible',
  text.includes('forced laundry set failure') && text.includes('The whole set could not be read'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-laundry-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'laundryListEdgeWalk');
