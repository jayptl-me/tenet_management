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
async function open(wait = 3600) {
  await page.goto('http://localhost:3000/complaints/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  await page.getByRole('button', { name: /^Tenant$/i }).click();
  await page.getByRole('option').first().click();
  await page.waitForTimeout(1300);
  await page.getByLabel(/^Title$/i).fill('Audit complaint edge proof');
  await page
    .getByLabel(/^Description$/i)
    .fill('This complaint proves the complaint creation edge states.');
}
await page.route('**/api/v1/complaints', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced complaint create failure' },
        }),
      })
    : r.continue(),
);
await open();
await fillValid();
await page.getByRole('button', { name: /Submit Complaint/i }).click();
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'complaints-create-error-visible',
  text.includes('forced complaint create failure') && page.url().includes('/complaints/new'),
  text.slice(0, 1700),
);
await captureBoth(page, 'comms-admin-complaints-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/complaints', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await page.getByRole('button', { name: /Submit Complaint/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'complaints-create-loading-visible',
  page.url().includes('/complaints/new') && !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'comms-admin-complaints-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
let posts = 0;
await page.route('**/api/v1/complaints', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Title$/i).fill('Audit complaint edge proof');
await page
  .getByLabel(/^Description$/i)
  .fill('This complaint proves validation before the server write.');
await page.getByRole('button', { name: /Submit Complaint/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'complaints-create-impossible-blocked',
  posts === 0 && text.includes('Tenant is required'),
  `posts=${posts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'comms-admin-complaints-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'complaintsCreateEdgeWalk');
