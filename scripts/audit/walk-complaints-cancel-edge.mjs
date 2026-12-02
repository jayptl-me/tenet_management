#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f149d6451557b52b3e4ad';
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
async function open(wait = 4200) {
  await page.goto(`http://localhost:3000/complaints/${R}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function begin() {
  await page.getByRole('button', { name: /Quick Resolve/i }).click();
  await page.getByLabel(/Resolution & Vendor Notes/i).fill('Audit cancellation edge proof');
}
await open();
let text = await textOf(page);
if (!text.includes('Quick Resolve')) throw new Error('need open complaint fixture');
await page.route(`**/api/v1/complaints/${R}/status`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced complaint resolution failure' },
    }),
  }),
);
await begin();
await page.getByRole('button', { name: /Resolve Ticket/i }).click();
await page.waitForTimeout(1500);
text = await textOf(page);
check(
  'complaints-cancel-error-visible',
  text.includes('forced complaint resolution failure'),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-complaints-cancel-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
await page.route(`**/api/v1/complaints/${R}/status`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await begin();
await page.getByRole('button', { name: /Resolve Ticket/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check('complaints-cancel-loading-visible', !/Application error/.test(text), text.slice(0, 1300));
await captureBoth(page, 'comms-admin-complaints-cancel-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
await begin();
await page.getByRole('button', { name: /Resolve Ticket/i }).click();
await page.waitForTimeout(3200);
text = await textOf(page);
check(
  'complaints-cancel-real-success-readback',
  text.includes('server now reports this complaint as "resolved"') &&
    text.toLowerCase().includes('resolved'),
  text.slice(0, 2200),
);
await captureBoth(page, 'comms-admin-complaints-cancel-success');
await open();
text = await textOf(page);
check(
  'complaints-cancel-impossible-blocked',
  text.toLowerCase().includes('resolved') && !text.includes('Quick Resolve'),
  text.slice(0, 1300),
);
await captureBoth(page, 'comms-admin-complaints-cancel-impossible');
await finishSpine(browser, result, 'complaintsCancelEdgeWalk');
