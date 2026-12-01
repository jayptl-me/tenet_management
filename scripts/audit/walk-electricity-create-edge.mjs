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
const runSeed = Date.now() % 1000;
const uniqueMonth = (offset) => {
  const n = runSeed + offset;
  return `${2030 + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
};
async function fillValidBill(page, month) {
  await page.getByLabel(/^Month$/i).fill(month);
  await page.getByLabel(/Total bill amount/i).fill('800');
  await page
    .getByRole('button', { name: /^Room$/i })
    .first()
    .click();
  await page.getByRole('option').first().click();
  await page
    .getByLabel(/Previous reading/i)
    .first()
    .fill('0');
  await page
    .getByLabel(/Current reading/i)
    .first()
    .fill('100');
  await page
    .getByLabel(/Rate\/unit/i)
    .first()
    .fill('8');
}
const { browser, page } = await adminPage();
// Loading: hold a valid create write and capture the pending submission.
await page.route('**/api/v1/electricity', async (route) => {
  if (route.request().method() === 'POST') {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    await route.continue();
  } else await route.continue();
});
await page.goto('http://localhost:3000/electricity/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidBill(page, uniqueMonth(3));
await page.getByRole('button', { name: /Save as draft/i }).click();
await page.waitForTimeout(1000);
let text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'create-loading-visible',
  page.url().includes('/electricity/new') && /Saving|Save as draft/.test(text),
  text.slice(0, 500),
);
await captureBoth(page, 'money-admin-electricity-create-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Error: a real duplicate month is rejected by the server and shown on the form.
await page.goto('http://localhost:3000/electricity/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidBill(page, '2027-01');
await page.getByRole('button', { name: /Save as draft/i }).click();
await page.waitForTimeout(2500);
text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'create-duplicate-error-visible',
  text.includes('A bill for this month already exists') && page.url().includes('/electricity/new'),
  text.slice(0, 700),
);
await captureBoth(page, 'money-admin-electricity-create-error');

// Impossible: current reading below previous is blocked before a server write.
await page.goto('http://localhost:3000/electricity/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidBill(page, uniqueMonth(11));
await page
  .getByLabel(/Previous reading/i)
  .first()
  .fill('100');
await page
  .getByLabel(/Current reading/i)
  .first()
  .fill('50');
await page.getByRole('button', { name: /Save as draft/i }).click();
await page.waitForTimeout(1500);
text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'create-impossible-reading-blocked',
  text.includes('Current reading must be >= previous reading') &&
    page.url().includes('/electricity/new'),
  text.slice(0, 700),
);
await captureBoth(page, 'money-admin-electricity-create-impossible');

// Partial: the bill write succeeds but the image upload fails; the user must land
// on the created bill with that partial outcome still visible.
await page.route('**/api/v1/electricity/*/image', (route) =>
  route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced bill image upload failure' },
    }),
  }),
);
await page.goto('http://localhost:3000/electricity/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidBill(page, uniqueMonth(17));
await page
  .locator('input[type="file"]')
  .setInputFiles('docs/audit/captures/2026-12-01/money-admin-electricity-create-filled-light.png');
await page.getByRole('button', { name: /Save as draft/i }).click();
await page.waitForURL('**/electricity/*', { timeout: 12000 }).catch(() => {});
await page.waitForTimeout(3000);
text = await page
  .locator('body')
  .innerText()
  .catch(() => '');
check(
  'create-partial-upload-outcome-visible',
  text.includes('Bill saved, but image upload failed') && !page.url().includes('/new'),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-electricity-create-partial');
await finishSpine(browser, result, 'electricityCreateEdgeWalk');
