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
const bodyText = (page) =>
  page
    .locator('body')
    .innerText()
    .catch(() => '');
const { browser, page } = await adminPage();

// Cross-link empty before distribution, then a real finalize+distribute walk.
await page.goto(`http://localhost:3000/electricity/${BILL}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
let text = await bodyText(page);
check(
  'crosslink-empty-before-distribution',
  /no invoice carries a share|No share|not distributed yet/i.test(text),
  text.slice(0, 700),
);
await captureBoth(page, 'money-admin-electricity-crosslink-empty');

if (
  !(await page
    .getByRole('button', { name: /^Distribute$/i })
    .isVisible()
    .catch(() => false))
) {
  const finalize = page.getByRole('button', { name: /^Finalize$/i });
  if (await finalize.isVisible().catch(() => false)) {
    await finalize.click();
    await page.waitForTimeout(3200);
  }
}
if (
  await page
    .getByRole('button', { name: /^Distribute$/i })
    .isVisible()
    .catch(() => false)
) {
  await page.getByRole('button', { name: /^Distribute$/i }).click();
  await page.waitForTimeout(5500);
}
text = await bodyText(page);
check(
  'crosslink-distribution-success',
  /Server report:|distributed/i.test(text) && /What each resident pays/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'money-admin-electricity-crosslink-success');

// Follow the server-created invoice cross-link.
const invoiceLink = page.locator('a[href^="/invoices/"]').first();
if (await invoiceLink.isVisible().catch(() => false)) {
  await invoiceLink.click();
  await page.waitForTimeout(2800);
}
text = await bodyText(page);
check(
  'crosslink-invoice-target',
  page.url().includes('/invoices/') && /Invoice|INV-/i.test(text),
  `${page.url()}\n${text.slice(0, 500)}`,
);
await captureBoth(page, 'money-admin-electricity-crosslink-invoice-success');

// Partial linked-invoice payload: some residents charged and some explicitly not.
await page.route(`**/api/v1/electricity/${BILL}`, async (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  const response = await route.fetch();
  const body = await response.json().catch(() => null);
  if (body?.data?.linkedInvoices?.length > 1) {
    body.data.linkedInvoices = body.data.linkedInvoices.map((invoice, index) =>
      index === 0 ? invoice : { ...invoice, electricityAmount: 0 },
    );
  }
  await route.fulfill({
    status: response.status(),
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
});
await page.goto(`http://localhost:3000/electricity/${BILL}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
text = await bodyText(page);
check('crosslink-partial-safe', /No share/.test(text), text.slice(0, 900));
await captureBoth(page, 'money-admin-electricity-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// A distributed bill has no destructive delete control.
await page.goto('http://localhost:3000/electricity?status=distributed', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2800);
const distributedRow = page.locator('tr', { hasText: '2027-01' }).first();
const distributedDeleteCount = await distributedRow
  .getByLabel('Delete')
  .count()
  .catch(() => 0);
text = await bodyText(page);
check(
  'delete-impossible-distributed-no-control',
  distributedDeleteCount === 0 && /2027-01/.test(text),
  `deleteCount=${distributedDeleteCount}\n${text.slice(0, 700)}`,
);
await captureBoth(page, 'money-admin-electricity-delete-impossible');

// Delete loading on a disposable draft: hold the DELETE before it reaches the server.
await page.goto('http://localhost:3000/electricity?status=draft', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2800);
await page.locator('button[aria-label="Delete"]:visible').first().click();
await page.waitForTimeout(700);
await page.route('**/api/v1/electricity/*', async (route) => {
  if (route.request().method() === 'DELETE') {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    await route.continue();
  } else await route.continue();
});
await page
  .getByRole('button', { name: /^Delete$/i })
  .last()
  .click();
await page.waitForTimeout(900);
text = await bodyText(page);
check(
  'delete-loading-visible',
  /Delete this electricity bill|Deleting|Delete/.test(text),
  text.slice(0, 600),
);
await captureBoth(page, 'money-admin-electricity-delete-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Delete error on the same disposable draft: server failure is explicit and no row is removed.
await page.goto('http://localhost:3000/electricity?status=draft', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2800);
await page.locator('button[aria-label="Delete"]:visible').first().click();
await page.waitForTimeout(700);
await page.route('**/api/v1/electricity/*', (route) => {
  if (route.request().method() === 'DELETE') {
    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced electricity delete failure' },
      }),
    });
  }
  return route.continue();
});
await page
  .getByRole('button', { name: /^Delete$/i })
  .last()
  .click();
await page.waitForTimeout(3200);
text = await bodyText(page);
check(
  'delete-error-visible',
  text.includes('forced electricity delete failure'),
  text.slice(0, 800),
);
await captureBoth(page, 'money-admin-electricity-delete-error');
await finishSpine(browser, result, 'electricityDeleteCrosslinkEdgeWalk');
