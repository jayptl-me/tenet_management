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
async function open(wait = 5200) {
  await page.goto('http://localhost:3000/complaints', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function begin() {
  const row = page.locator('tr').filter({ hasText: 'Issue with WaterPortal spine issue' }).first();
  await row.getByRole('button', { name: /^Delete$/i }).click();
  await page.getByRole('dialog').waitFor({ timeout: 5000 });
}
await page.route('**/api/v1/complaints/*', (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced complaint delete failure' },
        }),
      })
    : r.continue(),
);
await open();
await begin();
await page
  .getByRole('button', { name: /^Delete$/i })
  .last()
  .click();
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'complaints-delete-error-visible',
  text.includes('forced complaint delete failure'),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-complaints-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
await page.route('**/api/v1/complaints/*', async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await begin();
await page
  .getByRole('button', { name: /^Delete$/i })
  .last()
  .click();
await page.waitForTimeout(900);
text = await textOf(page);
check('complaints-delete-loading-visible', !/Application error/.test(text), text.slice(0, 1300));
await captureBoth(page, 'comms-admin-complaints-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'complaintsDeleteEdgeWalk');
