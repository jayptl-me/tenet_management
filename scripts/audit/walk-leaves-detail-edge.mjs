#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const L = '6b0f00f96451557b52b3e446';
const MISSING = '6b0f00000000000000000995';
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
async function open(id = L, wait = 3800) {
  await page.goto(`http://localhost:3000/leaves/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// delayed detail read: no false missing state
await page.route(`**/api/v1/leaves/${L}`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(L, 1500);
let text = await textOf(page);
check(
  'leaves-detail-loading-visible',
  !text.includes('The server reports no leave for this id.') && !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'people-admin-leaves-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced detail error
await page.route(`**/api/v1/leaves/${L}`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced leave detail failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'leaves-detail-error-visible',
  text.includes('forced leave detail failure'),
  text.slice(0, 1400),
);
await captureBoth(page, 'people-admin-leaves-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial audit failure must be explicit while detail renders
await page.route(`**/api/v1/audit-logs?resource=leave_application&resourceId=${L}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced leave audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'leaves-detail-partial-visible',
  text.includes('forced leave audit failure') && text.includes('Audit spine return leave'),
  text.slice(0, 2400),
);
await captureBoth(page, 'people-admin-leaves-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id safety
await open(MISSING);
text = await textOf(page);
check(
  'leaves-detail-impossible-safe',
  /no leave application found|no leave for this id|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-leaves-detail-impossible');
await finishSpine(browser, result, 'leavesDetailEdgeWalk');
