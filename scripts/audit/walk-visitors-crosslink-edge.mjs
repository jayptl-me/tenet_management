#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const V = '6b0eff636451557b52b3e434';
const T = '6b0ee20236b9fb7376debe64';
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
async function open(wait = 3600) {
  await page.goto(`http://localhost:3000/visitors/${V}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// success: host-resident and room links are real, and the write trail/resident communication panels are populated
await open();
let text = await textOf(page);
const tenantLinks = await page.locator('a[href^="/tenants/"]').count();
const roomLinks = await page.locator('a[href^="/rooms/"]').count();
check(
  'visitor-crosslink-success-links',
  tenantLinks > 0 &&
    roomLinks > 0 &&
    /What the resident was told/.test(text) &&
    /The pass was registered|Re-approved|Cancelled/.test(text),
  `tenantLinks=${tenantLinks} roomLinks=${roomLinks}\n${text.slice(0, 1800)}`,
);
await captureBoth(page, 'people-admin-visitors-crosslink-success');
// empty audit trail is explicit, not blank
await page.route(`**/api/v1/audit-logs?resource=visitor&resourceId=${V}*`, (r) =>
  r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: [] }),
  }),
);
await open();
text = await textOf(page);
check(
  'visitor-crosslink-empty-explicit',
  text.includes('The server holds no write entry for this pass'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-visitors-crosslink-empty');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// loading audit trail must not render as false empty
await page.route(`**/api/v1/audit-logs?resource=visitor&resourceId=${V}*`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(1800);
text = await textOf(page);
check(
  'visitor-crosslink-loading-not-false-empty',
  text.includes('reading the server...') &&
    !text.includes('The server holds no write entry for this pass'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-visitors-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// linked host target error: the visitor link takes the admin to the tenant route and its exact read failure is visible there
await open();
const hostHref = await page.locator('a[href^="/tenants/"]').first().getAttribute('href');
const hostId = (hostHref ?? '').split('/').pop();
let tenantRead = false;
await page.route(`**/api/v1/tenants/${hostId}`, (r) => {
  tenantRead = true;
  return r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced visitor host read failure' },
    }),
  });
});
await page.locator('a[href^="/tenants/"]').first().click();
await page.waitForTimeout(3600);
text = await textOf(page);
check(
  'visitor-crosslink-error-visible',
  tenantRead &&
    page.url().includes(`/tenants/${hostId}`) &&
    text.includes('forced visitor host read failure'),
  `tenantRead=${tenantRead} host=${hostId} url=${page.url()}\n${text.slice(0, 1600)}`,
);
await captureBoth(page, 'people-admin-visitors-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial: core pass and host links render while the dependent audit trail fails exactly
await page.route(`**/api/v1/audit-logs?resource=visitor&resourceId=${V}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced visitor audit read failure' },
    }),
  }),
);
await open();
text = await textOf(page);
check(
  'visitor-crosslink-partial-visible',
  text.includes('forced visitor audit read failure') &&
    (await page.locator('a[href^="/tenants/"]').count()) > 0,
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-visitors-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible id exposes no cross-links
await page.goto(`http://localhost:3000/visitors/${MISSING}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3600);
text = await textOf(page);
check(
  'visitor-crosslink-impossible-safe',
  text.includes('No Visitor found') && (await page.locator('a[href^="/tenants/"]').count()) === 0,
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-visitors-crosslink-impossible');
await finishSpine(browser, result, 'visitorsCrosslinkEdgeWalk');
