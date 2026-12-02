#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  finishPortal,
} from './portal-edge-lib.mjs';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
function json(route, status, body) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}
async function clickLabel(page, label) {
  const r = await page.locator('flt-semantics').evaluateAll((nodes, wanted) => {
    const matches = nodes.filter((x) => {
      const aria = (x.getAttribute('aria-label') || '').trim();
      const text = (x.textContent || '').trim();
      return aria === wanted || text === wanted;
    });
    matches.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    const n = matches[0];
    if (!n) return null;
    const q = n.getBoundingClientRect();
    return { x: q.x, y: q.y, width: q.width, height: q.height };
  }, label);
  if (!r) throw new Error(label + ' not found');
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForTimeout(900);
}
async function editPhone(page) {
  await clickLabel(page, 'Edit mobile number');
  await page.waitForTimeout(700);
  await page.mouse.click(450, 800);
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('9876501234', { delay: 20 });
  await clickLabel(page, 'Save number');
  await page.waitForTimeout(2300);
}
let profileBody = null;
const successSetup = async (c) => {
  await c.route(/\/api\/v1\/tenants\/me\/profile$/, async (r) => {
    if (r.request().method() !== 'PATCH') return r.continue();
    const copy = JSON.parse(JSON.stringify(profileBody));
    copy.data.user.phone = '+919876501234';
    copy.data.updatedAt = new Date().toISOString();
    await json(r, 200, copy);
  });
  await c.route(/\/api\/v1\/tenants\/[^/]+$/, async (r) => {
    const response = await r.fetch();
    const body = await response.json();
    profileBody = body;
    await r.fulfill({ response, body: JSON.stringify(body) });
  });
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-edit-success',
  successSetup,
  editPhone,
);
check(
  result,
  'tenant-profile-edit-success-visible',
  shots.lightText.includes('+91 98765 01234') ||
    shots.lightText.includes('Mobile number updated') ||
    shots.lightText.includes('9876501234'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/tenants\/me\/profile$/, (r) =>
    r.request().method() === 'PATCH'
      ? json(r, 500, { success: false, error: { message: 'forced profile update failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-edit-error',
  errorSetup,
  editPhone,
);
check(
  result,
  'tenant-profile-edit-error-visible',
  /server is temporarily unavailable|unable to update mobile number|forced profile update failure/i.test(
    shots.lightText,
  ),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/tenants\/me\/profile$/, async (r) => {
    if (r.request().method() !== 'PATCH') return r.continue();
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-edit-loading',
  loadingSetup,
  editPhone,
);
check(
  result,
  'tenant-profile-edit-loading-visible',
  shots.lightText.includes('Updating mobile number'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantProfileEditEdgeWalk');
