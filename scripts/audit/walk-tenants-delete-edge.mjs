#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const TENANT = '6b0f300163af74ae04e0c25a';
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
await page.goto(`http://localhost:3000/tenants/${TENANT}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
await page.getByRole('button', { name: /Delete resident/i }).click();
await page.waitForTimeout(900);
// Forced server error proves the destructive write failure without deleting records.
await page.route(`**/api/v1/tenants/${TENANT}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced tenant delete failure' },
        }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Delete Permanently/i }).click();
await page.waitForTimeout(2600);
let text = await textOf(page);
check(
  'tenant-delete-error-visible',
  text.includes('forced tenant delete failure'),
  text.slice(0, 1100),
);
await captureBoth(page, 'people-admin-tenants-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Pending destructive write keeps the confirmation in progress; interception fulfils failure, so nothing is deleted.
await page.goto(`http://localhost:3000/tenants/${TENANT}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2600);
await page.getByRole('button', { name: /Delete resident/i }).click();
await page.waitForTimeout(900);
await page.route(`**/api/v1/tenants/${TENANT}`, async (r) => {
  if (r.request().method() === 'DELETE') {
    await new Promise((x) => setTimeout(x, 10000));
    await r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'late delete probe failure' } }),
    });
  } else await r.continue();
});
await page.getByRole('button', { name: /Delete Permanently/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'tenant-delete-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-tenants-retire-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Existing active resident exposes the danger copy before any irreversible write.
await page.goto(`http://localhost:3000/tenants/${TENANT}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
await page.getByRole('button', { name: /Delete resident/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'tenant-delete-impossible-policy-gate',
  /permanently delete/i.test(text) && /payments, invoices/i.test(text),
  text.slice(0, 1100),
);
await captureBoth(page, 'people-admin-tenants-retire-impossible');
await finishSpine(browser, result, 'tenantsDeleteEdgeWalk');
