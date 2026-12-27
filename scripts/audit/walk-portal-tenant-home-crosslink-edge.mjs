#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  openPortal,
  finishPortal,
} from './portal-edge-lib.mjs';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const path = '/tenant';
await captureBothModes(browser, state, path, 'portal-tenant-home-crosslink-success');
const links = [
  ['Invoices', '/tenant/invoices'],
  ['Pay / UTR', '/tenant/payments'],
  ['Visitors', '/tenant/visitors'],
  ['Complaints', '/tenant/complaints'],
  ['Services', '/tenant/services'],
  ['Electricity', '/tenant/electricity'],
  ['Attendance', '/tenant/attendance'],
  ['Meals', '/tenant/meals'],
  ['Notices', '/tenant/notices'],
  ['Laundry', '/tenant/laundry'],
];
for (const [label, target] of links) {
  const { context, page } = await openPortal(browser, state, 'light', path);
  await page.locator(`flt-semantics [aria-label="${label}"]`).first().click({ force: true });
  await page.waitForTimeout(1800);
  check(result, `tenant-home-crosslink-${label}`, page.url().includes(`#${target}`), page.url());
  await context.close();
}
await finishPortal(browser, result, 'portalTenantHomeCrosslinkEdgeWalk');
