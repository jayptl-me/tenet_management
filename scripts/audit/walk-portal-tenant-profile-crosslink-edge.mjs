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
async function clickLabel(page, label) {
  const r = await page.locator('flt-semantics').evaluateAll((nodes, wanted) => {
    const matches = nodes.filter(
      (x) =>
        (x.getAttribute('aria-label') || '').trim() === wanted ||
        (x.textContent || '').trim() === wanted,
    );
    matches.sort((a, b) => {
      const ar = a.getBoundingClientRect(),
        br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    const n = matches[0];
    if (!n) return null;
    const q = n.getBoundingClientRect();
    return { x: q.x, y: q.y, width: q.width, height: q.height };
  }, label);
  if (!r) throw new Error(label + ' not found');
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForTimeout(1800);
}
async function openRoom(page) {
  await page.mouse.move(450, 800);
  await page.mouse.wheel(0, 420);
  await page.waitForTimeout(700);
  await clickLabel(page, 'View Room & Roommates Hub');
}
const shots = await captureBothModes(
  browser,
  state,
  '/tenant/profile',
  'portal-tenant-profile-crosslink-success',
  undefined,
  openRoom,
);
check(
  result,
  'tenant-profile-room-crosslink-success-visible',
  shots.lightText.includes('ROOM R01') &&
    shots.lightText.includes('ROOMMATES DIRECTORY') &&
    shots.darkText.includes('ROOM R01'),
  shots.lightText.slice(0, 1800),
);
check(
  result,
  'tenant-profile-mutation-controls-boundary',
  !/delete profile|archive profile|create profile|cancel profile/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantProfileCrosslinkEdgeWalk');
