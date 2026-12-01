#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0ee20236b9fb7376debe52',
  E = '6b0f46e863af74ae04e0c2db',
  M = '6b0f00000000000000000983';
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
async function open(id = R, wait = 4300) {
  await page.goto(`http://localhost:3000/services/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open(E);
let text = await textOf(page);
check(
  'services-detail-empty-visible',
  text.includes('no resident on this floor'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-services-detail-empty');
await page.route(`**/api/v1/services/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
text = await textOf(page);
check(
  'services-detail-loading-visible',
  !text.includes('reports no service') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-services-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/services/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced service detail failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'services-detail-error-visible',
  text.includes('forced service detail failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-services-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/audit-logs?resource=service&resourceId=${R}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced service audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'services-detail-partial-visible',
  text.includes('forced service audit failure') && text.includes('Electricity'),
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-services-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
check(
  'services-detail-impossible-safe',
  /No ServiceStatus found|reports no service|service not found|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-services-detail-impossible');
await finishSpine(browser, result, 'servicesDetailEdgeWalk');
