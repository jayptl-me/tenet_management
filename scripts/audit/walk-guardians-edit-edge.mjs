#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const G = '6b0eff156451557b52b3e42f';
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
// forced save error
await page.route(`**/api/v1/guardians/${G}`, (r) =>
  r.request().method() === 'PUT'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced guardian save failure' },
        }),
      })
    : r.continue(),
);
await page.goto(`http://localhost:3000/guardians/${G}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3400);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(2600);
let text = await textOf(page);
check(
  'guardian-edit-error-visible',
  page.url().includes('/edit') && text.includes('forced guardian save failure'),
  `${page.url()}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-guardians-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// loading save
await page.route(`**/api/v1/guardians/${G}`, async (r) => {
  if (r.request().method() === 'PUT') {
    await new Promise((x) => setTimeout(x, 10000));
    await r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'late guardian save probe' } }),
    });
  } else await r.continue();
});
await page.goto(`http://localhost:3000/guardians/${G}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3400);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'guardian-edit-loading-visible',
  page.url().includes('/edit') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'people-admin-guardians-edit-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible invalid phone
await page.goto(`http://localhost:3000/guardians/${G}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3400);
await page.getByLabel(/^Phone/i).fill('123');
await captureBoth(page, 'people-admin-guardians-edit-filled');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'guardian-edit-impossible-visible',
  page.url().includes('/edit') && /valid Indian mobile|Phone is required/i.test(text),
  `${page.url()}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-guardians-edit-impossible');
// real non-money success edit
await page.goto(`http://localhost:3000/guardians/${G}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3400);
const marker = `Audit Spine Guardian ${Date.now() % 100000}`;
await page.getByLabel(/^Name/i).fill(marker);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/guardians/${G}`, { timeout: 12000 });
await page.waitForTimeout(2400);
text = await textOf(page);
check(
  'guardian-edit-success-reread',
  text.includes(marker) && !page.url().includes('/edit'),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-guardians-edit-success');
await finishSpine(browser, result, 'guardiansEditEdgeWalk');
