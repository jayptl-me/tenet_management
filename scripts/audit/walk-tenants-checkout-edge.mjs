#!/usr/bin/env node
import {
  adminPage,
  apiData,
  captureBoth,
  finishSpine,
  loginToken,
  spineResult,
  API,
} from './spine-lib.mjs';
const result = spineResult();
const check = (n, ok, notes = '') => {
  ok ? result.passed++ : (result.failed++, result.notes.push(`${n}: ${notes}`));
};
const textOf = (p) =>
  p
    .locator('body')
    .innerText()
    .catch(() => '');
const token = await loginToken();
const rooms = await apiData(token, 'rooms?limit=100&isActive=true');
const room = rooms.find((r) => (r.beds ?? []).some((b) => !b.isOccupied));
const bed = (room?.beds ?? []).find((b) => !b.isOccupied)?.bedId;
if (!room || !bed) throw new Error('need vacant bed');
const stamp = Date.now();
const res = await fetch(`${API}/tenants`, {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    name: `Aarav Kapoor ${stamp}`,
    email: `checkout.edge.${stamp}@example.com`,
    phone: `+9100${'10'}${String(String(stamp).slice(-8)).slice(-6).padStart(6, '0')}`,
    roomId: room._id,
    bedId: bed,
    moveInDate: new Date().toISOString(),
    depositPaid: 0,
    monthlyRent: 1000,
  }),
});
const body = await res.json().catch(() => ({}));
if (!res.ok)
  throw new Error(`fixture create HTTP ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
const tenant = body.data?.tenant ?? body.data;
const id = tenant?._id ?? tenant?.tenantId;
if (!id) throw new Error('fixture tenant id missing');
const { browser, page } = await adminPage();
await page.goto(`http://localhost:3000/tenants/${id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
await page
  .getByRole('button', { name: /Check Out/i })
  .first()
  .click();
await page.waitForTimeout(1000);
// Loading checkout write.
await page.route(`**/api/v1/tenants/${id}/checkout`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'late checkout probe failure' } }),
  });
});
await page.getByRole('button', { name: /Confirm Checkout/i }).click();
await page.waitForTimeout(1000);
let text = await textOf(page);
check(
  'tenant-checkout-loading-visible',
  (await page.getByRole('dialog').count()) > 0 && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-tenants-cancel-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// Real checkout success, then impossible repeat state.
await page
  .getByRole('button', { name: /Confirm Checkout/i })
  .click()
  .catch(() => {});
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'tenant-checkout-success-reread',
  /checked out|stay closed|move.?out/i.test(text) && !text.includes('forced checkout failure'),
  `${page.url()}\n${text.slice(0, 1200)}`,
);
await captureBoth(page, 'people-admin-tenants-cancel-success');
const checkOutButtons = await page.getByRole('button', { name: /Check Out/i }).count();
check(
  'tenant-checkout-impossible-repeat-safe',
  checkOutButtons === 0,
  `count=${checkOutButtons}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'people-admin-tenants-cancel-impossible');
// Forced checkout server error on a fresh active fixture.
const rooms2 = await apiData(token, 'rooms?limit=100&isActive=true');
const room2 = rooms2.find((r) => (r.beds ?? []).some((b) => !b.isOccupied));
const bed2 = (room2?.beds ?? []).find((b) => !b.isOccupied)?.bedId;
const stamp2 = Date.now() + 1;
const res2 = await fetch(`${API}/tenants`, {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    name: `Checkout Error ${stamp2}`,
    email: `checkout.error.${stamp2}@example.com`,
    phone: `+9100${'11'}${String(String(stamp2).slice(-8)).slice(-6).padStart(6, '0')}`,
    roomId: room2._id,
    bedId: bed2,
    moveInDate: new Date().toISOString(),
    depositPaid: 0,
    monthlyRent: 1000,
  }),
});
const body2 = await res2.json().catch(() => ({}));
if (!res2.ok) throw new Error(`error fixture create HTTP ${res2.status}`);
const tenant2 = body2.data?.tenant ?? body2.data;
const id2 = tenant2?._id ?? tenant2?.tenantId;
await page.route(`**/api/v1/tenants/${id2}/checkout`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced checkout failure' } }),
  }),
);
await page.goto(`http://localhost:3000/tenants/${id2}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
await page
  .getByRole('button', { name: /Check Out/i })
  .first()
  .click();
await page.waitForTimeout(1000);
await page.getByRole('button', { name: /Confirm Checkout/i }).click();
await page.waitForTimeout(2600);
text = await textOf(page);
check(
  'tenant-checkout-error-visible',
  text.includes('forced checkout failure'),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-tenants-cancel-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'tenantsCheckoutEdgeWalk');
