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
async function open(path = '/meals', wait = 4300) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// impossible resident search states an empty filtered ledger truthfully
await open('/meals?search=NO_SUCH_RESIDENT_EDGE_20261201');
let text = await textOf(page);
check('meals-list-empty-visible', text.includes('No rating in this view'), text.slice(0, 1600));
await captureBoth(page, 'home-admin-meals-list-empty');
// held ledger read never renders a false empty ledger
await page.route('**/api/v1/meals/feedback?*', async (r) => {
  if (r.request().method() !== 'GET' || r.request().url().includes('limit=1&')) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('/meals?search=NO_SUCH_RESIDENT_EDGE_20261201', 1400);
text = await textOf(page);
check(
  'meals-list-loading-visible',
  !text.includes('No rating in this view') && !/Application error/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-meals-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced ledger failure is exact and does not fall into a false empty state
await page.route('**/api/v1/meals/feedback?*page=1&limit=25*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced meal ledger failure' } }),
  }),
);
await open('/meals');
text = await textOf(page);
check(
  'meals-list-error-visible',
  text.includes('forced meal ledger failure') && !text.includes('No meal feedback yet'),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-meals-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// failed secondary summary read is exact beside the surviving ledger
await page.route('**/api/v1/meals/feedback/summary*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced meal summary failure' } }),
  }),
);
await open('/meals');
text = await textOf(page);
check(
  'meals-list-partial-visible',
  text.includes('forced meal summary failure') && !text.includes('No meal feedback yet'),
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-meals-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'mealsListEdgeWalk');
