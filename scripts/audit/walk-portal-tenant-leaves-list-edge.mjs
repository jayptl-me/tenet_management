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
const path = '/tenant/leaves';
const emptySetup = async (c) => {
  await c.route('**/api/v1/leaves/my', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-leaves-empty-visible',
  shots.lightText.includes('No leave applications') &&
    shots.darkText.includes('No leave applications'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/leaves/my', async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-leaves-loading-visible',
  !shots.lightText.includes('No leave applications') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/leaves/my', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced leaves failure' } }),
    }),
  );
};
shots = await captureBothModes(browser, state, path, 'portal-tenant-leaves-list-error', errorSetup);
check(
  result,
  'tenant-leaves-error-visible',
  /temporarily unavailable|forced leaves failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No leave applications'),
  shots.lightText.slice(0, 1800),
);
const partialSetup = async (c) => {
  await c.route('**/api/v1/tenants/me/privacy', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced privacy failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-leaves-list-partial',
  partialSetup,
);
check(
  result,
  'tenant-leaves-partial-visible',
  shots.lightText.includes('Guardian privacy preference could not be loaded') &&
    shots.lightText.includes('Portal spine leave') &&
    !shots.lightText.includes('No leave applications'),
  shots.lightText.slice(0, 2000),
);
await finishPortal(browser, result, 'portalTenantLeavesListEdgeWalk');
