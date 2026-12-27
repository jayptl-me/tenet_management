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
const path = '/tenant/invoices';
const emptySetup = async (c) => {
  await c.route('**/api/v1/invoices/my', (r) =>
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
  'portal-tenant-invoices-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-invoices-empty-visible',
  shots.lightText.includes('No invoices found') && shots.darkText.includes('No invoices found'),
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
  'portal-tenant-invoices-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-invoices-loading-visible',
  !shots.lightText.includes('No invoices found') &&
    !shots.lightText.includes('INV-') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1200),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/invoices/my', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced tenant invoices failure' },
      }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-invoices-list-error',
  errorSetup,
);
check(
  result,
  'tenant-invoices-error-visible',
  /temporarily unavailable|forced tenant invoices failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No invoices found'),
  shots.lightText.slice(0, 1400),
);
await finishPortal(browser, result, 'portalTenantInvoicesListEdgeWalk');
