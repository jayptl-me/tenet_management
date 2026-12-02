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
async function rectFor(page, label) {
  return page.locator('flt-semantics').evaluateAll((nodes, wanted) => {
    const n = nodes.find((x) => (x.textContent || '').trim() === wanted);
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, label);
}
async function clickLabel(page, label) {
  const r = await rectFor(page, label);
  if (!r) throw new Error(label + ' not found');
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForTimeout(1200);
}
async function openComplaint(page) {
  await page.mouse.move(450, 800);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(800);
  await clickLabel(page, 'Report Issue in Room');
  await clickLabel(page, 'Open Complaint Form');
  await page.waitForTimeout(1800);
}
const controlShots = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-controls-success',
);
check(
  result,
  'tenant-room-mutation-controls-absent',
  controlShots.lightText.includes('Report Issue') &&
    !/create room|edit room|cancel room|delete|archive|void/i.test(controlShots.lightText),
  controlShots.lightText.slice(0, 1800),
);
const shots = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-crosslink-success',
  undefined,
  openComplaint,
);
check(
  result,
  'tenant-room-crosslink-success-visible',
  shots.lightText.includes('Raise an Issue') &&
    shots.lightText.includes('Submit Complaint') &&
    shots.darkText.includes('Raise an Issue'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantRoomCrosslinkEdgeWalk');
