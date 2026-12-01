#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const APPROVED = '6b0f3e2463af74ae04e0c2af';
const PENDING = '6b0f00f96451557b52b3e446';
const MISSING = '6b0f00000000000000000993';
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
async function open(id = APPROVED, wait = 4300) {
  await page.goto(`http://localhost:3000/leaves/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// success: resident and generated attendance cross-links render
await open();
let text = await textOf(page);
check(
  'leaves-crosslink-success-links',
  (await page.locator('a[href^="/tenants/"]').count()) > 0 &&
    (await page.locator('a[href^="/attendance/"]').count()) > 0 &&
    text.includes('The attendance records it wrote'),
  `tenants=${await page.locator('a[href^="/tenants/"]').count()} attendance=${await page.locator('a[href^="/attendance/"]').count()}\n${text.slice(0, 1600)}`,
);
await captureBoth(page, 'people-admin-leaves-crosslink-success');
// empty attendance relation is explicit on a pending leave
await open(PENDING);
text = await textOf(page);
check(
  'leaves-crosslink-empty-explicit',
  text.includes('The server holds no attendance row for these days.'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-leaves-crosslink-empty');
// attendance loading is explicit, not false-empty
await page.route('**/api/v1/attendance?*', async (r) => {
  const u = new URL(r.request().url());
  if (!u.searchParams.get('tenantId')) return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(APPROVED, 1500);
text = await textOf(page);
check(
  'leaves-crosslink-loading-visible',
  text.includes('The server is answering with the rows of these days.') &&
    !text.includes('The server holds no attendance row for these days.'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-leaves-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// resident target error after walking the link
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
      error: { message: 'forced leave resident read failure' },
    }),
  });
});
await page.locator('a[href^="/tenants/"]').first().click();
await page.waitForTimeout(3500);
text = await textOf(page);
check(
  'leaves-crosslink-error-visible',
  tenantRead &&
    page.url().includes(`/tenants/${hostId}`) &&
    text.includes('forced leave resident read failure'),
  `tenantRead=${tenantRead} url=${page.url()}\n${text.slice(0, 1400)}`,
);
await captureBoth(page, 'people-admin-leaves-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial audit failure stays exact while record and links render
await page.route(`**/api/v1/audit-logs?resource=leave_application&resourceId=${APPROVED}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced leave crosslink audit failure' },
    }),
  }),
);
await open();
text = await textOf(page);
check(
  'leaves-crosslink-partial-visible',
  text.includes('forced leave crosslink audit failure') &&
    (await page.locator('a[href^="/attendance/"]').count()) > 0,
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-leaves-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id exposes no cross-links
await open(MISSING);
text = await textOf(page);
check(
  'leaves-crosslink-impossible-safe',
  /no leave application found|no leave|not found/i.test(text) &&
    (await page.locator('a[href^="/tenants/"]').count()) === 0,
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-leaves-crosslink-impossible');
await finishSpine(browser, result, 'leavesCrosslinkEdgeWalk');
