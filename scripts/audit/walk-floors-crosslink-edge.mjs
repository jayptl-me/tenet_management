#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const G = '6b0ee20236b9fb7376debe42',
  E = '6b0f46e863af74ae04e0c2d9',
  MISSING = '6b0f00000000000000000984';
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
async function open(id = G, wait = 4300) {
  await page.goto(`http://localhost:3000/floors/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// empty floor relation still exposes the correct create handoff
await open(E);
let text = await textOf(page);
const addHref = await page
  .getByRole('button', { name: /Add Room/i })
  .first()
  .isVisible()
  .catch(() => false);
check(
  'floors-crosslink-empty-safe',
  text.includes('No rooms on this floor yet') && addHref,
  text.slice(0, 1500),
);
await captureBoth(page, 'home-admin-floors-crosslink-empty');
// success handoffs point at the right room/service surfaces
await open(G);
text = await textOf(page);
const roomLink = await page
  .locator('a[href^="/rooms/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
const addRoom = await page
  .getByRole('button', { name: /Add Room/i })
  .first()
  .isVisible()
  .catch(() => false);
const serviceBoard = await page
  .getByRole('button', { name: /Open the service board/i })
  .isVisible()
  .catch(() => false);
check(
  'floors-crosslink-success-visible',
  Boolean(roomLink && roomLink.startsWith('/rooms/')) && addRoom && serviceBoard,
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-floors-crosslink-success');
// held main read exposes no false actions
await page.route(`**/api/v1/floors/${G}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(G, 1400);
text = await textOf(page);
const premature = await page
  .getByRole('button', { name: /Open the service board/i })
  .isVisible()
  .catch(() => false);
check(
  'floors-crosslink-loading-hides-actions',
  !premature && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-floors-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced main failure exposes no stale handoffs
await page.route(`**/api/v1/floors/${G}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced floor crosslink failure' },
        }),
      })
    : r.continue(),
);
await open(G);
text = await textOf(page);
check(
  'floors-crosslink-error-visible',
  text.includes('forced floor crosslink failure'),
  text.slice(0, 1100),
);
await captureBoth(page, 'home-admin-floors-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// room-read partial failure is exact while the floor shell remains visible
await page.route(`**/api/v1/floors/${G}/rooms`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced floor rooms failure' } }),
  }),
);
await open(G);
text = await textOf(page);
check(
  'floors-crosslink-partial-visible',
  text.includes('forced floor rooms failure') && text.includes('Ground Floor'),
  text.slice(0, 2000),
);
await captureBoth(page, 'home-admin-floors-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing floor exposes no handoffs
await open(MISSING);
text = await textOf(page);
const visible = await page
  .getByRole('button', { name: /Open the service board/i })
  .isVisible()
  .catch(() => false);
check(
  'floors-crosslink-impossible-safe',
  /floor could not be found|not found/i.test(text) && !visible,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-floors-crosslink-impossible');
await finishSpine(browser, result, 'floorsCrosslinkEdgeWalk');
