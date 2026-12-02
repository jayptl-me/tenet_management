#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const S = '6b0f46e863af74ae04e0c2db',
  M = '6b0f00000000000000000982';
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
async function open(id = S, wait = 3800) {
  await page.goto(`http://localhost:3000/services/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// delayed record read never renders a false missing-service form
await page.route(`**/api/v1/services/${S}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(S, 1400);
let text = await textOf(page);
check(
  'services-edit-loading-visible',
  !text.includes('reports no service') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-services-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced record read failure is exact
await page.route(`**/api/v1/services/${S}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced service edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'services-edit-error-visible',
  text.includes('forced service edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-services-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible input blocks the write locally
let puts = 0;
await page.route(`**/api/v1/services/${S}*`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Note/i).fill('x'.repeat(501));
await page.getByRole('button', { name: /Save the changes/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'services-edit-impossible-blocked',
  puts === 0 && /500 characters/i.test(text),
  `puts=${puts} ${text.slice(0, 1300)}`,
);
await captureBoth(page, 'home-admin-services-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// a real note correction reaches the server and is read back
const note = `Guest will arrive after dinner ${new Date().toISOString().slice(0, 16)}`;
await open();
await page.getByLabel(/^Note/i).fill(note);
await page.getByRole('button', { name: /Save the changes/i }).click();
await page.waitForURL('**/services**', { timeout: 10000 }).catch(() => {});
await page.goto(`http://localhost:3000/services/${S}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);
text = await textOf(page);
check(
  'services-edit-real-success-readback',
  text.includes(note),
  `${page.url()} ${text.slice(0, 1800)}`,
);
await captureBoth(page, 'home-admin-services-edit-success');
// missing id is safe
await open(M);
text = await textOf(page);
check(
  'services-edit-missing-safe',
  /No ServiceStatus found|reports no service|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'servicesEditEdgeWalk');
