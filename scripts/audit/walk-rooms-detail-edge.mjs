#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0ee20236b9fb7376debe45';
const EMPTY = '6b0ee20236b9fb7376debe47';
const MISSING = '6b0f00000000000000000989';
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
  await page.goto(`http://localhost:3000/rooms/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// empty resident relation is explicit on a vacant room
await open(EMPTY);
let text = await textOf(page);
check(
  'rooms-detail-empty-visible',
  text.includes('Room R03') &&
    (text.includes('Nobody') || text.includes('Free') || text.includes('not taken')),
  text.slice(0, 1900),
);
await captureBoth(page, 'home-admin-rooms-detail-empty');
// delayed main read never becomes a false room/not-found state
await page.route(`**/api/v1/rooms/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
text = await textOf(page);
check(
  'rooms-detail-loading-visible',
  !text.includes('Room not found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-rooms-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced main read failure is exact
await page.route(`**/api/v1/rooms/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced room detail failure' } }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'rooms-detail-error-visible',
  text.includes('forced room detail failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-rooms-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// audit failure is exact while the room record and beds remain visible
await page.route(`**/api/v1/audit-logs?resource=room&resourceId=${R}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced room audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'rooms-detail-partial-visible',
  text.includes('forced room audit failure') &&
    text.includes('Room R01') &&
    text.includes('Rahul Sharma'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-rooms-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id is safe
await open(MISSING);
text = await textOf(page);
check(
  'rooms-detail-impossible-safe',
  /room could not be found|room not found|not found|reports no room/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-rooms-detail-impossible');
await finishSpine(browser, result, 'roomsDetailEdgeWalk');
