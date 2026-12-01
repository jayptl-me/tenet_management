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
async function open(wait = 4300) {
  await page.goto('http://localhost:3000/floors/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  await page.getByLabel(/Floor Label/i).fill(`Rejected Floor ${Date.now() % 100000}`);
  const level = page.getByLabel(/Floor Level/i);
  await level.fill('92');
  await page.getByLabel(/Initial Room Capacity/i).fill('3');
}
// forced write failure is exact and stays on the form
await page.route('**/api/v1/floors', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced floor create failure' } }),
      })
    : r.continue(),
);
await open();
await fillValid();
await page.getByRole('button', { name: /Save Floor/i }).click();
await page.waitForTimeout(1400);
let text = await textOf(page);
check(
  'floors-create-error-visible',
  text.includes('forced floor create failure') && page.url().includes('/floors/new'),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-floors-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held write never navigates or claims a floor exists
await page.route('**/api/v1/floors', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await page.getByRole('button', { name: /Save Floor/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'floors-create-loading-visible',
  page.url().includes('/floors/new') &&
    !text.includes('forced floor create failure') &&
    !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'home-admin-floors-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible input blocks the write locally
let posts = 0;
await page.route('**/api/v1/floors', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByLabel(/Floor Label/i).fill('Impossible Negative Floor');
await page.getByLabel(/Floor Level/i).fill('-1');
await page.getByRole('button', { name: /Save Floor/i }).click();
await page.waitForTimeout(1200);
text = await textOf(page);
check(
  'floors-create-impossible-blocked',
  posts === 0 && /level below 0|server refuses/i.test(text),
  `posts=${posts} ${text.slice(0, 1200)}`,
);
await captureBoth(page, 'home-admin-floors-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'floorsCreateEdgeWalk');
