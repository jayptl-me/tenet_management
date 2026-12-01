#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const G = '6b0eff156451557b52b3e42f';
const SEARCH = 'Audit Spine Guardian';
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
async function openList() {
  await page.goto(`http://localhost:3000/guardians?search=${encodeURIComponent(SEARCH)}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(3600);
}
async function openConfirm() {
  await openList();
  await page.getByRole('button', { name: 'Delete' }).first().click();
  await page.waitForTimeout(800);
}
// forced soft-delete error
await openConfirm();
await page.route(`**/api/v1/guardians/${G}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced guardian retire failure' },
        }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /Switch it off/i }).click();
await page.waitForTimeout(2600);
let text = await textOf(page);
check(
  'guardian-retire-error-visible',
  text.includes('forced guardian retire failure'),
  text.slice(0, 1100),
);
await captureBoth(page, 'people-admin-guardians-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// loading write
await openConfirm();
await page.route(`**/api/v1/guardians/${G}`, async (r) => {
  if (r.request().method() === 'DELETE') {
    await new Promise((x) => setTimeout(x, 10000));
    await r.abort();
  } else await r.continue();
});
await page.getByRole('button', { name: /Switch it off/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'guardian-retire-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-guardians-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real reversible soft-delete success
await openConfirm();
await page.getByRole('button', { name: /Switch it off/i }).click();
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'guardian-retire-success-reread',
  /switched off/i.test(text),
  `${page.url()}\n${text.slice(0, 1400)}`,
);
await captureBoth(page, 'people-admin-guardians-retire-success');
// impossible repeat: terminal inactive row must not offer the same destructive-looking action again
await openList();
const count = await page.getByRole('button', { name: 'Delete' }).count();
check('guardian-retire-impossible-repeat-safe', count === 0, `deleteCount=${count}`);
await captureBoth(page, 'people-admin-guardians-retire-impossible');
await finishSpine(browser, result, 'guardiansRetireEdgeWalk');
