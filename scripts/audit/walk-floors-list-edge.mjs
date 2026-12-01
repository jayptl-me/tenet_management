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
async function open(q = '', wait = 4200) {
  await page.goto(`http://localhost:3000/floors${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// filtered empty state is explicit
await open('?q=NO_SUCH_FLOOR_EDGE_20261201');
let text = await textOf(page);
check('floors-list-empty-visible', text.includes('No floor in this view'), text.slice(0, 1800));
await captureBoth(page, 'home-admin-floors-list-empty');
// delayed read never renders a false empty building
await page.route('**/api/v1/floors/overview', async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('', 1500);
text = await textOf(page);
check(
  'floors-list-loading-visible',
  !text.includes('No floors yet') &&
    !text.includes('No floor in this view') &&
    !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-floors-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced read failure is exact and never a false empty state
await page.route('**/api/v1/floors/overview', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced floors list failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'floors-list-error-visible',
  text.includes('forced floors list failure') && !text.includes('No floors yet'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-floors-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'floorsListEdgeWalk');
