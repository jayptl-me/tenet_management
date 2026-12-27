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
const stamp = Date.now();
async function fill(
  email,
  phone = `+9100${'10'}${String(String(stamp).slice(-8)).slice(-6).padStart(6, '0')}`,
) {
  await page.goto(`http://localhost:3000/guardians/new?tenantId=${TENANT}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(3000);
  await page.getByLabel(/Full name/i).fill(`Edge Guardian ${stamp}`);
  await page.getByLabel(/^Phone/i).fill(phone);
  await page.getByLabel(/Email/i).fill(email);
  await page
    .getByLabel(/Relation/i)
    .selectOption('guardian')
    .catch(async () => {
      await page.getByLabel(/Relation/i).click();
      await page.getByText('Guardian').last().click();
    });
}
// Loading create write.
await fill(`edge.guardian.${stamp}@example.com`);
await page.route('**/api/v1/guardians', async (r) => {
  if (r.request().method() === 'POST') {
    await new Promise((x) => setTimeout(x, 10000));
    await r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'late guardian create probe' } }),
    });
  } else await r.continue();
});
await page.getByRole('button', { name: /Save Guardian/i }).click();
await page.waitForTimeout(1000);
let text = await textOf(page);
check(
  'guardian-create-loading-visible',
  page.url().includes('/guardians/new') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-guardians-create-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Real duplicate email server error.
await fill('rajesh.sharma@example.com');
await page.getByRole('button', { name: /Save Guardian/i }).click();
await page.waitForTimeout(3400);
text = await textOf(page);
check(
  'guardian-create-error-visible',
  page.url().includes('/guardians/new') && /already exists|already in use|duplicate/i.test(text),
  `${page.url()}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-guardians-create-error');
// Impossible invalid phone blocked before write.
await fill(`edge.guardian.bad.${stamp}@example.com`, '123');
await page.getByRole('button', { name: /Save Guardian/i }).click();
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'guardian-create-impossible-visible',
  page.url().includes('/guardians/new') && /valid Indian mobile|Phone is required/i.test(text),
  `${page.url()}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-guardians-create-impossible');
await finishSpine(browser, result, 'guardiansCreateEdgeWalk');
