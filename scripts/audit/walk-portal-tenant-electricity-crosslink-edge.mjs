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
const controlShots = await captureBothModes(
  browser,
  state,
  '/tenant/electricity',
  'portal-tenant-electricity-controls-success',
);
check(
  result,
  'tenant-electricity-mutation-controls-absent',
  controlShots.lightText.includes('View monthly invoices') &&
    !/create reading|edit reading|cancel reading|delete|archive|void/i.test(controlShots.lightText),
  controlShots.lightText.slice(0, 1800),
);
const shots = await captureBothModes(
  browser,
  state,
  '/tenant/electricity',
  'portal-tenant-electricity-crosslink-success',
  undefined,
  async (p) => {
    await p.mouse.click(450, 514);
    await p.waitForTimeout(2400);
  },
);
check(
  result,
  'tenant-electricity-invoice-crosslink-success',
  shots.lightText.includes('Invoices') &&
    shots.lightText.includes('INV-202612-006') &&
    shots.darkText.includes('INV-202612-006'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantElectricityCrosslinkEdgeWalk');
