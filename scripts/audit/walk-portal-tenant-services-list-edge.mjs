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
const routeServices = async (c, handler) => {
  await c.route(/\/api\/v1\/services\/floor\/[^/]+\/with-complaints/, handler);
};
const emptySetup = async (c) =>
  routeServices(c, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { services: [] } }),
    }),
  );
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/services',
  'portal-tenant-services-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-services-empty-visible',
  shots.lightText.includes('No service statuses recorded for your floor.') &&
    shots.darkText.includes('No service statuses recorded for your floor.'),
  shots.lightText.slice(0, 1600),
);
const loadingSetup = async (c) =>
  routeServices(c, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
shots = await captureBothModes(
  browser,
  state,
  '/tenant/services',
  'portal-tenant-services-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-services-loading-visible',
  !shots.lightText.includes('No service statuses recorded') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1600),
);
const errorSetup = async (c) =>
  routeServices(c, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced services failure' } }),
    }),
  );
shots = await captureBothModes(
  browser,
  state,
  '/tenant/services',
  'portal-tenant-services-list-error',
  errorSetup,
);
check(
  result,
  'tenant-services-error-visible',
  /temporarily unavailable|forced services failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No service statuses recorded'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantServicesListEdgeWalk');
