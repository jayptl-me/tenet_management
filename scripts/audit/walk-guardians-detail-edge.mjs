#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const G = '6b0ee20436b9fb7376debe86';
const MISSING = '6b0ee20436b9fb7376deffff';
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
await page.route(`**/api/v1/guardians/${G}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late guardian loading probe' } }),
  });
});
await page.goto(`http://localhost:3000/guardians/${G}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
let text = await textOf(page);
check(
  'guardian-detail-loading-visible',
  !/No Guardian found|Application error/i.test(text),
  text.slice(0, 700),
);
await captureBoth(page, 'people-admin-guardians-detail-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/guardians/${G}`, (r) =>
  r.request().method() !== 'GET'
    ? r.continue()
    : r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced guardian detail failure' },
        }),
      }),
);
await page.goto(`http://localhost:3000/guardians/${G}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5600);
text = await textOf(page);
check(
  'guardian-detail-error-visible',
  text.includes('forced guardian detail failure'),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-guardians-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/tenants/*/dues*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced ward dues failure' } }),
  }),
);
await page.goto(`http://localhost:3000/guardians/${G}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6200);
text = await textOf(page);
check(
  'guardian-detail-partial-safe',
  /Guardian|guardian/.test(text) && /Not reported|reading the server/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-guardians-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.goto(`http://localhost:3000/guardians/${MISSING}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5600);
text = await textOf(page);
check(
  'guardian-detail-impossible-safe',
  /No Guardian found|not found|could not be found/i.test(text) && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-guardians-detail-impossible');
await finishSpine(browser, result, 'guardiansDetailEdgeWalk');
