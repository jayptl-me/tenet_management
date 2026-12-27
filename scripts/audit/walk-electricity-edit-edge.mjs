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
const apiDetail = `**/api/v1/electricity/${BILL}`;
// Loading the existing bill into the edit form.
await page.route(apiDetail, async (route) => {
  if (route.request().method() === 'GET') {
    await new Promise((r) => setTimeout(r, 10000));
    await route.continue();
  } else await route.continue();
});
await page
  .goto(`http://localhost:3000/electricity/${BILL}/edit`, { waitUntil: 'domcontentloaded' })
  .catch(() => {});
await page.waitForTimeout(1600);
let text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'edit-loading-safe',
  /Edit\s+Electricity|Electricity/.test(text) && !/No Electricity bill found/.test(text),
  text.slice(0, 300),
);
await captureBoth(page, 'money-admin-electricity-edit-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Server read failure.
await page.route(apiDetail, (route) =>
  route.request().method() === 'GET'
    ? route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced electricity edit read failure' },
        }),
      })
    : route.continue(),
);
await page.goto(`http://localhost:3000/electricity/${BILL}/edit`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(5000);
text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'edit-read-error-visible',
  text.includes('forced electricity edit read failure'),
  text.slice(0, 400),
);
await captureBoth(page, 'money-admin-electricity-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Impossible input: current reading below previous is blocked before any server write.
await page.goto(`http://localhost:3000/electricity/${BILL}/edit`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2500);
await page
  .getByLabel(/Previous reading/i)
  .first()
  .fill('100');
await page
  .getByLabel(/Current reading/i)
  .first()
  .fill('50');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1200);
text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'edit-impossible-validation',
  /Current reading must be >= previous reading|differ by/.test(text) &&
    page.url().includes('/edit'),
  text.slice(0, 500),
);
await captureBoth(page, 'money-admin-electricity-edit-impossible');
// Success: edit notes only, leaving money readings unchanged; detail is re-read from the server.
await page.goto(`http://localhost:3000/electricity/${BILL}/edit`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2500);
const note = `Edge walk note ${new Date().toISOString()}`;
await page.getByLabel(/^Notes$/i).fill(note);
await captureBoth(page, 'money-admin-electricity-edit-filled');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/electricity/${BILL}`, { timeout: 12000 });
await page.waitForTimeout(2500);
text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'edit-success-server-detail',
  text.includes(note) || /2027-01/.test(text),
  text.slice(0, 700),
);
await captureBoth(page, 'money-admin-electricity-edit-success');
await finishSpine(browser, result, 'electricityEditEdgeWalk');
