#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f069c070838d64cc7bf58',
  M = '6b0f00000000000000000979';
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
async function open(id = R, wait = 4200) {
  await page.goto(`http://localhost:3000/meals/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// populated feedback exposes resident and room handoffs
await open();
let text = await textOf(page);
const tenant = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
const room = await page
  .locator('a[href^="/rooms/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'meals-crosslink-success-visible',
  Boolean(tenant && room) && text.includes('Audit edge meal correction'),
  `tenant=${tenant} room=${room}`,
);
await captureBoth(page, 'home-admin-meals-crosslink-success');
// held read exposes no stale handoffs
await page.route(`**/api/v1/meals/${R}`, async (r) => {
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
  'meals-crosslink-loading-hides-actions',
  !stale && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-meals-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced main failure exposes no stale handoffs
await page.route(`**/api/v1/meals/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced meal crosslink failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'meals-crosslink-error-visible',
  text.includes('forced meal crosslink failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-meals-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// write-trail failure is exact while the resident/room handoffs survive
await page.route('**/api/v1/audit-logs?resource=meal_feedback*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced meal crosslink audit failure' },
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
  'meals-crosslink-partial-visible',
  text.includes('forced meal crosslink audit failure') && tenantVisible,
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-meals-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id exposes no handoffs
await open(M);
text = await textOf(page);
const visible = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'meals-crosslink-impossible-safe',
  /No Meal feedback found|reports no meal feedback|not found/i.test(text) && !visible,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-meals-crosslink-impossible');
await finishSpine(browser, result, 'mealsCrosslinkEdgeWalk');
