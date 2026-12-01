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
async function open(wait = 2800) {
  await page.goto('http://localhost:3000/laundry/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  const minute = (Math.floor(Date.now() / 1000) + 70) % 1440;
  const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  await page.getByRole('button', { name: /^Resident$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: /^Slot date$/i }).click();
  await page.getByRole('button', { name: /^Today$/i }).click();
  await page.getByLabel(/^Slot time$/i).fill(time);
  await page.getByLabel(/^Number of items$/i).fill('7');
  return time;
}
await page.route('**/api/v1/laundry-slots', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced laundry create failure' },
        }),
      })
    : r.continue(),
);
await open();
await fillValid();
await page.getByRole('button', { name: /Book the slot/i }).click();
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'laundry-create-error-visible',
  text.includes('forced laundry create failure') && page.url().includes('/laundry/new'),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-laundry-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/laundry-slots', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await page.getByRole('button', { name: /Book the slot/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'laundry-create-loading-visible',
  page.url().includes('/laundry/new') && !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'home-admin-laundry-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
let posts = 0;
await page.route('**/api/v1/laundry-slots', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByRole('button', { name: /^Slot date$/i }).click();
await page.getByRole('button', { name: /^Today$/i }).click();
await page.getByLabel(/^Slot time$/i).fill('11:59');
await page.getByLabel(/^Number of items$/i).fill('7');
await page.getByRole('button', { name: /Book the slot/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'laundry-create-impossible-blocked',
  posts === 0 && /resident is required|select the resident/i.test(text),
  `posts=${posts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-laundry-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'laundryCreateEdgeWalk');
