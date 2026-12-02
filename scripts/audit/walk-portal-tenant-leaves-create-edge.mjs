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
async function cancelPendingLeaves() {
  const lr = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  });
  const token = (await lr.json()).data.accessToken;
  const r = await fetch(`${API}/leaves/my`, { headers: { authorization: `Bearer ${token}` } });
  const b = await r.json();
  for (const x of b.data || [])
    if (x.status === 'pending')
      await fetch(`${API}/leaves/${x._id}/cancel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: '{}',
      });
}
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const path = '/tenant/leaves';
async function openSheet(page) {
  await page.mouse.click(855, 856);
  await page.waitForTimeout(900);
}
async function submit(page) {
  await page.mouse.click(450, 860);
  await page.waitForTimeout(500);
}
async function fillAndSubmit(page) {
  await page.mouse.click(450, 780);
  await page.keyboard.type('audit edge leave', { delay: 7 });
  await submit(page);
}
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-create-empty',
  null,
  async (page) => {
    await openSheet(page);
    await submit(page);
  },
);
check(
  result,
  'tenant-leave-create-empty-validation',
  shots.lightText.includes('Reason required'),
  shots.lightText.slice(0, 1600),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/leaves', async (r) => {
    if (r.request().method() === 'POST') {
      await new Promise((x) => setTimeout(x, 12000));
      await r.abort();
    } else await r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-create-loading',
  loadingSetup,
  async (page) => {
    await openSheet(page);
    await fillAndSubmit(page);
    await page.waitForTimeout(300);
  },
);
check(
  result,
  'tenant-leave-create-loading-visible',
  shots.lightText.includes('Submitting') &&
    !shots.lightText.includes('server is temporarily unavailable'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/leaves', (r) => {
    if (r.request().method() === 'POST')
      return r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced leave create failure' } }),
      });
    return r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-create-error',
  errorSetup,
  async (page) => {
    await openSheet(page);
    await fillAndSubmit(page);
    await page.waitForTimeout(1600);
  },
);
check(
  result,
  'tenant-leave-create-error-visible',
  /temporarily unavailable|forced leave create failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
const partialSetup = async (c) => {
  let created = false;
  await c.route(/\/api\/v1\/leaves(?:\/my)?$/, (r) => {
    if (r.request().method() === 'POST') {
      created = true;
      return r.continue();
    }
    if (created && r.request().method() === 'GET')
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
  'portal-tenant-leaves-create-partial',
  partialSetup,
  async (page) => {
    await cancelPendingLeaves();
    await openSheet(page);
    await fillAndSubmit(page);
    await page.waitForTimeout(2600);
  },
);
check(
  result,
  'tenant-leave-create-partial-truth',
  /temporarily unavailable|forced leave reload failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No leave applications'),
  shots.lightText.slice(0, 2000),
);
await finishPortal(browser, result, 'portalTenantLeavesCreateEdgeWalk');
