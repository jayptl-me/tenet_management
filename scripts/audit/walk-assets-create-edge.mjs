#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';

const result = spineResult();
const check = (name, ok, notes = '') => {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
};
const bodyText = (page) =>
  page
    .locator('body')
    .innerText()
    .catch(() => '');
async function fillValidAsset(page, suffix) {
  await page.getByLabel(/^Name$/i).fill(`Edge Asset ${suffix}`);
  await page.getByRole('combobox', { name: /Category/i }).click();
  await page.getByRole('option', { name: /Appliance/i }).click();
  await page.getByLabel(/Location/i).fill('Edge proof storage');
}
const { browser, page } = await adminPage();

// Loading state: a valid write is held before the server answers.
await page.route('**/api/v1/assets', async (route) => {
  if (route.request().method() === 'POST') {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    await route.continue();
  } else await route.continue();
});
await page.goto('http://localhost:3000/assets/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidAsset(page, Date.now());
await page.getByRole('button', { name: /Register it/i }).click();
await page.waitForTimeout(900);
let text = await bodyText(page);
check(
  'asset-create-loading-visible',
  page.url().includes('/assets/new') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 600)}`,
);
await captureBoth(page, 'money-admin-assets-create-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Server error state: the failure stays on the form and the input is not lost.
await page.route('**/api/v1/assets', (route) => {
  if (route.request().method() === 'POST') {
    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced asset create failure' } }),
    });
  }
  return route.continue();
});
await page.goto('http://localhost:3000/assets/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidAsset(page, `error-${Date.now()}`);
await page.getByRole('button', { name: /Register it/i }).click();
await page.waitForTimeout(3200);
text = await bodyText(page);
check(
  'asset-create-error-visible',
  page.url().includes('/assets/new') && text.includes('forced asset create failure'),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-assets-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Impossible input state: a negative count is visibly rejected before any server write.
await page.goto('http://localhost:3000/assets/new', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await fillValidAsset(page, `impossible-${Date.now()}`);
await page.getByLabel(/Count on hand/i).fill('-1');
await page.getByRole('button', { name: /Register it/i }).click();
await page.waitForTimeout(1800);
text = await bodyText(page);
check(
  'asset-create-impossible-visible',
  page.url().includes('/assets/new') && /Quantity cannot be negative/i.test(text),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-assets-create-impossible');
await finishSpine(browser, result, 'assetsCreateEdgeWalk');
