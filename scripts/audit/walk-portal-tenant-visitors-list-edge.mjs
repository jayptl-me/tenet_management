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
const path = '/tenant/visitors';
const emptySetup = async (c) => {
  await c.route('**/api/v1/visitors/my', (r) =>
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
  'portal-tenant-visitors-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-visitors-empty-visible',
  shots.lightText.includes('No visitors yet') && shots.darkText.includes('No visitors yet'),
  shots.lightText.slice(0, 1400),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/visitors/my', async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-visitors-loading-visible',
  !shots.lightText.includes('No visitors yet') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1400),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/visitors/my', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced tenant visitors failure' },
      }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-list-error',
  errorSetup,
);
check(
  result,
  'tenant-visitors-error-visible',
  /temporarily unavailable|forced tenant visitors failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No visitors yet'),
  shots.lightText.slice(0, 1600),
);
await finishPortal(browser, result, 'portalTenantVisitorsListEdgeWalk');
