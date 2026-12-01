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
async function open() {
  await page.goto('http://localhost:3000/leaves/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2400);
}
async function pickResident() {
  await page.getByRole('button', { name: /^Resident$/i }).click();
  await page.getByRole('option').first().click();
  await page.waitForTimeout(500);
}
async function pickDates(from = '20', to = '21') {
  await page.getByRole('button', { name: /From date/i }).click();
  await page.getByRole('button', { name: from, exact: true }).first().click();
  await page.getByRole('button', { name: /To date/i }).click();
  await page.getByRole('button', { name: to, exact: true }).first().click();
}
async function fill(from = '20', to = '21') {
  await pickResident();
  await pickDates(from, to);
  await page.getByLabel(/Reason for the leave/i).fill('Edge leave proof');
}
// forced POST failure
await open();
await fill();
await page.route('**/api/v1/leaves', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced leave create failure' } }),
      })
    : r.continue(),
);
await page.getByRole('button', { name: /File the request/i }).click();
await page.waitForTimeout(2500);
let text = await textOf(page);
check(
  'leaves-create-error-visible',
  text.includes('forced leave create failure'),
  text.slice(0, 1500),
);
await captureBoth(page, 'people-admin-leaves-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// delayed POST stays in progress and is aborted before mutation
await open();
await fill();
await page.route('**/api/v1/leaves', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /File the request/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'leaves-create-loading-visible',
  /Filing|File the request/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-leaves-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// inverted range is refused before POST
await open();
await fill('21', '20');
let posts = 0;
await page.route('**/api/v1/leaves', (r) => {
  if (r.request().method() === 'POST') posts += 1;
  return r.continue();
});
await page.getByRole('button', { name: /File the request/i }).click();
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'leaves-create-impossible-blocked',
  text.includes('The from date must be on or before the to date.') && posts === 0,
  `posts=${posts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'people-admin-leaves-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'leavesCreateEdgeWalk');
