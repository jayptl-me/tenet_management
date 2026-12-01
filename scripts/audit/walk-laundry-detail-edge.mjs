#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f17416451557b52b3e4c9',
  M = '6b0f00000000000000000978';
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
async function open(id = R, wait = 4300) {
  await page.goto(`http://localhost:3000/laundry/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/laundry-slots/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'laundry-detail-loading-visible',
  !text.includes('reports no laundry slot') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-laundry-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/laundry-slots/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced laundry detail failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'laundry-detail-error-visible',
  text.includes('forced laundry detail failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-laundry-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/audit-logs?resource=laundry_slot*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced laundry audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'laundry-detail-partial-visible',
  text.includes('forced laundry audit failure') && text.includes('10:00'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-laundry-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
check(
  'laundry-detail-impossible-safe',
  /No Laundry slot found|reports no laundry slot|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-laundry-detail-impossible');
await finishSpine(browser, result, 'laundryDetailEdgeWalk');
