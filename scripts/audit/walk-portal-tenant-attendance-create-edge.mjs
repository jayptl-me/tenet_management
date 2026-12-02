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
const listEmpty = async (c) => {
  await c.route('**/api/v1/attendance/my*', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    }),
  );
};
async function clickCheckIn(page) {
  await page.mouse.click(240, 216);
  await page.waitForTimeout(1200);
  await page.mouse.click(610, 690).catch(() => {});
  await page.waitForTimeout(700);
}
const loadingSetup = async (c) => {
  await listEmpty(c);
  await c.route('**/api/v1/attendance/check-in', async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-create-loading',
  loadingSetup,
  async (page) => {
    await clickCheckIn(page);
    await page.waitForTimeout(300);
  },
);
check(
  result,
  'tenant-attendance-create-loading-visible',
  !shots.lightText.includes('server is temporarily unavailable') && shots.light > 10000,
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await listEmpty(c);
  await c.route('**/api/v1/attendance/check-in', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced check-in failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-create-error',
  errorSetup,
  async (page) => {
    await clickCheckIn(page);
    await page.waitForTimeout(2200);
  },
);
check(
  result,
  'tenant-attendance-create-error-visible',
  /temporarily unavailable|forced check-in failure|500|unable|internet/i.test(shots.lightText),
  shots.lightText.slice(0, 2000),
);
const partialSetup = async (c) => {
  let wrote = false;
  await c.route('**/api/v1/attendance/check-in', (r) => {
    wrote = true;
    return r.continue();
  });
  await c.route('**/api/v1/attendance/my*', (r) => {
    if (wrote)
      return r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced attendance reload failure' },
        }),
      });
    return r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    });
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-attendance-create-partial',
  partialSetup,
  async (page) => {
    await clickCheckIn(page);
    await page.waitForTimeout(5000);
  },
);
check(
  result,
  'tenant-attendance-create-partial-truth',
  /temporarily unavailable|forced attendance reload failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No attendance records'),
  shots.lightText.slice(0, 2200),
);
await finishPortal(browser, result, 'portalTenantAttendanceCreateEdgeWalk');
