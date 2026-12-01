#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const RICH = '6b0ee20236b9fb7376debe64';
const EMPTY = '6b0f2fa163af74ae04e0c24f';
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
// Empty related-record panels are truthful.
await page.goto(`http://localhost:3000/tenants/${EMPTY}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5200);
let text = await textOf(page);
check(
  'tenant-crosslink-empty-truthful',
  /No guardians linked/.test(text) &&
    /No payments yet/.test(text) &&
    /No invoices yet/.test(text) &&
    /No complaints/.test(text),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-tenants-crosslink-empty');
// Related payments read held pending must not become a false empty panel.
await page.route(`**/api/v1/tenants/${RICH}/payments*`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late related probe failure' } }),
  });
});
await page.goto(`http://localhost:3000/tenants/${RICH}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
text = await textOf(page);
check('tenant-crosslink-loading-not-empty', !/No payments yet/.test(text), text.slice(0, 1500));
await captureBoth(page, 'people-admin-tenants-crosslink-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Every independent related-record failure must be visible in its own panel.
for (const part of ['payments', 'invoices', 'complaints'])
  await page.route(`**/api/v1/tenants/${RICH}/${part}*`, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: `forced tenant ${part} failure` } }),
    }),
  );
await page.route('**/api/v1/guardians?*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced tenant guardians failure' } }),
  }),
);
await page.goto(`http://localhost:3000/tenants/${RICH}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6800);
text = await textOf(page);
check(
  'tenant-crosslink-error-per-panel',
  ['guardians', 'payments', 'invoices', 'complaints'].every((x) =>
    text.includes(`forced tenant ${x} failure`),
  ),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-tenants-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Success: follow a real invoice cross-link.
await page.goto(`http://localhost:3000/tenants/${RICH}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4600);
text = await textOf(page);
check(
  'tenant-crosslink-success-links-present',
  /Recent payments/.test(text) &&
    /Recent invoices/.test(text) &&
    /INV-/.test(text) &&
    /Guardians/.test(text),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-tenants-crosslink-success');
await page.getByText(/INV-/).first().click();
await page.waitForTimeout(2800);
text = await textOf(page);
check(
  'tenant-crosslink-invoice-destination',
  page.url().includes('/invoices/') && /Invoice/.test(text),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'people-admin-tenants-crosslink-invoice-success');
// Partial: one related read fails while other related rows render.
await page.route(`**/api/v1/tenants/${RICH}/payments*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced tenant payments partial failure' },
    }),
  }),
);
await page.goto(`http://localhost:3000/tenants/${RICH}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6800);
text = await textOf(page);
check(
  'tenant-crosslink-partial-per-panel',
  text.includes('forced tenant payments partial failure') && /INV-/.test(text),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-tenants-crosslink-partial');
await finishSpine(browser, result, 'tenantsCrosslinkEdgeWalk');
