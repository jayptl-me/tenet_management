#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const BILL = '6b0efc286451557b52b3e407';
const result = spineResult();
const check = (name, ok, notes = '') => {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
};
const { browser, page } = await adminPage();
// Loading: hold the real detail request.
await page.route(`**/api/v1/electricity/${BILL}`, async (route) => {
  await new Promise((r) => setTimeout(r, 10000));
  await route.continue();
});
await page
  .goto(`http://localhost:3000/electricity/${BILL}`, { waitUntil: 'domcontentloaded' })
  .catch(() => {});
await page.waitForTimeout(1600);
const loadingText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'detail-loading-visible',
  /Electricity\s+Bill|Bill/.test(loadingText) &&
    !/No Electricity bill found/.test(loadingText) &&
    !/2027-01/.test(loadingText),
  loadingText.slice(0, 300),
);
await captureBoth(page, 'money-admin-electricity-detail-loading-edge');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Error: forced server failure is explicit.
await page.route(`**/api/v1/electricity/${BILL}`, (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced electricity detail failure' },
    }),
  }),
);
await page.goto(`http://localhost:3000/electricity/${BILL}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6500);
const errorText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'detail-server-error-visible',
  errorText.includes('forced electricity detail failure'),
  errorText.slice(0, 400),
);
await captureBoth(page, 'money-admin-electricity-detail-error-edge');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Partial: a server response with the bill but no invoice-crosslink payload renders safely as a partial detail.
await page.route(`**/api/v1/electricity/${BILL}`, async (route) => {
  const res = await route.fetch();
  const body = await res.json();
  if (body?.data) {
    delete body.data.chargedInvoices;
    delete body.data.invoices;
  }
  await route.fulfill({
    status: res.status(),
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
});
await page.goto(`http://localhost:3000/electricity/${BILL}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3500);
const partialText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'detail-partial-safe',
  /2027-01/.test(partialText) && !/Electricity bill not found/.test(partialText),
  partialText.slice(0, 500),
);
await captureBoth(page, 'money-admin-electricity-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Impossible: a well-formed id that does not exist lands on the not-found state, not a crash.
await page.goto('http://localhost:3000/electricity/64f000000000000000000000', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3500);
const impossibleText = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'detail-impossible-not-found',
  /No Electricity bill found|Electricity bill not found/.test(impossibleText),
  impossibleText.slice(0, 400),
);
await captureBoth(page, 'money-admin-electricity-detail-impossible');
await finishSpine(browser, result, 'electricityDetailEdgeWalk');
