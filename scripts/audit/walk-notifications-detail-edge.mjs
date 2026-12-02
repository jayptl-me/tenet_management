#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f642563af74ae04e0c35e',
  M = '6b0f00000000000000000974';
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
async function open(id = R, wait = 4300) {
  await page.goto(`http://localhost:3000/notifications/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route(`**/api/v1/notifications/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
let text = await textOf(page);
check(
  'notifications-detail-loading-visible',
  !text.includes('Notification not found') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'comms-admin-notifications-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/notifications/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced notification detail failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'notifications-detail-error-visible',
  text.includes('forced notification detail failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'comms-admin-notifications-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
check(
  'notifications-detail-impossible-safe',
  /Notification not found|No Notification found|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'comms-admin-notifications-detail-impossible');
await finishSpine(browser, result, 'notificationsDetailEdgeWalk');
