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
function stamp(delta) {
  const d = new Date(Date.now() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
async function fillValid() {
  await page.goto('http://localhost:3000/visitors/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: /^Tenant$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByLabel(/Visitor name/i).fill(`Edge Visitor ${Date.now() % 100000}`);
  await page.getByLabel(/Visitor phone/i).fill('+919812345670');
  await page.getByLabel(/^Purpose$/i).fill('Family Visit');
  await page.getByLabel(/Expected arrival/i).fill(stamp(86400000));
  await page.waitForTimeout(500);
}
// forced create error
await fillValid();
await page.route('**/api/v1/visitors', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced visitor create failure' },
        }),
      })
    : r.continue(),
);
await page
  .getByRole('button', { name: /Register Visitor/i })
  .last()
  .click();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'visitor-create-error-visible',
  text.includes('forced visitor create failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'people-admin-visitors-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending create write; abort it so the held request can never become a real mutation
await fillValid();
await page.route('**/api/v1/visitors', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page
  .getByRole('button', { name: /Register Visitor/i })
  .last()
  .click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'visitor-create-loading-visible',
  /Registering|Saving|Register Visitor/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-visitors-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible past-arrival input is stopped before the server write
await fillValid();
await page.getByLabel(/Expected arrival/i).fill(stamp(-86400000));
let posts = 0;
await page.route('**/api/v1/visitors', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await page
  .getByRole('button', { name: /Register Visitor/i })
  .last()
  .click();
await page.waitForTimeout(1800);
text = await textOf(page);
check(
  'visitor-create-impossible-validation',
  text.includes('Expected arrival is in the past') && posts === 0,
  `posts=${posts}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-visitors-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'visitorsCreateEdgeWalk');
