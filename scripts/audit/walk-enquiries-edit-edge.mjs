#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const E = '6b0f017f6451557b52b3e44b';
const MISSING = '6b0f00000000000000000991';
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
  await page.goto(`http://localhost:3000/enquiries/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// delayed read never becomes a false error/form
await page.route(`**/api/v1/enquiries/${E}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(E, 1300);
let text = await textOf(page);
check(
  'enquiries-edit-loading-visible',
  !text.includes('Enquiry not found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-enquiries-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced read failure
await page.route(`**/api/v1/enquiries/${E}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced enquiry edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'enquiries-edit-error-visible',
  text.includes('forced enquiry edit read failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-enquiries-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// invalid phone blocks before PUT
await open();
await page.getByLabel(/Phone number/i).fill('12345');
let puts = 0;
await page.route(`**/api/v1/enquiries/${E}`, (r) => {
  if (r.request().method() === 'PUT') puts += 1;
  return r.continue();
});
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1400);
text = await textOf(page);
check(
  'enquiries-edit-impossible-blocked',
  /Phone is required|valid Indian mobile/i.test(text) && puts === 0,
  `puts=${puts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'people-admin-enquiries-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real edit success and detail readback
const note = `Edge enquiry correction ${Date.now()}`;
await open();
await page.getByLabel(/Staff notes/i).fill(note);
await captureBoth(page, 'people-admin-enquiries-edit-filled');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL('**/enquiries', { timeout: 12000 }).catch(() => {});
await page.waitForTimeout(1800);
await page.goto(`http://localhost:3000/enquiries/${E}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
text = await textOf(page);
check(
  'enquiries-edit-success-readback',
  text.includes(note) && text.includes('Audit Spine Enquiry'),
  `url=${page.url()}\n${text.slice(0, 1800)}`,
);
await captureBoth(page, 'people-admin-enquiries-edit-success');
// missing id safety
await open(MISSING);
text = await textOf(page);
check(
  'enquiries-edit-missing-safe',
  /no enquiry found|enquiry not found|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'enquiriesEditEdgeWalk');
