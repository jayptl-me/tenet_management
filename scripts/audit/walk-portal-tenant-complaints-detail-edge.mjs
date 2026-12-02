#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  finishPortal,
} from './portal-edge-lib.mjs';
const id = '6b0f149d6451557b52b3e4ad';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const path = `/tenant/complaints/${id}`;
const emptySetup = async (c) => {
  await c.route(`**/api/v1/complaints/${id}*`, (r) =>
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
  path,
  'portal-tenant-complaints-detail-empty',
  emptySetup,
);
check(
  result,
  'tenant-complaints-detail-empty-visible',
  shots.lightText.includes('Complaint not found') && shots.darkText.includes('Complaint not found'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route(`**/api/v1/complaints/${id}*`, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-detail-loading',
  loadingSetup,
);
check(
  result,
  'tenant-complaints-detail-loading-visible',
  !shots.lightText.includes('Complaint not found') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route(`**/api/v1/complaints/${id}*`, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced complaint detail failure' },
      }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-detail-error',
  errorSetup,
);
check(
  result,
  'tenant-complaints-detail-error-visible',
  /temporarily unavailable|forced complaint detail failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('Complaint not found'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantComplaintsDetailEdgeWalk');
