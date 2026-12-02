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
async function open(path = '/menus', wait = 4200) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// an unplanned future week closes the gap through plan links
await open('/menus?week=2100-01-04');
let text = await textOf(page);
const plan = await page
  .locator('a[href^="/menus/new?date=2100-01-04"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'menus-crosslink-empty-safe',
  Boolean(plan) && text.includes('No menu is planned for the week'),
  `plan=${plan} ${text.slice(0, 1300)}`,
);
await captureBoth(page, 'home-admin-menus-crosslink-empty');
// a planned day hands off from the week grid to its detail
await open('/menus');
const href = await page
  .locator(`a[href="/menus/${R}"]`)
  .first()
  .getAttribute('href')
  .catch(() => null);
if (href) {
  await page.locator(`a[href="/menus/${R}"]`).first().click();
  await page.waitForTimeout(1800);
}
text = await textOf(page);
check(
  'menus-crosslink-success-visible',
  Boolean(href) && page.url().includes(`/menus/${R}`) && text.includes('Poha with peanuts'),
  `href=${href} url=${page.url()} ${text.slice(0, 1200)}`,
);
await captureBoth(page, 'home-admin-menus-crosslink-success');
// held week read exposes no stale handoffs
await page.route('**/api/v1/menus?*fromDate=*', async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('/menus', 1400);
const stale = await page
  .locator(`a[href="/menus/${R}"]`)
  .first()
  .isVisible()
  .catch(() => false);
text = await textOf(page);
check(
  'menus-crosslink-loading-hides-actions',
  !stale && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-menus-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced week failure exposes no stale handoffs
await page.route('**/api/v1/menus?*fromDate=*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced menu crosslink failure' } }),
  }),
);
await open('/menus');
text = await textOf(page);
check(
  'menus-crosslink-error-visible',
  text.includes('forced menu crosslink failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-menus-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// failed secondary search leaves the week handoffs in place and names its own failure
await page.route('**/api/v1/menus?search=Audit*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced menu search crosslink failure' },
    }),
  }),
);
await open('/menus?search=Audit');
text = await textOf(page);
const handoff = await page
  .locator(`a[href="/menus/${R}"]`)
  .first()
  .isVisible()
  .catch(() => false);
check(
  'menus-crosslink-partial-visible',
  text.includes('forced menu search crosslink failure') && handoff,
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-menus-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing menu detail exposes no edit/delete handoffs
await open(`/menus/${M}`);
text = await textOf(page);
const edit = await page
  .getByRole('button', { name: /Edit the day/i })
  .isVisible()
  .catch(() => false);
check(
  'menus-crosslink-impossible-safe',
  /No Daily menu found|holds no menu|not found/i.test(text) && !edit,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-menus-crosslink-impossible');
await finishSpine(browser, result, 'menusCrosslinkEdgeWalk');
