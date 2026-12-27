#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const R = '6b0ee20236b9fb7376debe45';
const EMPTY = '6b0ee20236b9fb7376debe47';
const MISSING = '6b0f00000000000000000987';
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
  await page.goto(`http://localhost:3000/rooms/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// success: floor and resident cross-links render from server data
await open();
let text = await textOf(page);
const floorLinks = await page.locator('a[href^="/floors/"]').count();
const tenantLinks = await page.locator('a[href^="/tenants/"]').count();
check(
  'rooms-crosslink-success-links',
  floorLinks > 0 && tenantLinks > 0 && text.includes('Room R01'),
  `floor=${floorLinks} tenants=${tenantLinks}\n${text.slice(0, 1700)}`,
);
await captureBoth(page, 'home-admin-rooms-crosslink-success');
// vacant room exposes empty resident relation without tenant links
await open(EMPTY);
text = await textOf(page);
check(
  'rooms-crosslink-empty-explicit',
  text.includes('Room R03') &&
    (text.includes('Free') || text.includes('Nobody')) &&
    (await page.locator('a[href^="/tenants/"]').count()) === 0,
  `tenantLinks=${await page.locator('a[href^="/tenants/"]').count()}\n${text.slice(0, 1800)}`,
);
await captureBoth(page, 'home-admin-rooms-crosslink-empty');
// loading never exposes false cross-links or missing state
await page.route(`**/api/v1/rooms/${R}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(R, 1400);
text = await textOf(page);
check(
  'rooms-crosslink-loading-safe',
  !text.includes('room could not be found') &&
    (await page.locator('a[href^="/tenants/"]').count()) === 0 &&
    !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-rooms-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// resident target error after walking the link
await open();
const href = await page.locator('a[href^="/tenants/"]').first().getAttribute('href');
const tenantId = (href ?? '').split('/').pop();
let read = false;
await page.route(`**/api/v1/tenants/${tenantId}`, (r) => {
  read = true;
  return r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced room resident read failure' },
    }),
  });
});
await page.locator('a[href^="/tenants/"]').first().click();
await page.waitForTimeout(3600);
text = await textOf(page);
check(
  'rooms-crosslink-error-visible',
  read &&
    page.url().includes(`/tenants/${tenantId}`) &&
    text.includes('forced room resident read failure'),
  `read=${read} url=${page.url()}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'home-admin-rooms-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// audit failure stays exact while links remain usable
await page.route(`**/api/v1/audit-logs?resource=room&resourceId=${R}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced room crosslink audit failure' },
    }),
  }),
);
await open();
text = await textOf(page);
check(
  'rooms-crosslink-partial-visible',
  text.includes('forced room crosslink audit failure') &&
    (await page.locator('a[href^="/tenants/"]').count()) > 0,
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-rooms-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id exposes no cross-links
await open(MISSING);
text = await textOf(page);
check(
  'rooms-crosslink-impossible-safe',
  /room could not be found|room not found|not found/i.test(text) &&
    (await page.locator('a[href^="/tenants/"]').count()) === 0,
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-rooms-crosslink-impossible');
await finishSpine(browser, result, 'roomsCrosslinkEdgeWalk');
