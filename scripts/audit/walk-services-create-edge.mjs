#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const F = '6b0f46e863af74ae04e0c2d9';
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
async function open(q = '', wait = 3800) {
  await page.goto(`http://localhost:3000/services/new${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
const valid = `?floorId=${F}&serviceType=wifi`;
// forced write failure is exact and stays on the form
await page.route('**/api/v1/services', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced service create failure' },
        }),
      })
    : r.continue(),
);
await open(valid);
await page.getByRole('button', { name: /Provision the service/i }).click();
await page.waitForTimeout(1300);
let text = await textOf(page);
check(
  'services-create-error-visible',
  text.includes('forced service create failure') && page.url().includes('/services/new'),
  text.slice(0, 1500),
);
await captureBoth(page, 'home-admin-services-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held write never navigates or claims success
await page.route('**/api/v1/services', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(valid);
await page.getByRole('button', { name: /Provision the service/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'services-create-loading-visible',
  page.url().includes('/services/new') &&
    !text.includes('created by the server') &&
    !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'home-admin-services-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible input blocks the write locally
let posts = 0;
await page.route('**/api/v1/services', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page
  .locator('select')
  .nth(1)
  .selectOption('wifi')
  .catch(async () => {
    await page.getByLabel(/Service type/i).selectOption('wifi');
  });
await page.getByRole('button', { name: /Provision the service/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'services-create-impossible-blocked',
  posts === 0 && text.includes('Pick a floor'),
  `posts=${posts} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'home-admin-services-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'servicesCreateEdgeWalk');
