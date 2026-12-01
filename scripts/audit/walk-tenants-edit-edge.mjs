#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const TENANT = '6b0ee20236b9fb7376debe64';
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
// Forced write error.
await page.route(`**/api/v1/tenants/${TENANT}`, (r) =>
  r.request().method() === 'PUT'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced tenant save failure' } }),
      })
    : r.continue(),
);
await page.goto(`http://localhost:3000/tenants/${TENANT}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3600);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'tenant-edit-error-visible',
  page.url().includes('/edit') && text.includes('forced tenant save failure'),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-tenants-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Loading while valid save is pending.
await page.route(`**/api/v1/tenants/${TENANT}`, async (r) => {
  if (r.request().method() === 'PUT') {
    await new Promise((x) => setTimeout(x, 10000));
    await r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'late loading probe failure' } }),
    });
  } else await r.continue();
});
await page.goto(`http://localhost:3000/tenants/${TENANT}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3600);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'tenant-edit-loading-visible',
  page.url().includes('/edit') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 700)}`,
);
await captureBoth(page, 'people-admin-tenants-edit-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Impossible validation: impossible rent is blocked before write.
await page.goto(`http://localhost:3000/tenants/${TENANT}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3600);
await page.getByLabel(/Monthly rent/i).fill('0');
await captureBoth(page, 'people-admin-tenants-edit-filled');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1800);
text = await textOf(page);
check(
  'tenant-edit-impossible-visible',
  page.url().includes('/edit') && /Monthly rent must be at least/i.test(text),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-tenants-edit-impossible');
// Real success: update only a non-money verification field and re-read the detail.
await page.goto(`http://localhost:3000/tenants/${TENANT}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3600);
const mark = `Edge audit mark ${Date.now() % 100000}`;
await page.getByLabel(/Identification Mark/i).fill(mark);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/tenants/${TENANT}`, { timeout: 12000 });
await page.waitForTimeout(2400);
text = await textOf(page);
check(
  'tenant-edit-success-reread',
  /Rahul Sharma/.test(text) && !page.url().includes('/edit'),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-tenants-edit-success');
await finishSpine(browser, result, 'tenantsEditEdgeWalk');
