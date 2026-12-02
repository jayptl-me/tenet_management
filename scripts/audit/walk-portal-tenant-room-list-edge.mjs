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
  await c.route(/\/api\/v1\/tenants\/[^/]+$/, (r) =>
    r.request().method() === 'GET'
      ? json(r, 200, { success: true, data: { _id: 'tenant-no-room', bedId: 'A' } })
      : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-room-empty-visible',
  shots.lightText.includes('No room assigned yet') &&
    shots.darkText.includes('No room assigned yet'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/rooms\/[^/]+$/, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-room-loading-visible',
  !shots.lightText.includes('No room assigned yet') &&
    !shots.lightText.includes('Room details not found') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/rooms\/[^/]+$/, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced room failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-list-error',
  errorSetup,
);
check(
  result,
  'tenant-room-error-visible',
  /temporarily unavailable|forced room failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('Room details not found or not assigned yet') &&
    !shots.lightText.includes('No room assigned yet'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantRoomListEdgeWalk');
