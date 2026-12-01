#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const V = '6b0eff636451557b52b3e434';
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
async function open(wait = 3600) {
  await page.goto(`http://localhost:3000/visitors/${V}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function submit() {
  await page.getByRole('button', { name: /Save Changes/i }).click();
}
// forced save error
await open();
await page.route(`**/api/v1/visitors/${V}`, (r) =>
  r.request().method() === 'PUT'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced visitor edit failure' } }),
      })
    : r.continue(),
);
await submit();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'visitor-edit-error-visible',
  text.includes('forced visitor edit failure'),
  text.slice(0, 1100),
);
await captureBoth(page, 'people-admin-visitors-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending save write, aborted before it can mutate
await open();
await page.route(`**/api/v1/visitors/${V}`, async (r) => {
  if (r.request().method() !== 'PUT') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await submit();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'visitor-edit-loading-visible',
  /Saving|Save Changes/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-visitors-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// invalid phone is stopped before PUT
await open();
await page.getByLabel(/Phone number/i).fill('123');
let puts = 0;
await page.route(`**/api/v1/visitors/${V}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await submit();
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'visitor-edit-impossible-validation',
  /valid Indian mobile|Phone is required/i.test(text) && puts === 0,
  `puts=${puts}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-visitors-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real non-money edit success and detail re-read
await open();
await page.getByLabel(/Purpose of visit/i).fill('Official Work');
await captureBoth(page, 'people-admin-visitors-edit-filled');
await submit();
await page.waitForURL(`**/visitors/${V}`, { timeout: 12000 });
await page.waitForTimeout(3200);
text = await textOf(page);
check(
  'visitor-edit-success-reread',
  text.includes('Official Work') && text.includes('Audit Spine Visitor'),
  `${page.url()}\n${text.slice(0, 1400)}`,
);
await captureBoth(page, 'people-admin-visitors-edit-success');
await finishSpine(browser, result, 'visitorsEditEdgeWalk');
