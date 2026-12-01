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
async function open(id = R, wait = 3800) {
  await page.goto(`http://localhost:3000/menus/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// held record read never renders a false editable empty form
await page.route(`**/api/v1/menus/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'menus-edit-loading-visible',
  !text.includes('At least one dish') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-menus-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced record read failure is exact
await page.route(`**/api/v1/menus/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced menu edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'menus-edit-error-visible',
  text.includes('forced menu edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-menus-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// clearing every dish blocks the write locally
let puts = 0;
await page.route(`**/api/v1/menus/${R}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/Breakfast dish 1 name/i).fill('');
await page.getByRole('button', { name: /Save the day/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'menus-edit-impossible-blocked',
  puts === 0 && text.includes('At least one dish with a name is required'),
  `puts=${puts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-menus-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// a real correction reaches the server and is read back
await open();
await page.getByLabel(/Lunch dish 1 name/i).fill('Audit Edge Dal');
await page.getByRole('button', { name: /Save the day/i }).click();
await page.waitForURL(`**/menus/${R}`, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2200);
text = await textOf(page);
check(
  'menus-edit-real-success-readback',
  text.includes('Audit Edge Dal') && page.url().includes(`/menus/${R}`),
  `${page.url()} ${text.slice(0, 1800)}`,
);
await captureBoth(page, 'home-admin-menus-edit-success');
// missing id is safe
await open(M);
text = await textOf(page);
check(
  'menus-edit-missing-safe',
  /No Daily menu found|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'menusEditEdgeWalk');
