#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const E = '6b0f017f6451557b52b3e44b';
const MISSING = '6b0f00000000000000000990';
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
// success: edit action and conversion handoff are reachable without submitting anything
await open();
let text = await textOf(page);
const editCount = await page.getByRole('button', { name: /Edit/i }).count();
const convertCount = await page.getByRole('button', { name: /Convert to Tenant/i }).count();
check(
  'enquiries-crosslink-success-actions',
  editCount > 0 && convertCount > 0 && text.includes('Audit Spine Enquiry'),
  `edit=${editCount} convert=${convertCount}\n${text.slice(0, 1600)}`,
);
await captureBoth(page, 'people-admin-enquiries-crosslink-success');
await page
  .getByRole('button', { name: /Convert to Tenant/i })
  .first()
  .click();
await page.waitForTimeout(2500);
text = await textOf(page);
check(
  'enquiries-crosslink-success-convert-prefill',
  page.url().includes('/tenants/new') &&
    page.url().includes('enquiryId=') &&
    (await page
      .getByLabel(/Full name/i)
      .inputValue()
      .catch(() => '')) === 'Audit Spine Enquiry',
  `url=${page.url()}\n${text.slice(0, 1400)}`,
);
// loading never exposes false actions or missing state
await page.route(`**/api/v1/enquiries/${E}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(E, 1300);
text = await textOf(page);
check(
  'enquiries-crosslink-loading-no-false-actions',
  !text.includes('No Enquiry found') &&
    (await page.getByRole('button', { name: /Convert to Tenant/i }).count()) === 0 &&
    !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-enquiries-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// target read failure is exact and actions stay hidden
await page.route(`**/api/v1/enquiries/${E}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced enquiry crosslink failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'enquiries-crosslink-error-visible',
  text.includes('forced enquiry crosslink failure') &&
    (await page.getByRole('button', { name: /Convert to Tenant/i }).count()) === 0,
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-enquiries-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id exposes no cross-link actions
await open(MISSING);
text = await textOf(page);
check(
  'enquiries-crosslink-impossible-safe',
  /no enquiry found|enquiry not found|not found/i.test(text) &&
    (await page.getByRole('button', { name: /Convert to Tenant/i }).count()) === 0,
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-enquiries-crosslink-impossible');
await finishSpine(browser, result, 'enquiriesCrosslinkEdgeWalk');
