#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const F = '6b0f02016451557b52b3e44f',
  MISSING = '6b0f00000000000000000985';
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
async function open(id = F, wait = 4300) {
  await page.goto(`http://localhost:3000/floors/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// delayed record read never renders as a broken blank form
await page.route(`**/api/v1/floors/${F}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(F, 1400);
let text = await textOf(page);
check(
  'floors-edit-loading-visible',
  !text.includes('The floor could not be found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-floors-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced record read failure is exact
await page.route(`**/api/v1/floors/${F}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced floor edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'floors-edit-error-visible',
  text.includes('forced floor edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-floors-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible input blocks the write locally
let puts = 0;
await page.route(`**/api/v1/floors/${F}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/Floor Level/i).fill('-1');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1200);
text = await textOf(page);
check(
  'floors-edit-impossible-blocked',
  puts === 0 && /level below 0|server refuses/i.test(text),
  `puts=${puts} ${text.slice(0, 1200)}`,
);
await captureBoth(page, 'home-admin-floors-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// a real correction reaches the server and is read back on detail
await open();
await page.getByLabel(/Floor Label/i).fill('Audit Spine Floor corrected');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/floors/${F}`, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'floors-edit-real-success-readback',
  page.url().includes(`/floors/${F}`) && text.includes('Audit Spine Floor corrected'),
  `${page.url()} ${text.slice(0, 1300)}`,
);
await captureBoth(page, 'home-admin-floors-edit-success');
// missing id is safe
await open(MISSING);
text = await textOf(page);
check(
  'floors-edit-missing-safe',
  /could not be found|not found|server reports no floor/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'floorsEditEdgeWalk');
