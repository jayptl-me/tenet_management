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
async function open() {
  await page.goto('http://localhost:3000/enquiries/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
}
async function fill(phone = '+919812345670') {
  await page.getByLabel(/^Name$/i).fill('Edge Enquiry Proof');
  await page.getByLabel(/^Phone$/i).fill(phone);
  await page.getByLabel(/^Email$/i).fill('edge.enquiry@example.com');
  await page.getByLabel(/Initial Message/i).fill('Edge enquiry proof');
}
// forced POST failure
await open();
await fill();
await page.route('**/api/v1/enquiries', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced enquiry create failure' },
        }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Save Enquiry/i }).click();
await page.waitForTimeout(2400);
let text = await textOf(page);
check(
  'enquiries-create-error-visible',
  text.includes('forced enquiry create failure'),
  text.slice(0, 1400),
);
await captureBoth(page, 'people-admin-enquiries-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// delayed POST stays in progress and is aborted before mutation
await open();
await fill();
await page.route('**/api/v1/enquiries', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Save Enquiry/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'enquiries-create-loading-visible',
  /Saving|Save Enquiry/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-enquiries-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// invalid phone is refused before POST
await open();
await fill('12345');
let posts = 0;
await page.route('**/api/v1/enquiries', (r) => {
  if (r.request().method() === 'POST') posts += 1;
  return r.continue();
});
await page.getByRole('button', { name: /Save Enquiry/i }).click();
await page.waitForTimeout(1500);
text = await textOf(page);
check(
  'enquiries-create-impossible-blocked',
  /Phone is required|valid Indian mobile/i.test(text) && posts === 0,
  `posts=${posts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'people-admin-enquiries-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'enquiriesCreateEdgeWalk');
