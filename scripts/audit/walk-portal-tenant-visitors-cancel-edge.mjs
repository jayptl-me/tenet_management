#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  finishPortal,
  PORTAL,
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
async function createVisitor(token) {
  const r = await fetch(`${API}/visitors`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      visitorName: 'Cancel Edge Visitor',
      visitorPhone: '+919876543210',
      purpose: 'cancel edge proof',
      expectedArrival: new Date(Date.now() + 7200000).toISOString(),
    }),
  });
  const b = await r.json();
  return b.data?._id;
}
async function openFreshPass(page, token) {
  const id = await createVisitor(token);
  await page.goto(`${PORTAL}/#/visitor/status?id=${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  return id;
}
async function clickCancel(page) {
  await page.mouse.move(500, 500);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(500);
  await page.mouse.click(550, 513);
}
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const token = await login();
const fixture = '6b0f17196451557b52b3e4c5';
let shots = await captureBothModes(
  browser,
  state,
  '/visitor/status?id=6b0f00000000000000000982',
  'portal-tenant-visitors-cancel-empty',
);
check(
  result,
  'tenant-visitor-cancel-empty-no-action',
  shots.lightText.includes('No Visitor found') && !shots.lightText.includes('Cancel pass'),
  shots.lightText.slice(0, 1400),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/visitors/*/cancel', async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  `/visitor/status?id=${fixture}`,
  'portal-tenant-visitors-cancel-loading',
  loadingSetup,
  async (page) => {
    await clickCancel(page);
    await page.waitForTimeout(400);
  },
);
check(
  result,
  'tenant-visitor-cancel-loading-visible',
  shots.lightText.includes('Cancelling') &&
    !shots.lightText.includes('server is temporarily unavailable'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/visitors/*/cancel', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced visitor cancel failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  `/visitor/status?id=${fixture}`,
  'portal-tenant-visitors-cancel-error',
  errorSetup,
  async (page) => {
    await clickCancel(page);
    await page.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-visitor-cancel-error-visible',
  /temporarily unavailable|forced visitor cancel failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
shots = await captureBothModes(
  browser,
  state,
  `/visitor/status?id=${fixture}`,
  'portal-tenant-visitors-cancel-success',
  null,
  async (page) => {
    await openFreshPass(page, token);
    await clickCancel(page);
    await page.waitForTimeout(2800);
  },
);
check(
  result,
  'tenant-visitor-cancel-success-visible',
  /cancelled/i.test(shots.lightText) && shots.lightText.includes('visitor pass is cancelled'),
  shots.lightText.slice(0, 2200),
);
const partialSetup = async (c) => {
  let cancelled = false;
  await c.route(/\/api\/v1\/visitors\/[0-9a-f]+(?:\/cancel)?$/, (r) => {
    const url = r.request().url();
    if (url.endsWith('/cancel')) {
      cancelled = true;
      return r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    }
    if (cancelled && r.request().method() === 'GET')
      return r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced visitor reload failure' },
        }),
      });
    return r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  `/visitor/status?id=${fixture}`,
  'portal-tenant-visitors-cancel-partial',
  partialSetup,
  async (page) => {
    await openFreshPass(page, token);
    await clickCancel(page);
    await page.waitForTimeout(2400);
  },
);
check(
  result,
  'tenant-visitor-cancel-partial-truth',
  /temporarily unavailable|forced visitor reload failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('DIGITAL VISITOR PASS'),
  shots.lightText.slice(0, 2200),
);
await finishPortal(browser, result, 'portalTenantVisitorsCancelEdgeWalk');
