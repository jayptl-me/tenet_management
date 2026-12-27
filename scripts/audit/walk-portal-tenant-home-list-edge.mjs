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
const path = '/tenant';
const emptySetup = async (c) => {
  await c.route('**/api/v1/invoices/my', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    }),
  );
  await c.route('**/api/v1/complaints/my', (r) =>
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
  'portal-tenant-home-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-home-empty-visible',
  shots.lightText.includes('No invoices yet') &&
    shots.lightText.includes('No complaints') &&
    shots.darkText.includes('No invoices yet'),
  shots.lightText.slice(0, 1200),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/invoices/my', async (r) => {
    await new Promise((x) => setTimeout(x, 10000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-home-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-home-loading-visible',
  !shots.lightText.includes('No invoices yet') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1200),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/invoices/my', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced tenant home failure' } }),
    }),
  );
};
shots = await captureBothModes(browser, state, path, 'portal-tenant-home-list-error', errorSetup);
check(
  result,
  'tenant-home-error-visible',
  /forced tenant home failure|500|something went wrong|unavailable|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No invoices yet'),
  shots.lightText.slice(0, 1500),
);
const partialSetup = async (c) => {
  await c.route('**/api/v1/tenants/me/dues', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced dues failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-home-list-partial',
  partialSetup,
);
check(
  result,
  'tenant-home-partial-visible',
  /forced dues failure|500|temporarily unavailable|unable/i.test(shots.lightText) &&
    shots.lightText.includes('Recent invoices'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantHomeListEdgeWalk');
