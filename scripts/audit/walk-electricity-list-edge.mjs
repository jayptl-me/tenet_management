#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const result = spineResult();
const check = (name, ok, notes = '') => {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
};
const { browser, page } = await adminPage();
// Empty: a real server-filtered month with no bill.
await page.goto('http://localhost:3000/electricity?month=1900-01', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2500);
const emptyText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check('empty-filtered-list', emptyText.includes('No bill in this view'), emptyText.slice(0, 500));
check(
  'empty-clear-filter-action',
  await page
    .getByRole('button', { name: /Clear the filters/i })
    .isVisible()
    .catch(() => false),
  '',
);
await captureBoth(page, 'money-admin-electricity-list-empty');
// Loading: hold the list request and capture the pending table state.
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/electricity?**', async (route) => {
  await new Promise((r) => setTimeout(r, 10000));
  await route.continue();
});
const loadingNav = page.goto('http://localhost:3000/electricity', {
  waitUntil: 'domcontentloaded',
});
await loadingNav.catch(() => {});
await page.waitForTimeout(1600);
check(
  'loading-pending-list',
  await page
    .locator('body')
    .innerText()
    .then((t) => /Electricity/.test(t) && !/No electricity bill yet/.test(t))
    .catch(() => false),
  '',
);
await captureBoth(page, 'money-admin-electricity-list-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Error: server failure is shown as an error, not as a false empty ledger.
await page.route('**/electricity?**', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced electricity list failure' } }),
  }),
);
await page.goto('http://localhost:3000/electricity', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6500);
const errText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'error-banner-visible',
  /forced electricity list failure|Something went wrong|error/i.test(errText),
  errText.slice(0, 500),
);
check('error-not-false-empty', !/No electricity bill yet/.test(errText), errText.slice(0, 500));
await captureBoth(page, 'money-admin-electricity-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Impossible input: malformed filter values are ignored rather than crashing or lying.
await page.goto('http://localhost:3000/electricity?status=bogus&month=not-a-month', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3000);
const impossibleText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'impossible-filter-safe',
  /2027-01/.test(impossibleText) && !/No bill in this view/.test(impossibleText),
  impossibleText.slice(0, 500),
);
await captureBoth(page, 'money-admin-electricity-list-impossible');
await finishSpine(browser, result, 'electricityListEdgeWalk');
