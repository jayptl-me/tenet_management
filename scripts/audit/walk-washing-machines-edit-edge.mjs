#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f0fc26451557b52b3e485',
  M = '6b0f00000000000000000977';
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
async function open(id = R, wait = 3900) {
  await page.goto(`http://localhost:3000/washing-machines/${id}/edit`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/washing-machines/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'washing-edit-loading-visible',
  !text.includes('could not be read') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-washing-machines-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/washing-machines/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced washing edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'washing-edit-error-visible',
  text.includes('forced washing edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-washing-machines-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
let puts = 0;
await page.route(`**/api/v1/washing-machines/${R}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Timer Duration/i).fill('5');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'washing-edit-impossible-blocked',
  puts === 0 && /Minimum 10 minutes|expected number to be >=10/i.test(text),
  `puts=${puts} ${text.slice(0, 1500)}`,
);
await captureBoth(page, 'home-admin-washing-machines-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
const label = `Audit edge machine ${new Date().toISOString().slice(11, 16)}`;
await open();
await page.getByLabel(/^Label/i).fill(label);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/washing-machines/${R}`, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2400);
text = await textOf(page);
check(
  'washing-edit-real-success-readback',
  text.includes(label) &&
    (page.url().includes(`/washing-machines/${R}`) || page.url().endsWith('/washing-machines')),
  `${page.url()} ${text.slice(0, 1900)}`,
);
await captureBoth(page, 'home-admin-washing-machines-edit-success');
await open(M);
text = await textOf(page);
check(
  'washing-edit-missing-safe',
  /No Washing machine found|No WashingMachine found|reports no washing machine|not found|could not be read/i.test(
    text,
  ) && !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'washingMachinesEditEdgeWalk');
