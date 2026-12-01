#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const E = '6b0f017f6451557b52b3e44b';
const MISSING = '6b0f00000000000000000992';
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
async function open(id = E, wait = 3600) {
  await page.goto(`http://localhost:3000/enquiries/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/enquiries/${E}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(E, 1500);
let text = await textOf(page);
check(
  'enquiries-detail-loading-visible',
  !text.includes('Enquiry not found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-enquiries-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/enquiries/${E}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced enquiry detail failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'enquiries-detail-error-visible',
  text.includes('forced enquiry detail failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-enquiries-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(MISSING);
text = await textOf(page);
check(
  'enquiries-detail-impossible-safe',
  /no enquiry found|enquiry not found|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-enquiries-detail-impossible');
await finishSpine(browser, result, 'enquiriesDetailEdgeWalk');
