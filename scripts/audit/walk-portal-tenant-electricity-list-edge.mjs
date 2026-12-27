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
const emptySetup = async (c) => {
  await c.route('**/api/v1/electricity/my*', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { roomNumber: 'R01', readings: [] } }),
    }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/electricity',
  'portal-tenant-electricity-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-electricity-empty-visible',
  shots.lightText.includes('No electricity readings found') &&
    shots.darkText.includes('No electricity readings found'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/electricity/my*', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/electricity',
  'portal-tenant-electricity-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-electricity-loading-visible',
  !shots.lightText.includes('No electricity readings found') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/electricity/my*', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced electricity failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/electricity',
  'portal-tenant-electricity-list-error',
  errorSetup,
);
check(
  result,
  'tenant-electricity-error-visible',
  /temporarily unavailable|forced electricity failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No electricity readings found'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantElectricityListEdgeWalk');
