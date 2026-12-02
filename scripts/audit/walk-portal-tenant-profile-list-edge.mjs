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
const profileRoute = /\/api\/v1\/tenants\/[^/]+$/;
const emptySetup = async (c) => {
  await c.route(profileRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 404, { success: false, error: { message: 'not found' } })
      : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-profile-empty-visible',
  shots.lightText.includes('No profile details available') &&
    shots.darkText.includes('No profile details available'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route(profileRoute, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-profile-loading-visible',
  !shots.lightText.includes('No profile details available') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(profileRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced profile failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-list-error',
  errorSetup,
);
check(
  result,
  'tenant-profile-error-visible',
  /temporarily unavailable|forced profile failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No profile details available'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantProfileListEdgeWalk');
