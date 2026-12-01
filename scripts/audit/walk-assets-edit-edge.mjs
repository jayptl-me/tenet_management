#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';

const ASSET = '6b0efc8c6451557b52b3e40d';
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
const { browser, page } = await adminPage();

// Initial loading of the edit form.
await page.route(`**/api/v1/assets/${ASSET}`, async (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  await new Promise((resolve) => setTimeout(resolve, 10000));
  await route.continue();
});
await page.goto(`http://localhost:3000/assets/${ASSET}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
let text = await bodyText(page);
check(
  'asset-edit-loading-visible',
  !/No Asset found|Application error/i.test(text),
  text.slice(0, 500),
);
await captureBoth(page, 'money-admin-assets-edit-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Server error on save, with the operator kept on the form.
await page.goto(`http://localhost:3000/assets/${ASSET}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2600);
await page.getByLabel(/Notes/i).fill(`Forced-error edit note ${Date.now()}`);
await page.route(`**/api/v1/assets/${ASSET}`, (route) => {
  if (route.request().method() === 'PUT' || route.request().method() === 'PATCH') {
    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced asset edit failure' } }),
    });
  }
  return route.continue();
});
await page
  .getByRole('button', { name: /Save|Update/i })
  .last()
  .click();
await page.waitForTimeout(3200);
text = await bodyText(page);
check(
  'asset-edit-error-visible',
  page.url().includes('/edit') && text.includes('forced asset edit failure'),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-assets-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Real successful edit: write only the notes field and land on the server-truth detail.
await page.goto(`http://localhost:3000/assets/${ASSET}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2600);
const note = `Edge edit note ${new Date().toISOString()}`;
await page.getByLabel(/Notes/i).fill(note);
await captureBoth(page, 'money-admin-assets-edit-filled');
await page
  .getByRole('button', { name: /Save|Update/i })
  .last()
  .click();
await page.waitForTimeout(3600);
text = await bodyText(page);
check(
  'asset-edit-success-real-write',
  page.url().includes(`/assets/${ASSET}`) && !page.url().includes('/edit') && text.includes(note),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'money-admin-assets-edit-success');

// Impossible input: negative count is visibly rejected before a write.
await page.goto(`http://localhost:3000/assets/${ASSET}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2600);
await page.getByLabel(/Count on hand/i).fill('-1');
await page
  .getByRole('button', { name: /Save|Update/i })
  .last()
  .click();
await page.waitForTimeout(1800);
text = await bodyText(page);
check(
  'asset-edit-impossible-visible',
  page.url().includes('/edit') && /Quantity cannot be negative/i.test(text),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-assets-edit-impossible');
await finishSpine(browser, result, 'assetsEditEdgeWalk');
