#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f149d6451557b52b3e4ad',
  M = '6b0f00000000000000000976';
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
async function open(id = R, wait = 3900) {
  await page.goto(`http://localhost:3000/complaints/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/complaints/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'complaints-edit-loading-visible',
  !text.includes('No Complaint found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'comms-admin-complaints-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/complaints/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced complaint edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'complaints-edit-error-visible',
  text.includes('forced complaint edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'comms-admin-complaints-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
let puts = 0;
await page.route(`**/api/v1/complaints/${R}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Title$/i).fill('bad');
await page.getByRole('button', { name: /Save Changes|Update Complaint/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'complaints-edit-impossible-blocked',
  puts === 0 && text.includes('Title must be at least 5 characters'),
  `puts=${puts} ${text.slice(0, 1500)}`,
);
await captureBoth(page, 'comms-admin-complaints-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
const title = `Audit complaint edit ${new Date().toISOString().slice(11, 16)}`;
await open();
await page.getByLabel(/^Title$/i).fill(title);
await page.getByRole('button', { name: /Save Changes|Update Complaint/i }).click();
await page.waitForURL('**/complaints', { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2400);
text = await textOf(page);
check(
  'complaints-edit-real-success-readback',
  text.includes(title) && page.url().endsWith('/complaints'),
  `${page.url()} ${text.slice(0, 1900)}`,
);
await captureBoth(page, 'comms-admin-complaints-edit-success');
await open(M);
text = await textOf(page);
check(
  'complaints-edit-missing-safe',
  /No Complaint found|Complaint not found|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'complaintsEditEdgeWalk');
