#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  finishPortal,
} from './portal-edge-lib.mjs';
const API = 'http://localhost:8000/api/v1';
async function login() {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  });
  return (await r.json()).data.accessToken;
}
async function resetPending(token) {
  const r = await fetch(`${API}/leaves/my`, { headers: { authorization: `Bearer ${token}` } });
  const b = await r.json();
  let tenantId = null;
  for (const x of b.data || []) {
    tenantId = tenantId || x.tenantId;
    if (x.status === 'pending')
      await fetch(`${API}/leaves/${x._id}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: '{}',
      });
  }
  return tenantId;
}
async function createPending(page) {
  const token = await login();
  const tenantId = await resetPending(token);
  const day = 10 + Math.floor(Math.random() * 10);
  const ds = `2027-01-${String(day).padStart(2, '0')}`;
  const de = `2027-01-${String(day + 1).padStart(2, '0')}`;
  await fetch(`${API}/leaves`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ tenantId, fromDate: ds, toDate: de, reason: 'Family function in Pune' }),
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  for (let i = 0; i < 12; i++) {
    await page
      .evaluate(() =>
        document
          .querySelector('flt-semantics-placeholder')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      )
      .catch(() => {});
    await page.waitForTimeout(500);
    if ((await page.locator('flt-semantics[role="button"]').count()) > 1) break;
  }
}
async function clickCancel(page) {
  await page.mouse.click(810, 252);
  await page.waitForTimeout(700);
  await page.mouse.click(260, 492);
}
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const path = '/tenant/leaves';
const emptySetup = async (c) => {
  await c.route('**/api/v1/leaves/my', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-cancel-empty',
  emptySetup,
);
check(
  result,
  'tenant-leave-cancel-empty-no-action',
  shots.lightText.includes('No leave applications') && !shots.lightText.includes('Cancel'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/leaves\/[0-9a-f]{24}\/cancel$/, async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-cancel-loading',
  loadingSetup,
  async (page) => {
    await createPending(page);
    await clickCancel(page);
    await page.waitForTimeout(400);
  },
);
check(
  result,
  'tenant-leave-cancel-loading-visible',
  !shots.lightText.includes('server is temporarily unavailable') && shots.light > 10000,
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/leaves\/[0-9a-f]{24}\/cancel$/, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced leave cancel failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-cancel-error',
  errorSetup,
  async (page) => {
    await createPending(page);
    await clickCancel(page);
    await page.waitForTimeout(1700);
  },
);
check(
  result,
  'tenant-leave-cancel-error-visible',
  /temporarily unavailable|forced leave cancel failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-cancel-success',
  null,
  async (page) => {
    await createPending(page);
    await clickCancel(page);
    await page.waitForTimeout(3200);
  },
);
check(
  result,
  'tenant-leave-cancel-success-visible',
  shots.lightText.includes('Cancelled') && shots.lightText.includes('Family function in Pune'),
  shots.lightText.slice(0, 2200),
);
const partialSetup = async (c) => {
  let cancelled = false;
  await c.route(/\/api\/v1\/leaves(\/my|\/[0-9a-f]{24}\/cancel)$/, (r) => {
    const url = r.request().url();
    if (url.endsWith('/cancel')) {
      cancelled = true;
      return r.continue();
    }
    if (cancelled && url.endsWith('/my'))
      return r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced leave reload failure' } }),
      });
    return r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-cancel-partial',
  partialSetup,
  async (page) => {
    await createPending(page);
    await clickCancel(page);
    await page.waitForTimeout(2600);
  },
);
check(
  result,
  'tenant-leave-cancel-partial-truth',
  /temporarily unavailable|forced leave reload failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No leave applications'),
  shots.lightText.slice(0, 2000),
);
await finishPortal(browser, result, 'portalTenantLeavesCancelEdgeWalk');
