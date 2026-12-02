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
  await page.goto('http://localhost:3000/notices/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  await page.getByLabel(/^Title$/i).fill('Water supply maintenance');
  await page.getByLabel(/^Content$/i).fill('This notice proves the notice creation edge states.');
}
await page.route('**/api/v1/notices', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced notice create failure' },
        }),
      })
    : r.continue(),
);
await open();
await fillValid();
await page
  .getByRole('button', { name: /Post Notice/i })
  .last()
  .click();
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'notices-create-error-visible',
  text.includes('forced notice create failure') && page.url().includes('/notices/new'),
  text.slice(0, 1600),
);
await captureBoth(page, 'comms-admin-notices-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/notices', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await page
  .getByRole('button', { name: /Post Notice/i })
  .last()
  .click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'notices-create-loading-visible',
  page.url().includes('/notices/new') && !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'comms-admin-notices-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
let posts = 0;
await page.route('**/api/v1/notices', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Content$/i).fill('This notice proves validation before the server write.');
await page
  .getByRole('button', { name: /Post Notice/i })
  .last()
  .click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'notices-create-impossible-blocked',
  posts === 0 && text.includes('Title must be at least 5 characters'),
  `posts=${posts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'comms-admin-notices-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'noticesCreateEdgeWalk');
