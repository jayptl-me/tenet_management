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
const path = '/tenant/attendance';
const emptySetup = async (c) => {
  await c.route('**/api/v1/attendance/my*', (r) =>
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
  'portal-tenant-attendance-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-attendance-empty-visible',
  shots.lightText.includes('No attendance records') &&
    shots.darkText.includes('No attendance records'),
  shots.lightText.slice(0, 1500),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/attendance/my*', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-attendance-loading-visible',
  !shots.lightText.includes('No attendance records') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1500),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/attendance/my*', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced attendance failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-list-error',
  errorSetup,
);
check(
  result,
  'tenant-attendance-error-visible',
  /temporarily unavailable|forced attendance failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No attendance records'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantAttendanceListEdgeWalk');
