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
async function open(id = R, wait = 4300) {
  await page.goto(`http://localhost:3000/complaints/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open();
let text = await textOf(page);
const tenant = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'complaints-crosslink-success-visible',
  Boolean(tenant) && text.includes('Rahul Sharma') && text.includes('Reported By'),
  `tenant=${tenant} ${text.slice(0, 1500)}`,
);
await captureBoth(page, 'comms-admin-complaints-crosslink-success');
await page.route(`**/api/v1/complaints/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
const stale = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .isVisible()
  .catch(() => false);
text = await textOf(page);
check(
  'complaints-crosslink-loading-hides-actions',
  !stale && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'comms-admin-complaints-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/complaints/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced complaint crosslink failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'complaints-crosslink-error-visible',
  text.includes('forced complaint crosslink failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'comms-admin-complaints-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
const visible = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'complaints-crosslink-impossible-safe',
  /No Complaint found|Complaint not found|not found/i.test(text) && !visible,
  text.slice(0, 900),
);
await captureBoth(page, 'comms-admin-complaints-crosslink-impossible');
await finishSpine(browser, result, 'complaintsCrosslinkEdgeWalk');
