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
  await c.route(/\/api\/v1\/menus/, (r) =>
    r.request().url().includes('/today')
      ? r.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: { message: 'not found' } }),
        })
      : r.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: [] }),
        }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-meals-empty-visible',
  shots.lightText.includes('No menu published for today') &&
    shots.darkText.includes('No menu published for today'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/menus/, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-meals-loading-visible',
  !shots.lightText.includes('No menu published for today') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/menus/, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced meals failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-list-error',
  errorSetup,
);
check(
  result,
  'tenant-meals-error-visible',
  /temporarily unavailable|forced meals failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No menu published for today'),
  shots.lightText.slice(0, 1800),
);

const partialSetup = async (c) => {
  await c.route(/\/api\/v1\/menus/, (r) =>
    r.request().url().includes('/today')
      ? r.continue()
      : r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: { message: 'forced weekly menu failure' },
          }),
        }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-list-partial',
  partialSetup,
);
check(
  result,
  'tenant-meals-partial-visible',
  shots.lightText.includes('Poha with peanuts') &&
    /temporarily unavailable|forced weekly menu failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 2000),
);

await finishPortal(browser, result, 'portalTenantMealsListEdgeWalk');
