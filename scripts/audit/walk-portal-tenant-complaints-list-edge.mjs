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
const path = '/tenant/complaints';
const emptySetup = async (c) => {
  await c.route('**/api/v1/complaints/my*', (r) =>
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
  'portal-tenant-complaints-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-complaints-empty-visible',
  shots.lightText.includes('No complaints filed yet') &&
    shots.darkText.includes('No complaints filed yet'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/complaints/my*', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-complaints-loading-visible',
  !shots.lightText.includes('No complaints filed yet') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/complaints/my*', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced complaints failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-list-error',
  errorSetup,
);
check(
  result,
  'tenant-complaints-error-visible',
  /temporarily unavailable|forced complaints failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No complaints filed yet'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantComplaintsListEdgeWalk');
