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
async function login(email, password) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return (await r.json()).data.accessToken;
}
async function tenantToken() {
  return login('rahul@example.com', 'password123');
}
async function todayRecord() {
  const t = await tenantToken();
  const r = await fetch(`${API}/attendance/my?limit=5`, {
    headers: { authorization: `Bearer ${t}` },
  });
  const rows = (await r.json()).data || [];
  const day = new Date().toISOString().slice(0, 10);
  return rows.find((x) => String(x.date).startsWith(day));
}
async function resetCheckout() {
  const row = await todayRecord();
  if (!row?._id || !row.checkOut) return row;
  const a = await login('admin@pgmanagement.local', process.env.ADMIN_PASSWORD);
  await fetch(`${API}/attendance/${row._id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${a}` },
    body: JSON.stringify({ checkOut: '', notes: 'Night shift sign-out' }),
  });
  return { ...row, checkOut: null };
}
async function clickCheckOut(page) {
  await resetCheckout();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  for (let i = 0; i < 8; i++) {
    await page
      .evaluate(() =>
        document
          .querySelector('flt-semantics-placeholder')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      )
      .catch(() => {});
    await page.waitForTimeout(400);
  }
  await page.mouse.click(660, 216);
  await page.waitForTimeout(900);
  await page.mouse.click(610, 690).catch(() => {});
  await page.waitForTimeout(500);
}
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const path = '/tenant/attendance';
const loadingSetup = async (c) => {
  await c.route('**/api/v1/attendance/check-out', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-cancel-loading',
  loadingSetup,
  async (page) => {
    await clickCheckOut(page);
    await page.waitForTimeout(300);
  },
);
check(
  result,
  'tenant-attendance-cancel-loading-visible',
  !shots.lightText.includes('server is temporarily unavailable') && shots.light > 10000,
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/attendance/check-out', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced check-out failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-cancel-error',
  errorSetup,
  async (page) => {
    await clickCheckOut(page);
    await page.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-attendance-cancel-error-visible',
  /temporarily unavailable|forced check-out failure|500|unable|internet/i.test(shots.lightText),
  shots.lightText.slice(0, 2000),
);
const partialSetup = async (c) => {
  let wrote = false;
  await c.route('**/api/v1/attendance/check-out', (r) => {
    wrote = true;
    return r.continue();
  });
  await c.route('**/api/v1/attendance/my*', (r) =>
    wrote
      ? r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: { message: 'forced checkout reload failure' },
          }),
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-cancel-partial',
  partialSetup,
  async (page) => {
    await clickCheckOut(page);
    await page.waitForTimeout(4300);
  },
);
check(
  result,
  'tenant-attendance-cancel-partial-truth',
  /temporarily unavailable|forced checkout reload failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No attendance records'),
  shots.lightText.slice(0, 2200),
);
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-cancel-success',
  undefined,
  async (page) => {
    await clickCheckOut(page);
    await page.waitForTimeout(5200);
  },
);
const finalRow = await todayRecord();
check(
  result,
  'tenant-attendance-cancel-success-truth',
  !!finalRow?.checkOut &&
    shots.lightText.includes('Checked out') &&
    shots.darkText.includes('Checked out'),
  JSON.stringify({ checkout: finalRow?.checkOut, text: shots.lightText.slice(0, 1600) }),
);
await finishPortal(browser, result, 'portalTenantAttendanceCancelEdgeWalk');
