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
await page.goto('http://localhost:3000/guardians?search=no-such-guardian-20261202', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3200);
let text = await textOf(page);
check(
  'guardians-list-empty-filtered',
  /No guardian in this view|No guardians/i.test(text),
  text.slice(0, 800),
);
await captureBoth(page, 'people-admin-guardians-list-empty');
await page.route('**/api/v1/guardians?*', async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late guardians loading probe' } }),
  });
});
await page.goto('http://localhost:3000/guardians', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
text = await textOf(page);
check(
  'guardians-list-loading-visible',
  !/No guardians yet|No guardian in this view/i.test(text),
  text.slice(0, 700),
);
await captureBoth(page, 'people-admin-guardians-list-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/guardians?*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced guardians list failure' } }),
  }),
);
await page.goto('http://localhost:3000/guardians?search=error-edge', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(5600);
text = await textOf(page);
check(
  'guardians-list-error-visible',
  text.includes('forced guardians list failure') && !/No guardians yet/i.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-guardians-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/tenants/*/dues*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced ward dues failure' } }),
  }),
);
await page.goto('http://localhost:3000/guardians', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(6200);
text = await textOf(page);
check(
  'guardians-list-partial-dues-safe',
  /Guardian|guardian/i.test(text) && /Not reported|reading the server/.test(text),
  text.slice(0, 1400),
);
await captureBoth(page, 'people-admin-guardians-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.goto('http://localhost:3000/guardians?state=not-a-real-state', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'guardians-list-impossible-filter-safe',
  /Guardians/.test(text) && !text.includes('not-a-real-state') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-guardians-list-impossible');
await finishSpine(browser, result, 'guardiansListEdgeWalk');
