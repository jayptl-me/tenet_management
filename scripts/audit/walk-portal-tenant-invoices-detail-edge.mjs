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
const id = '6b0eef436451557b52b3e369';
const missing = '6b0f00000000000000000981';
const path = `/tenant/invoices/${id}`;
const emptySetup = async (c) => {
  await c.route(`**/api/v1/invoices/${missing}`, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: null }),
    }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  `/tenant/invoices/${missing}`,
  'portal-tenant-invoices-detail-empty',
  emptySetup,
);
check(
  result,
  'tenant-invoice-detail-empty-visible',
  shots.lightText.includes('Invoice not found') && shots.darkText.includes('Invoice not found'),
  shots.lightText.slice(0, 1200),
);
const loadingSetup = async (c) => {
  await c.route(`**/api/v1/invoices/${id}`, async (r) => {
    await new Promise((x) => setTimeout(x, 10000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-invoices-detail-loading',
  loadingSetup,
);
check(
  result,
  'tenant-invoice-detail-loading-visible',
  !shots.lightText.includes('Invoice not found') &&
    !shots.lightText.includes('INV-202612-006') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1200),
);
const errorSetup = async (c) => {
  await c.route(`**/api/v1/invoices/${id}`, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced invoice detail failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-invoices-detail-error',
  errorSetup,
);
check(
  result,
  'tenant-invoice-detail-error-visible',
  /temporarily unavailable|forced invoice detail failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('Invoice not found'),
  shots.lightText.slice(0, 1400),
);
let partialReads = 0;
const partialSetup = async (c) => {
  await c.route('**/api/v1/electricity/my**', (r) => {
    partialReads++;
    return r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced electricity partial failure' },
      }),
    });
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-invoices-detail-partial',
  partialSetup,
);
check(
  result,
  'tenant-invoice-detail-partial-visible',
  partialReads > 0 &&
    shots.light > 10000 &&
    shots.dark > 10000 &&
    shots.lightText.includes('Billed Resident'),
  `partialReads=${partialReads} text=${shots.lightText.slice(0, 500)}`,
);
await finishPortal(browser, result, 'portalTenantInvoicesDetailEdgeWalk');
