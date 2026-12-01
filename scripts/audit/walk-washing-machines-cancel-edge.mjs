#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult, API } from './spine-lib.mjs';
const R = '6b0f0fc26451557b52b3e485';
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
  await page.goto(`http://localhost:3000/washing-machines/${R}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open();
let text = await textOf(page);
if (!text.includes('Release Machine')) {
  const login = await fetch(API + '/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  const token = login.data?.accessToken;
  await fetch(API + `/washing-machines/${R}/claim`, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ timerDuration: 10 }),
  });
  await open();
  text = await textOf(page);
}
if (!text.includes('Release Machine')) throw new Error('need in-use machine fixture');
await page.route(`**/api/v1/washing-machines/${R}/release`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced washing release failure' } }),
  }),
);
await page.getByRole('button', { name: /Release Machine/i }).click();
await page.getByRole('button', { name: /Release it/i }).click();
await page.waitForTimeout(1400);
text = await textOf(page);
check(
  'washing-cancel-error-visible',
  text.includes('forced washing release failure'),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-washing-machines-cancel-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
await page.route(`**/api/v1/washing-machines/${R}/release`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await page.getByRole('button', { name: /Release Machine/i }).click();
await page.getByRole('button', { name: /Release it/i }).click();
await page.waitForTimeout(900);
text = await textOf(page);
check(
  'washing-cancel-loading-visible',
  !/Application error/.test(text) && text.includes('Release Machine'),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-washing-machines-cancel-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
await page.getByRole('button', { name: /Release Machine/i }).click();
await page.getByRole('button', { name: /Release it/i }).click();
await page.waitForTimeout(3000);
text = await textOf(page);
check(
  'washing-cancel-real-success-readback',
  text.includes('Free to claim') && text.includes('server says'),
  text.slice(0, 2100),
);
await captureBoth(page, 'home-admin-washing-machines-cancel-success');
await open();
text = await textOf(page);
check(
  'washing-cancel-impossible-blocked',
  text.includes('Free to claim') && !text.includes('Release Machine'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-washing-machines-cancel-impossible');
await finishSpine(browser, result, 'washingMachinesCancelEdgeWalk');
