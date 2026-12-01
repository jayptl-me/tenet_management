#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const V = '6b0eff636451557b52b3e434';
const MISSING = '6b0f00000000000000000998';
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
async function open(id = V, wait = 4200) {
  await page.goto(`http://localhost:3000/visitors/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// main detail loading
await page.route(`**/api/v1/visitors/${V}`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late visitor detail probe' } }),
  });
});
await open(V, 1300);
let text = await textOf(page);
check(
  'visitor-detail-loading-visible',
  !/No visitor|not found|could not be loaded/i.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-visitors-detail-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// main detail server error
await page.route(`**/api/v1/visitors/${V}`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced visitor detail failure' } }),
  }),
);
await open(V, 6000);
text = await textOf(page);
check(
  'visitor-detail-error-visible',
  text.includes('forced visitor detail failure') && !/Application error/.test(text),
  text.slice(0, 1200),
);
await captureBoth(page, 'people-admin-visitors-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial audit-trail failure must be visible, not silent empty history
await page.route(`**/api/v1/audit-logs?resource=visitor&resourceId=${V}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced visitor audit failure' } }),
  }),
);
await open(V, 6500);
text = await textOf(page);
check(
  'visitor-detail-partial-audit-visible',
  text.includes('Audit Spine Visitor') && text.includes('forced visitor audit failure'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-visitors-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// valid-shaped absent id
await open(MISSING, 5200);
text = await textOf(page);
check(
  'visitor-detail-impossible-safe',
  /No visitor|not found|could not be loaded/i.test(text) && !text.includes('VISITOR PASS'),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-visitors-detail-impossible');
await finishSpine(browser, result, 'visitorsDetailEdgeWalk');
