#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const ID = '6b0f10816451557b52b3e491';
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
  await page.goto(`http://localhost:3000/notices/${ID}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/notices/${ID}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(1300);
let text = await textOf(page);
check(
  'notices-edit-loading-visible',
  !text.includes('Failed to load notice') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'comms-admin-notices-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/notices/${ID}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced notice edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check('notices-edit-error-visible', text.includes('Failed to load notice'), text.slice(0, 1400));
await captureBoth(page, 'comms-admin-notices-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
let puts = 0;
await page.route(`**/api/v1/notices/${ID}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Title$/i).fill('abc');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'notices-edit-impossible-blocked',
  puts === 0 && text.includes('Title must be at least 5 characters'),
  `puts=${puts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'comms-admin-notices-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
const title = `Audit spine notice edited ${new Date().toISOString().slice(11, 16)}`;
await open();
await page.getByLabel(/^Title$/i).fill(title);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL('**/notices', { timeout: 12000 }).catch(() => {});
await page.waitForTimeout(2500);
text = await textOf(page);
check(
  'notices-edit-success-visible',
  page.url().endsWith('/notices') && text.includes(title),
  `${page.url()} ${text.slice(0, 1800)}`,
);
await captureBoth(page, 'comms-admin-notices-edit-success');
await finishSpine(browser, result, 'noticesEditEdgeWalk');
