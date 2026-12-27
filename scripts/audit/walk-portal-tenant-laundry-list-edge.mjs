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
const emptySetup = async (c) => {
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, (r) =>
    r.request().method() === 'GET' ? json(r, 200, { success: true, data: [] }) : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/laundry',
  'portal-tenant-laundry-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-laundry-empty-visible',
  shots.lightText.includes('No laundry slots') && shots.darkText.includes('No laundry slots'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/laundry',
  'portal-tenant-laundry-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-laundry-loading-visible',
  !shots.lightText.includes('No laundry slots') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced laundry failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/laundry',
  'portal-tenant-laundry-list-error',
  errorSetup,
);
check(
  result,
  'tenant-laundry-error-visible',
  /temporarily unavailable|forced laundry failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No laundry slots'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantLaundryListEdgeWalk');
