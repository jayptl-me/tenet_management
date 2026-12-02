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
  await c.route('**/api/v1/notices*', (r) =>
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
  '/tenant/notices',
  'portal-tenant-notices-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-notices-empty-visible',
  shots.lightText.includes('No notices') && shots.darkText.includes('No notices'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/notices*', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/notices',
  'portal-tenant-notices-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-notices-loading-visible',
  !shots.lightText.includes('No notices') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/notices*', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced notices failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/notices',
  'portal-tenant-notices-list-error',
  errorSetup,
);
check(
  result,
  'tenant-notices-error-visible',
  /temporarily unavailable|forced notices failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No notices'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantNoticesListEdgeWalk');
