#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const F = '6b0f46e863af74ae04e0c2d9';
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
async function open(path = '/washing-machines', wait = 4300) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await open(`/washing-machines?floorId=${F}`);
let text = await textOf(page);
check(
  'washing-list-empty-visible',
  /No washing machine|No machine/i.test(text),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-washing-machines-list-empty');
await page.route('**/api/v1/washing-machines?*page=1&limit=100*', async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(`/washing-machines?floorId=${F}`, 1400);
text = await textOf(page);
check(
  'washing-list-loading-visible',
  !/No washing machine|No machine/i.test(text) && !/Application error/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-washing-machines-list-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/washing-machines?*page=1&limit=100*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced washing ledger failure' } }),
  }),
);
await open('/washing-machines');
text = await textOf(page);
check(
  'washing-list-error-visible',
  text.includes('forced washing ledger failure') &&
    !text.includes('No washing machine is registered yet'),
  text.slice(0, 1800),
);
await captureBoth(page, 'home-admin-washing-machines-list-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/washing-machines?*', (r) => {
  if (r.request().url().includes('status=available')) {
    return r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced washing count failure' } }),
    });
  }
  return r.continue();
});
await open('/washing-machines?floorId=6b0ee20236b9fb7376debe42', 9000);
text = await textOf(page);
check(
  'washing-list-partial-visible',
  text.includes('forced washing count failure') && /WM|washing/i.test(text),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-washing-machines-list-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'washingMachinesListEdgeWalk');
