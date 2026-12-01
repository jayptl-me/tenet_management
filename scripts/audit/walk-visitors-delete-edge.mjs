#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const V = '6b0eff636451557b52b3e434';
const SEARCH = 'Audit Spine Visitor';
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
async function openConfirm() {
  await page.goto(`http://localhost:3000/visitors?search=${encodeURIComponent(SEARCH)}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(4200);
  await page.getByRole('button', { name: 'Delete' }).first().click();
  await page.waitForTimeout(900);
}
// forced failure: the request never reaches the server, so no visitor record is deleted
await openConfirm();
await page.route(`**/api/v1/visitors/${V}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced visitor delete failure' },
        }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Delete the pass/i }).click();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'visitor-delete-error-visible',
  text.includes('forced visitor delete failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-visitors-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending write: the route aborts before it can mutate
await openConfirm();
await page.route(`**/api/v1/visitors/${V}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Delete the pass/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'visitor-delete-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-visitors-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'visitorsDeleteEdgeWalk');
