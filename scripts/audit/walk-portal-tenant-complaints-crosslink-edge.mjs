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
const id = '6b0f14676451557b52b3e4a7';
let shots = await captureBothModes(
  browser,
  state,
  `/tenant/complaints/${id}`,
  'portal-tenant-complaints-controls-success',
);
check(
  result,
  'tenant-complaints-destructive-controls-absent',
  shots.lightText.includes('Add photo') &&
    !/delete complaint|cancel complaint|remove complaint|archive complaint/i.test(
      shots.lightText,
    ) &&
    shots.darkText.includes('Add photo'),
  shots.lightText.slice(0, 1800),
);
shots = await captureBothModes(
  browser,
  state,
  '/tenant/complaints',
  'portal-tenant-complaints-crosslink-success',
  undefined,
  async (p) => {
    await p.mouse.click(450, 340);
    await p.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-complaints-crosslink-success-visible',
  shots.lightText.includes('WiFi keeps disconnecting') &&
    shots.lightText.includes('Add photo') &&
    shots.darkText.includes('WiFi keeps disconnecting'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantComplaintsCrosslinkEdgeWalk');
