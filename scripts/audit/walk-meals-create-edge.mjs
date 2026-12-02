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
async function open(wait = 2600) {
  await page.goto('http://localhost:3000/meals/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  await page.getByRole('button', { name: /^Resident$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: /^Date$/i }).click();
  await page.getByRole('button', { name: /^Today$/i }).click();
  await page.getByRole('combobox', { name: /^Meal$/i }).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.getByLabel(/^Comment$/i).fill('Lunch was fresh and warm');
}
// forced create write failure is exact
await page.route('**/api/v1/meals', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced meal create failure' } }),
      })
    : r.continue(),
);
await open();
await fillValid();
await page.getByRole('button', { name: /Save the rating/i }).click();
await page.waitForTimeout(1400);
let text = await textOf(page);
check(
  'meals-create-error-visible',
  text.includes('forced meal create failure') && page.url().includes('/meals/new'),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-meals-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held create write never leaves or claims success
await page.route('**/api/v1/meals', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await page.getByRole('button', { name: /Save the rating/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'meals-create-loading-visible',
  page.url().includes('/meals/new') && !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1100)}`,
);
await captureBoth(page, 'home-admin-meals-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// a rating with no resident is blocked locally with no write
let posts = 0;
await page.route('**/api/v1/meals', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByRole('button', { name: /^Date$/i }).click();
await page.getByRole('button', { name: /^Today$/i }).click();
await page.getByRole('combobox', { name: /^Meal$/i }).click();
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await page.getByRole('button', { name: /Save the rating/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'meals-create-impossible-blocked',
  posts === 0 && text.includes('A resident is required'),
  `posts=${posts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-meals-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'mealsCreateEdgeWalk');
