#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f03296451557b52b3e463',
  M = '6b0f00000000000000000980';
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
  await page.goto(`http://localhost:3000/menus/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// held detail read never renders a false missing-day page
await page.route(`**/api/v1/menus/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'menus-detail-loading-visible',
  !text.includes('holds no menu') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-menus-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced detail failure is exact
await page.route(`**/api/v1/menus/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced menu detail failure' } }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'menus-detail-error-visible',
  text.includes('forced menu detail failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-menus-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// audit read failure is exact beside the surviving menu detail
await page.route('**/api/v1/audit-logs?resource=daily_menu*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced menu audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'menus-detail-partial-visible',
  text.includes('forced menu audit failure') && text.includes('Poha with peanuts'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-menus-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id is safe
await open(M);
text = await textOf(page);
check(
  'menus-detail-impossible-safe',
  /No Daily menu found|holds no menu|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-menus-detail-impossible');
await finishSpine(browser, result, 'menusDetailEdgeWalk');
