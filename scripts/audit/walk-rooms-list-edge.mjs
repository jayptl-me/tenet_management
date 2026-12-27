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
async function open(q = '', wait = 4300) {
  await page.goto(`http://localhost:3000/rooms${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// filtered empty state is explicit
await open('?roomNumber=NO_SUCH_ROOM_EDGE_20261201');
let text = await textOf(page);
check(
  'rooms-list-empty-visible',
  text.includes('No room in this view') &&
    text.includes('The server reports no room for the filters above.'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-rooms-list-empty');
// delayed main read never renders a false empty building
await page.route('**/api/v1/rooms?*', async (r) => {
  const u = new URL(r.request().url());
  if (u.searchParams.get('limit') !== '25') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('', 1500);
text = await textOf(page);
check(
  'rooms-list-loading-visible',
  !text.includes('No rooms yet') &&
    !text.includes('No room in this view') &&
    !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-rooms-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced main failure is exact and never a false empty state
await page.route('**/api/v1/rooms?*', (r) => {
  const u = new URL(r.request().url());
  return u.searchParams.get('limit') === '25'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced rooms list failure' } }),
      })
    : r.continue();
});
await open();
text = await textOf(page);
check(
  'rooms-list-error-visible',
  text.includes('forced rooms list failure') && !text.includes('No rooms yet'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-rooms-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// count-read failure is explicit partial chrome while rows still render
await page.route('**/api/v1/rooms?*', (r) => {
  const u = new URL(r.request().url());
  return u.searchParams.get('limit') === '1'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced room count failure' } }),
      })
    : r.continue();
});
await open();
text = await textOf(page);
check(
  'rooms-list-partial-visible',
  text.includes('forced room count failure') && text.includes('R01'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-rooms-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'roomsListEdgeWalk');
