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
async function open(wait = 3600) {
  await page.goto('http://localhost:3000/notifications?tab=history', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
await open();
await page.locator('select').first().selectOption('emergency');
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'notifications-list-empty-visible',
  text.includes('No notifications sent yet'),
  text.slice(0, 1400),
);
await captureBoth(page, 'comms-admin-notifications-list-empty');
await page.route('**/api/v1/notifications?*', async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(1400);
text = await textOf(page);
check(
  'notifications-list-loading-visible',
  !text.includes('No notifications sent yet') && !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'comms-admin-notifications-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/notifications?*', (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced notifications list failure' },
        }),
      })
    : r.continue(),
);
await open(4500);
text = await textOf(page);
check(
  'notifications-list-error-visible',
  text.includes('forced notifications list failure') && !text.includes('No notifications sent yet'),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-notifications-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'notificationsListEdgeWalk');
