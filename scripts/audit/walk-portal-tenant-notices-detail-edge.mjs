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
async function clickFirst(page) {
  await page.mouse.click(450, 100);
  await page.waitForTimeout(1300);
}
const emptySetup = async (c) => {
  await c.route('**/api/v1/notices*', (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: [{ _id: 'notice-edge-empty', title: 'Incomplete notice', pinned: false }],
      }),
    }),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/notices',
  'portal-tenant-notices-detail-empty',
  emptySetup,
  clickFirst,
);
check(
  result,
  'tenant-notices-detail-empty-visible',
  shots.lightText.includes('No content provided') && shots.darkText.includes('No content provided'),
  shots.lightText.slice(0, 1600),
);
shots = await captureBothModes(
  browser,
  state,
  '/tenant/notices',
  'portal-tenant-notices-crosslink-success',
  undefined,
  clickFirst,
);
check(
  result,
  'tenant-notices-crosslink-success-visible',
  shots.lightText.includes('Posted:') &&
    shots.lightText.includes('Copy') &&
    shots.lightText.includes('Close') &&
    shots.darkText.includes('Copy'),
  shots.lightText.slice(0, 1800),
);
check(
  result,
  'tenant-notices-mutation-controls-absent',
  !/create notice|edit notice|cancel notice|delete|archive|void/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantNoticesDetailEdgeWalk');
