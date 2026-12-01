#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f069c070838d64cc7bf58',
  M = '6b0f00000000000000000979';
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
async function open(id = R, wait = 3800) {
  await page.goto(`http://localhost:3000/meals/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/meals/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'meals-edit-loading-visible',
  !text.includes('reports no meal feedback') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-meals-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/meals/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced meal edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'meals-edit-error-visible',
  text.includes('forced meal edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-meals-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
let puts = 0;
await page.route(`**/api/v1/meals/${R}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Comment/i).fill('x'.repeat(501));
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'meals-edit-impossible-blocked',
  puts === 0 && /500 characters/i.test(text),
  `puts=${puts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-meals-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
const comment = `Audit edge meal correction ${new Date().toISOString().slice(11, 16)}`;
await open();
await page.getByLabel(/^Comment/i).fill(comment);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/meals/${R}`, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2300);
text = await textOf(page);
check(
  'meals-edit-real-success-readback',
  text.includes(comment) && page.url().includes(`/meals/${R}`),
  `${page.url()} ${text.slice(0, 1900)}`,
);
await captureBoth(page, 'home-admin-meals-edit-success');
await open(M);
text = await textOf(page);
check(
  'meals-edit-missing-safe',
  /No Meal feedback found|reports no meal feedback|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'mealsEditEdgeWalk');
