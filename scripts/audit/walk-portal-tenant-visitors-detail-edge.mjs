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
const id = '6b0f17196451557b52b3e4c5';
const missing = '6b0f00000000000000000982';
const path = `/visitor/status?id=${id}`;
const emptySetup = async (c) => {
  await c.route(`**/api/v1/visitors/${missing}`, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: {} }),
    }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  `/visitor/status?id=${missing}`,
  'portal-tenant-visitors-detail-empty',
  emptySetup,
);
check(
  result,
  'tenant-visitor-detail-empty-visible',
  shots.lightText.includes('Visitor not found') && shots.darkText.includes('Visitor not found'),
  shots.lightText.slice(0, 1400),
);
const loadingSetup = async (c) => {
  await c.route(`**/api/v1/visitors/${id}`, async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-detail-loading',
  loadingSetup,
);
check(
  result,
  'tenant-visitor-detail-loading-visible',
  !shots.lightText.includes('Visitor not found') &&
    !shots.lightText.includes('Tenant Visitor') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1400),
);
const errorSetup = async (c) => {
  await c.route(`**/api/v1/visitors/${id}`, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced visitor detail failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-detail-error',
  errorSetup,
);
check(
  result,
  'tenant-visitor-detail-error-visible',
  /temporarily unavailable|forced visitor detail failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('Visitor not found'),
  shots.lightText.slice(0, 1600),
);
await finishPortal(browser, result, 'portalTenantVisitorsDetailEdgeWalk');
