#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f17416451557b52b3e4c9',
  M = '6b0f00000000000000000978';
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
  await page.goto(`http://localhost:3000/laundry/${id}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/laundry-slots/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'laundry-edit-loading-visible',
  !text.includes('reports no laundry slot') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-laundry-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/laundry-slots/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced laundry edit read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'laundry-edit-error-visible',
  text.includes('forced laundry edit read failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-laundry-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
let puts = 0;
await page.route(`**/api/v1/laundry-slots/${R}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Item count$/i).fill('0');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'laundry-edit-impossible-blocked',
  puts === 0 && /at least 1|minimum|greater/i.test(text),
  `puts=${puts} ${text.slice(0, 1500)}`,
);
await captureBoth(page, 'home-admin-laundry-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
const note = `Audit edge laundry correction ${new Date().toISOString().slice(11, 16)}`;
await open();
await page.getByLabel(/^Notes/i).fill(note);
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/laundry/${R}`, { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2400);
text = await textOf(page);
check(
  'laundry-edit-real-success-readback',
  text.includes(note) && page.url().includes(`/laundry/${R}`),
  `${page.url()} ${text.slice(0, 1900)}`,
);
await captureBoth(page, 'home-admin-laundry-edit-success');
await open(M);
text = await textOf(page);
check(
  'laundry-edit-missing-safe',
  /No Laundry slot found|reports no laundry slot|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await finishSpine(browser, result, 'laundryEditEdgeWalk');
