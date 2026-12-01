#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const FLOOR = '6b0ee20236b9fb7376debe42';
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
async function open() {
  await page.goto(`http://localhost:3000/rooms/new?floorId=${FLOOR}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(3600);
}
async function fill(rent = '7000') {
  await page.getByLabel(/Room number/i).fill(`EDGE${Date.now().toString().slice(-5)}`);
  await page.getByLabel(/Monthly rent/i).fill(rent);
}
// forced POST failure before mutation
await open();
await fill();
await page.route('**/api/v1/rooms', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced room create failure' } }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Save Room/i }).click();
await page.waitForTimeout(2400);
let text = await textOf(page);
check(
  'rooms-create-error-visible',
  text.includes('forced room create failure'),
  text.slice(0, 1500),
);
await captureBoth(page, 'home-admin-rooms-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// delayed POST remains in progress and is aborted before mutation
await open();
await fill();
await page.route('**/api/v1/rooms', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Save Room/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'rooms-create-loading-visible',
  /Saving|Save Room/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-rooms-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible rent is refused before POST
await open();
await fill('100');
let posts = 0;
await page.route('**/api/v1/rooms', (r) => {
  if (r.request().method() === 'POST') posts += 1;
  return r.continue();
});
await page.getByRole('button', { name: /Save Room/i }).click();
await page.waitForTimeout(1400);
text = await textOf(page);
check(
  'rooms-create-impossible-blocked',
  text.includes('Monthly rent must be at least Rs 1000') && posts === 0,
  `posts=${posts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'home-admin-rooms-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'roomsCreateEdgeWalk');
