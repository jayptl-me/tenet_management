#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0f5e2f63af74ae04e0c33b',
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
await open();
let text = await textOf(page);
const floor = await page
  .locator('a[href^="/floors/"]')
  .first()
  .getAttribute('href')
  .catch(() => null);
check(
  'washing-crosslink-success-visible',
  Boolean(floor) &&
    text.includes('Audit Spine Machine Replacement') &&
    text.includes('Ground Floor'),
  `floor=${floor} ${text.slice(0, 1200)}`,
);
await captureBoth(page, 'home-admin-washing-machines-crosslink-success');
await page.route(`**/api/v1/washing-machines/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
const stale = await page
  .locator('a[href^="/floors/"]')
  .first()
  .isVisible()
  .catch(() => false);
text = await textOf(page);
check(
  'washing-crosslink-loading-hides-actions',
  !stale && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-washing-machines-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route(`**/api/v1/washing-machines/${R}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced washing crosslink failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'washing-crosslink-error-visible',
  text.includes('forced washing crosslink failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'home-admin-washing-machines-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/audit-logs?resource=washing_machine*', (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced washing crosslink audit failure' },
    }),
  }),
);
await open();
text = await textOf(page);
const floorVisible = await page
  .locator('a[href^="/floors/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'washing-crosslink-partial-visible',
  text.includes('forced washing crosslink audit failure') && floorVisible,
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-washing-machines-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open(M);
text = await textOf(page);
const visible = await page
  .locator('a[href^="/floors/"]')
  .first()
  .isVisible()
  .catch(() => false);
check(
  'washing-crosslink-impossible-safe',
  /No Washing machine found|No WashingMachine found|reports no washing machine|not found|could not be read/i.test(
    text,
  ) && !visible,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-washing-machines-crosslink-impossible');
await finishSpine(browser, result, 'washingMachinesCrosslinkEdgeWalk');
