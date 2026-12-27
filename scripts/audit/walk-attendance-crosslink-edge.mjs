#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const A = '6b0f188bde1a9f0078a1e62f';
const MISSING = '6b0f00000000000000000996';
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
async function open(id = A, wait = 4300) {
  await page.goto(`http://localhost:3000/attendance/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// success: resident and same-resident day links render from server data
await open();
let text = await textOf(page);
const tenantLinks = await page.locator('a[href^="/tenants/"]').count();
const attendanceLinks = await page.locator('a[href^="/attendance/"]').count();
check(
  'attendance-crosslink-success-links',
  tenantLinks > 0 && attendanceLinks > 0 && text.includes('The days of this resident'),
  `tenantLinks=${tenantLinks} attendanceLinks=${attendanceLinks}\n${text.slice(0, 1700)}`,
);
await captureBoth(page, 'people-admin-attendance-crosslink-success');
// empty pattern groups are explicit on the real record
text = await textOf(page);
check(
  'attendance-crosslink-empty-explicit',
  text.includes('The resident has no absent day in this window.') &&
    text.includes('The resident has no leave day in this window.'),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-attendance-crosslink-empty');
// loading resident history must not render false empty pattern groups
await page.route('**/api/v1/attendance?*', async (r) => {
  const u = new URL(r.request().url());
  if (!u.searchParams.get('tenantId')) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(A, 1700);
text = await textOf(page);
check(
  'attendance-crosslink-loading-not-false-empty',
  !text.includes('The resident has no absent day in this window.') &&
    !text.includes('no record at all for this resident'),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-attendance-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// linked resident target error: the attendance link reaches the tenant route and exact target failure is visible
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
      error: { message: 'forced attendance resident read failure' },
    }),
  });
});
await page.locator('a[href^="/tenants/"]').first().click();
await page.waitForTimeout(3600);
text = await textOf(page);
check(
  'attendance-crosslink-error-visible',
  tenantRead &&
    page.url().includes(`/tenants/${hostId}`) &&
    text.includes('forced attendance resident read failure'),
  `tenantRead=${tenantRead} host=${hostId} url=${page.url()}\n${text.slice(0, 1600)}`,
);
await captureBoth(page, 'people-admin-attendance-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial: record and resident link render while audit trail fails exactly
await page.route(`**/api/v1/audit-logs?resource=attendance&resourceId=${A}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced attendance crosslink audit failure' },
    }),
  }),
);
await open();
text = await textOf(page);
check(
  'attendance-crosslink-partial-visible',
  text.includes('forced attendance crosslink audit failure') &&
    (await page.locator('a[href^="/tenants/"]').count()) > 0,
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-attendance-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible id exposes no cross-links
await open(MISSING);
text = await textOf(page);
check(
  'attendance-crosslink-impossible-safe',
  /no attendance|not found|reports no/i.test(text) &&
    (await page.locator('a[href^="/tenants/"]').count()) === 0,
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-attendance-crosslink-impossible');
await finishSpine(browser, result, 'attendanceCrosslinkEdgeWalk');
