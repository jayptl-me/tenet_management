#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f17416451557b52b3e4c9',
  M = '6b0f00000000000000000978';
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
  await page.goto(`http://localhost:3000/laundry/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open();
let text = await textOf(page);
const tenant = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
const queue = await page
  .locator('a[href^="/laundry?slotDate="]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'laundry-crosslink-success-visible',
  Boolean(tenant && queue) && text.includes('Rahul Sharma'),
  `tenant=${tenant} queue=${queue}`,
);
await captureBoth(page, 'home-admin-laundry-crosslink-success');
await page.route(`**/api/v1/laundry-slots/${R}`, async (r) => {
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
  'laundry-crosslink-loading-hides-actions',
  !stale && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-laundry-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/laundry-slots/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced laundry crosslink failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'laundry-crosslink-error-visible',
  text.includes('forced laundry crosslink failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-laundry-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/audit-logs?resource=laundry_slot*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced laundry crosslink audit failure' },
    }),
  }),
);
await open();
text = await textOf(page);
const tenantVisible = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'laundry-crosslink-partial-visible',
  text.includes('forced laundry crosslink audit failure') && tenantVisible,
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-laundry-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
const visible = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'laundry-crosslink-impossible-safe',
  /No Laundry slot found|reports no laundry slot|not found/i.test(text) && !visible,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-laundry-crosslink-impossible');
await finishSpine(browser, result, 'laundryCrosslinkEdgeWalk');
