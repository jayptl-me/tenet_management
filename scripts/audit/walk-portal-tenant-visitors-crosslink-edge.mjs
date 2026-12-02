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
const list = '/tenant/visitors';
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
  list,
  'portal-tenant-visitors-crosslink-empty',
  emptySetup,
  async (page) => {
    await page.mouse.click(490, 302);
    await page.waitForTimeout(2200);
  },
);
check(
  result,
  'tenant-visitor-empty-register-crosslink',
  shots.lightText.includes('Register visitor') && !shots.lightText.includes('My visitors'),
  shots.lightText.slice(0, 1600),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/visitors\/[0-9a-f]{24}$/, async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  list,
  'portal-tenant-visitors-crosslink-loading',
  loadingSetup,
  async (page) => {
    await page.mouse.click(500, 140);
    await page.waitForTimeout(1600);
  },
);
check(
  result,
  'tenant-visitor-detail-crosslink-loading',
  !shots.lightText.includes('Cancel Edge Visitor') &&
    !shots.lightText.includes('server is temporarily unavailable'),
  shots.lightText.slice(0, 1600),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/visitors\/[0-9a-f]{24}$/, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced visitor crosslink failure' },
      }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  list,
  'portal-tenant-visitors-crosslink-error',
  errorSetup,
  async (page) => {
    await page.mouse.click(500, 140);
    await page.waitForTimeout(2600);
  },
);
check(
  result,
  'tenant-visitor-detail-crosslink-error',
  /temporarily unavailable|forced visitor crosslink failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
shots = await captureBothModes(
  browser,
  state,
  list,
  'portal-tenant-visitors-crosslink-success',
  null,
  async (page) => {
    await page.mouse.click(500, 140);
    await page.waitForTimeout(3600);
  },
);
check(
  result,
  'tenant-visitor-detail-crosslink-success',
  shots.lightText.includes('DIGITAL VISITOR PASS') &&
    shots.lightText.includes('Cancel Edge Visitor'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantVisitorsCrosslinkEdgeWalk');
