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
async function open(path = '/menus', wait = 4200) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// a week with no planned menus states the gap truthfully and still shows the plannable grid
await open('/menus?week=2100-01-04');
let text = await textOf(page);
check(
  'menus-list-empty-visible',
  text.includes('No menu is planned for the week') && text.includes('Plan this day'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-menus-list-empty');
// held week read never renders a false empty board
await page.route('**/api/v1/menus?*fromDate=*', async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('/menus?week=2100-01-04', 1400);
text = await textOf(page);
check(
  'menus-list-loading-visible',
  text.includes('The server is loading the week') &&
    !text.includes('No menu is planned') &&
    !/Application error/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-menus-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced week failure is exact and does not fall into a false empty state
await page.route('**/api/v1/menus?*fromDate=*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced menu week failure' } }),
  }),
);
await open('/menus?week=2100-01-04');
text = await textOf(page);
check(
  'menus-list-error-visible',
  text.includes('forced menu week failure') && !text.includes('No menu is planned'),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-menus-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// a failed secondary search keeps the week visible and names its own failure
await page.route('**/api/v1/menus?search=NO_SUCH_MENU_EDGE_20261201*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced menu search failure' } }),
  }),
);
await open('/menus?search=NO_SUCH_MENU_EDGE_20261201');
text = await textOf(page);
check(
  'menus-list-partial-visible',
  text.includes('forced menu search failure') && text.includes('Week of'),
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-menus-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'menusListEdgeWalk');
