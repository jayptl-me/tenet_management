#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const L = '6b0f3e2463af74ae04e0c2af';
const MISSING = '6b0f00000000000000000994';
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
async function open(id = L, wait = 3600) {
  await page.goto(`http://localhost:3000/leaves/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// delayed decision-screen read never becomes a false missing state
await page.route(`**/api/v1/leaves/${L}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(L, 1500);
let text = await textOf(page);
check(
  'leaves-edit-loading-visible',
  !text.includes('The server reports no leave for this id.') && !/Application error/.test(text),
  text.slice(0, 1100),
);
await captureBoth(page, 'people-admin-leaves-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced read failure is exact
await page.route(`**/api/v1/leaves/${L}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced leave decision read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'leaves-edit-error-visible',
  text.includes('forced leave decision read failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'people-admin-leaves-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real approval success on a disposable local pending fixture
await open();
await page.getByRole('button', { name: /^Approve$/i }).click();
await page.waitForURL(`**/leaves/${L}`, { timeout: 12000 }).catch(() => {});
await page.waitForTimeout(2800);
text = await textOf(page);
check(
  'leaves-edit-success-approved',
  page.url().includes(`/leaves/${L}`) &&
    /approved/i.test(text) &&
    text.includes('Edge decision proof leave'),
  `url=${page.url()}\n${text.slice(0, 1800)}`,
);
await captureBoth(page, 'people-admin-leaves-edit-success');
// missing id is safe
await open(MISSING);
text = await textOf(page);
check(
  'leaves-edit-impossible-safe',
  /no leave|not found/i.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-leaves-edit-impossible');
await finishSpine(browser, result, 'leavesEditEdgeWalk');
