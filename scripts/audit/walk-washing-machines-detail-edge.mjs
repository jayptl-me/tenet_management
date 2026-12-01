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
async function open(id = R, wait = 4300) {
  await page.goto(`http://localhost:3000/washing-machines/${id}`, {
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
  'washing-detail-loading-visible',
  !text.includes('could not be read') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-washing-machines-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/washing-machines/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced washing detail failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'washing-detail-error-visible',
  text.includes('forced washing detail failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-washing-machines-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/audit-logs?resource=washing_machine*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced washing audit failure' } }),
  }),
);
await open(R, 8500);
text = await textOf(page);
check(
  'washing-detail-partial-visible',
  text.includes('forced washing audit failure') && text.includes('Audit Spine Machine 1'),
  text.slice(0, 2400),
);
await captureBoth(page, 'home-admin-washing-machines-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
check(
  'washing-detail-impossible-safe',
  /No WashingMachine found|reports no washing machine|not found|could not be read/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-washing-machines-detail-impossible');
await finishSpine(browser, result, 'washingMachinesDetailEdgeWalk');
