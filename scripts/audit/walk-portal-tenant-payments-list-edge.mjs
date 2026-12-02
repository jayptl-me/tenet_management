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
const path = '/tenant/payments';
const ok = (d) => JSON.stringify({ success: true, data: d });
const emptySetup = async (c) => {
  await c.route('**/api/v1/payments/my', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: ok([]) }),
  );
  await c.route('**/api/v1/invoices/my', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: ok([]) }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-payments-empty-visible',
  shots.lightText.includes('No payments yet') && shots.darkText.includes('No payments yet'),
  shots.lightText.slice(0, 1400),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/payments/my', async (r) => {
    await new Promise((x) => setTimeout(x, 10000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-payments-loading-visible',
  !shots.lightText.includes('No payments yet') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1400),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/payments/my', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced tenant payments failure' },
      }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-list-error',
  errorSetup,
);
check(
  result,
  'tenant-payments-error-visible',
  /temporarily unavailable|forced tenant payments failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No payments yet'),
  shots.lightText.slice(0, 1600),
);
await finishPortal(browser, result, 'portalTenantPaymentsListEdgeWalk');
