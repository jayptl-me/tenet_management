#!/usr/bin/env node
import {
  adminPage,
  captureBoth,
  finishSpine,
  spineResult,
  loginToken,
  API,
  WEB,
} from './spine-lib.mjs';
const R = '6b0ee20236b9fb7376debe47';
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
async function open(wait = 4200) {
  await page.goto(`${WEB}/rooms/${R}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function openConfirm() {
  await open();
  await page.getByRole('button', { name: /Take it out of service/i }).click();
  await page.waitForTimeout(700);
}
// forced failure before mutation
await openConfirm();
await page.route(`**/api/v1/rooms/${R}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced room retire failure' } }),
      })
    : r.continue(),
);
await page
  .getByRole('dialog')
  .getByRole('button', { name: /Take it out of service/i })
  .click();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'rooms-retire-error-visible',
  text.includes('forced room retire failure'),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-rooms-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending write stays inside confirmation and is aborted before mutation
await openConfirm();
await page.route(`**/api/v1/rooms/${R}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page
  .getByRole('dialog')
  .getByRole('button', { name: /Take it out of service/i })
  .click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'rooms-retire-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-rooms-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// reversible out-of-service success on a vacant room
await openConfirm();
await page
  .getByRole('dialog')
  .getByRole('button', { name: /Take it out of service/i })
  .click();
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'rooms-retire-success-visible',
  text.includes('Room R03 is out of service') && text.includes('Out of service'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-rooms-retire-success');
// repeat retire is impossible: control is disabled and no repeat write control is available
text = await textOf(page);
const disabled = await page
  .getByRole('button', { name: /Take it out of service/i })
  .isDisabled()
  .catch(() => false);
check(
  'rooms-retire-impossible-repeat',
  disabled && text.includes('Out of service'),
  `disabled=${disabled}\n${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-rooms-retire-impossible');
// restore the reversible fixture state after proof
const token = await loginToken();
const restore = await fetch(`${API}/rooms/${R}`, {
  method: 'PUT',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ isActive: true }),
});
if (!restore.ok) result.notes.push(`fixture restore HTTP ${restore.status}`);
await finishSpine(browser, result, 'roomsRetireEdgeWalk');
