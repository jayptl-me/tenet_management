#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f026d6451557b52b3e45a';
const MISSING = '6b0f00000000000000000988';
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
  await page.goto(`http://localhost:3000/rooms/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// delayed read never becomes a false error/form
await page.route(`**/api/v1/rooms/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'rooms-edit-loading-visible',
  !text.includes('Room not found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-rooms-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced read failure is exact
await page.route(`**/api/v1/rooms/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced room edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'rooms-edit-error-visible',
  text.includes('forced room edit read failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-rooms-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible rent blocks before PUT
await open();
await page.getByLabel(/Monthly rent/i).fill('100');
let puts = 0;
await page.route(`**/api/v1/rooms/${R}`, (r) => {
  if (r.request().method() === 'PUT') puts += 1;
  return r.continue();
});
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1400);
text = await textOf(page);
check(
  'rooms-edit-impossible-blocked',
  text.includes('Monthly rent must be at least Rs 1000') && puts === 0,
  `puts=${puts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'home-admin-rooms-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real description correction succeeds and detail reads it back
const note = `Edge room correction ${Date.now()}`;
await open();
await page.getByLabel(/^Description$/i).fill(note);
await captureBoth(page, 'home-admin-rooms-edit-filled');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL('**/rooms', { timeout: 12000 }).catch(() => {});
await page.waitForTimeout(1800);
await page.goto(`http://localhost:3000/rooms/${R}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3400);
text = await textOf(page);
check(
  'rooms-edit-success-readback',
  text.includes(note) && text.includes('Room A99'),
  `url=${page.url()}\n${text.slice(0, 1900)}`,
);
await captureBoth(page, 'home-admin-rooms-edit-success');
// missing id is safe
await open(MISSING);
text = await textOf(page);
check(
  'rooms-edit-missing-safe',
  /room could not be found|room not found|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'roomsEditEdgeWalk');
