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
async function open(q = '', wait = 4500) {
  await page.goto(`http://localhost:3000/services${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// a real filtered no-match state is explicit
await open('?status=down');
let text = await textOf(page);
check('services-list-empty-visible', text.includes('No service in this view'), text.slice(0, 1700));
await captureBoth(page, 'home-admin-services-list-empty');
// held reads never render a false empty board
await page.route('**/api/v1/services?page=1*', async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open('', 1400);
text = await textOf(page);
check(
  'services-list-loading-visible',
  text.includes('Reading the service rows') &&
    !text.includes('No service is tracked yet') &&
    !/Application error/.test(text),
  text.slice(0, 1100),
);
await captureBoth(page, 'home-admin-services-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced service-read failure is exact and never a false empty board
await page.route('**/api/v1/services?page=1*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced services list failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'services-list-error-visible',
  text.includes('forced services list failure') && !text.includes('No service is tracked yet'),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-services-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// floor-health partial failure is exact while the service board shell remains visible
await page.route('**/api/v1/floors/overview', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced service floor failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'services-list-partial-visible',
  text.includes('forced service floor failure') && text.includes('Service status'),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-services-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'servicesListEdgeWalk');
