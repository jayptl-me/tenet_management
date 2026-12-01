#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0ee20236b9fb7376debe52',
  E = '6b0f46e863af74ae04e0c2db',
  M = '6b0f00000000000000000981';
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
  await page.goto(`http://localhost:3000/services/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// empty resident relation keeps the floor/room handoffs truthful
await open(E);
let text = await textOf(page);
const floorHref = await page
  .locator('a[href^="/floors/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'services-crosslink-empty-safe',
  text.includes('no resident on this floor') && Boolean(floorHref),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-services-crosslink-empty');
// populated service exposes floor, room and resident handoffs
await open(R);
text = await textOf(page);
const floor = await page
  .locator('a[href^="/floors/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
const rooms = await page
  .locator('a[href^="/rooms?floorId="]')
  .first()
  .getAttribute('href')
  .catch(() => null);
const tenant = await page
  .locator('a[href^="/tenants/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'services-crosslink-success-visible',
  Boolean(floor && rooms && tenant),
  `floor=${floor} rooms=${rooms} tenant=${tenant}`,
);
await captureBoth(page, 'home-admin-services-crosslink-success');
// held read exposes no stale handoffs
await page.route(`**/api/v1/services/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
const early = await page
  .locator('a[href^="/floors/"]')
  .first()
  .isVisible()
  .catch(() => false);
text = await textOf(page);
check(
  'services-crosslink-loading-hides-actions',
  !early && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-services-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced main failure exposes no stale handoffs
await page.route(`**/api/v1/services/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced service crosslink failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'services-crosslink-error-visible',
  text.includes('forced service crosslink failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-services-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// floor relation failure is exact while the service shell remains visible
await page.route('**/api/v1/floors/*/rooms', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced service residents failure' },
    }),
  }),
);
await open();
text = await textOf(page);
check(
  'services-crosslink-partial-visible',
  text.includes('forced service residents failure') && text.includes('Electricity'),
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-services-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id exposes no handoffs
await open(M);
text = await textOf(page);
const visible = await page
  .locator('a[href^="/floors/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'services-crosslink-impossible-safe',
  /No ServiceStatus found|reports no service|not found/i.test(text) && !visible,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-services-crosslink-impossible');
await finishSpine(browser, result, 'servicesCrosslinkEdgeWalk');
