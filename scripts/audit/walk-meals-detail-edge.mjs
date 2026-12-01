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
await page.route(`**/api/v1/meals/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'meals-detail-loading-visible',
  !text.includes('reports no meal feedback') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-meals-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/meals/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced meal detail failure' } }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'meals-detail-error-visible',
  text.includes('forced meal detail failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-meals-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/audit-logs?resource=meal_feedback*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced meal audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'meals-detail-partial-visible',
  text.includes('forced meal audit failure') && text.includes('Audit spine meal comment'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-meals-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
check(
  'meals-detail-impossible-safe',
  /No Meal feedback found|reports no meal feedback|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-meals-detail-impossible');
await finishSpine(browser, result, 'mealsDetailEdgeWalk');
