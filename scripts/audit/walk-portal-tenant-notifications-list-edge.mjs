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
async function setup(c, status, body) {
  await c.route('**/api/v1/notifications*', (r) =>
    r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }),
  );
}
const emptySetup = async (c) => setup(c, 200, { success: true, data: [] });
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/notifications',
  'portal-tenant-notifications-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-notifications-empty-visible',
  shots.lightText.includes('No notifications') && shots.darkText.includes('No notifications'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/notifications*', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/notifications',
  'portal-tenant-notifications-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-notifications-loading-visible',
  !shots.lightText.includes('No notifications') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) =>
  setup(c, 500, { success: false, error: { message: 'forced notifications failure' } });
shots = await captureBothModes(
  browser,
  state,
  '/tenant/notifications',
  'portal-tenant-notifications-list-error',
  errorSetup,
);
check(
  result,
  'tenant-notifications-error-visible',
  /temporarily unavailable|forced notifications failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No notifications'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantNotificationsListEdgeWalk');
