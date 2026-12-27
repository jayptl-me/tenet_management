#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, loginToken, spineResult } from './spine-lib.mjs';
const API = 'http://localhost:8000/api/v1';
const RICH = '6b0ee20436b9fb7376debe86';
const RICH_TENANT = '6b0ee20236b9fb7376debe64';
const MISSING = '6b0f00000000000000000999';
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
async function api(path, init = {}) {
  const res = await fetch(`${API}/${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.data ?? body;
}
const rooms = await api('rooms?limit=100&isActive=true');
const room = (Array.isArray(rooms) ? rooms : (rooms.data ?? [])).find((r) =>
  (r.beds ?? []).some((b) => !b.isOccupied),
);
const bed = (room?.beds ?? []).find((b) => !b.isOccupied)?.bedId;
if (!room || !bed) throw new Error('need vacant bed');
const stamp = Date.now();
const tenantRes = await api('tenants', {
  method: 'POST',
  body: JSON.stringify({
    name: `Rohan Kapoor`,
    email: `guardian-cross-${stamp}@example.com`,
    phone: `+9100${'10'}${String(String(stamp).slice(-8)).slice(-6).padStart(6, '0')}`,
    roomId: room._id,
    bedId: bed,
    moveInDate: new Date().toISOString(),
    depositPaid: 0,
    monthlyRent: 1000,
  }),
});
const tenant = tenantRes.tenant ?? tenantRes;
const tenantId = tenant._id ?? tenant.tenantId;
if (!tenantId) throw new Error('empty fixture tenant missing');
const gRes = await api('guardians', {
  method: 'POST',
  body: JSON.stringify({
    tenantId,
    name: `Rohan Kapoor`,
    phone: `+9100${'11'}${String(String(stamp).slice(-8)).slice(-6).padStart(6, '0')}`,
    email: `cross-guardian-${stamp}@example.com`,
    relation: 'other',
  }),
});
const EMPTY = gRes._id ?? gRes.id ?? gRes.guardian?._id;
if (!EMPTY) throw new Error('empty fixture guardian missing');
const { browser, page } = await adminPage();
async function open(id, wait = 3600) {
  await page.goto(`http://localhost:3000/guardians/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// empty related-record state on a fresh ward with one contact and no bills
await open(EMPTY);
let text = await textOf(page);
check(
  'guardian-crosslink-empty-explicit',
  text.includes('The server holds no invoice for this resident.') &&
    text.includes('No other contact stands behind this resident.'),
  text.slice(0, 1800),
);
await captureBoth(page, 'people-admin-guardians-crosslink-empty');
// success: resident, bill and other-contact links are real and navigable
await open(RICH);
const invoiceLinks = await page.locator('a[href^="/invoices/"]').count();
const tenantLinks = await page.locator('a[href^="/tenants/"]').count();
text = await textOf(page);
check(
  'guardian-crosslink-success-links',
  invoiceLinks > 0 && tenantLinks > 0 && /Edge Guardian|Rajesh Sharma/.test(text),
  `invoiceLinks=${invoiceLinks} tenantLinks=${tenantLinks}\n${text.slice(0, 1800)}`,
);
await captureBoth(page, 'people-admin-guardians-crosslink-success');
// loading related reads must not render as false empty states
await page.route(`**/api/v1/tenants/${RICH_TENANT}/invoices*`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: [] }),
  });
});
await page.route(`**/api/v1/guardians?tenantId=${RICH_TENANT}*`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: [] }),
  });
});
await open(RICH, 1800);
text = await textOf(page);
check(
  'guardian-crosslink-loading-not-false-empty',
  !text.includes('The server holds no invoice for this resident.') &&
    !text.includes('No other contact stands behind this resident.'),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-guardians-crosslink-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// an invoice-read failure must be visible as an error, not as an empty invoice list
await page.route(`**/api/v1/tenants/${RICH_TENANT}/invoices*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced guardian invoice read failure' },
    }),
  }),
);
await open(RICH);
text = await textOf(page);
check(
  'guardian-crosslink-error-visible',
  text.includes('forced guardian invoice read failure'),
  text.slice(0, 2200),
);
await captureBoth(page, 'people-admin-guardians-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// partial: dues fail while the invoice list succeeds; the money panel must say so exactly
await page.route(`**/api/v1/tenants/${RICH_TENANT}/dues*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'forced guardian dues read failure' },
    }),
  }),
);
await open(RICH);
text = await textOf(page);
check(
  'guardian-crosslink-partial-visible',
  text.includes('forced guardian dues read failure') &&
    (await page.locator('a[href^="/invoices/"]').count()) > 0,
  text.slice(0, 2400),
);
await captureBoth(page, 'people-admin-guardians-crosslink-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible id: a valid-shaped absent guardian cannot expose cross-links
await open(MISSING);
text = await textOf(page);
check(
  'guardian-crosslink-impossible-safe',
  text.includes('No Guardian found'),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-guardians-crosslink-impossible');
await finishSpine(browser, result, 'guardiansCrosslinkEdgeWalk');
