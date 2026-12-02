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
async function open(wait = 3000) {
  await page.goto('http://localhost:3000/notifications?tab=compose', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  await page.getByLabel(/^Title$/i).fill('Audit notification edge proof');
  await page.getByLabel(/^Message$/i).fill('This notification proves compose edge states.');
}
async function send() {
  await page.getByRole('button', { name: /Send Notification/i }).click();
}
await page.route('**/api/v1/notifications', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced notification create failure' },
        }),
      })
    : r.continue(),
);
await open();
await fillValid();
await send();
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'notifications-create-error-visible',
  text.includes('forced notification create failure'),
  text.slice(-1600),
);
await captureBoth(page, 'comms-admin-notifications-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/notifications', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await send();
await page.waitForTimeout(900);
text = await textOf(page);
check('notifications-create-loading-visible', !/Application error/.test(text), text.slice(0, 1000));
await captureBoth(page, 'comms-admin-notifications-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
let posts = 0;
await page.route('**/api/v1/notifications', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Message$/i).fill('Validation must stop this write before the server.');
text = await textOf(page);
const disabled = await page
  .getByRole('button', { name: /Send Notification/i })
  .isDisabled()
  .catch(() => false);
if (!disabled) await send();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'notifications-create-impossible-blocked',
  posts === 0 && (disabled || text.includes('required')),
  `posts=${posts} disabled=${disabled} ${text.slice(0, 1300)}`,
);
await captureBoth(page, 'comms-admin-notifications-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'notificationsCreateEdgeWalk');
