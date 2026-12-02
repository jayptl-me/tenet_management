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
    const matches = nodes.filter(
      (x) =>
        (x.getAttribute('aria-label') || '').trim() === wanted ||
        (x.textContent || '').trim() === wanted,
    );
    matches.sort((a, b) => {
      const ar = a.getBoundingClientRect(),
        br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    const n = matches[0];
    if (!n) return null;
    const q = n.getBoundingClientRect();
    return { x: q.x, y: q.y, width: q.width, height: q.height };
  }, label);
  if (!r) throw new Error(label + ' not found');
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForTimeout(1400);
}
async function submit(page) {
  await clickLabel(page, 'Book laundry');
}
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, async (r) => {
    if (r.request().method() === 'POST') {
      await new Promise((x) => setTimeout(x, 30000));
      await r.abort();
    } else await r.continue();
  });
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/laundry',
  'portal-tenant-laundry-create-loading',
  loadingSetup,
  submit,
);
check(
  result,
  'tenant-laundry-create-loading-visible',
  shots.lightText.includes('Booking...') && shots.darkText.includes('Booking...'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, (r) =>
    r.request().method() === 'POST'
      ? json(r, 500, { success: false, error: { message: 'forced laundry booking failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/laundry',
  'portal-tenant-laundry-create-error',
  errorSetup,
  submit,
);
check(
  result,
  'tenant-laundry-create-error-visible',
  /temporarily unavailable|forced laundry booking failure|500/i.test(shots.lightText) &&
    /temporarily unavailable|forced laundry booking failure|500/i.test(shots.darkText),
  shots.lightText.slice(0, 1800),
);
const partialSetup = async (c) => {
  let posted = false;
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, async (r) => {
    if (r.request().method() === 'POST') {
      posted = true;
      return json(r, 201, { success: true, data: {} });
    }
    if (posted && r.request().method() === 'GET')
      return json(r, 500, { success: false, error: { message: 'forced laundry refresh failure' } });
    return r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/laundry',
  'portal-tenant-laundry-create-partial',
  partialSetup,
  submit,
);
check(
  result,
  'tenant-laundry-create-partial-visible',
  /temporarily unavailable|forced laundry refresh failure|500/i.test(shots.lightText) &&
    !shots.lightText.includes('No laundry slots'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantLaundryCreateEdgeWalk');
