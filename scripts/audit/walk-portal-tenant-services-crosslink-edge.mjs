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
async function clickReport(page) {
  const rect = await page.locator('flt-semantics').evaluateAll((nodes) => {
    const n = nodes.find((x) => (x.textContent || '').trim() === 'Report issue');
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  if (!rect) throw new Error('Report issue control not found');
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.waitForTimeout(2400);
}
const setup = async (c) => {
  await c.route(/\/api\/v1\/services\/floor\/[^/]+\/with-complaints/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          services: [
            {
              _id: 'svc-edge',
              serviceType: 'wifi',
              status: 'degraded',
              note: 'Signal drops near the stairwell.',
              openComplaintCount: 1,
              lastUpdatedAt: '2026-12-02T10:00:00.000Z',
            },
          ],
        },
      }),
    }),
  );
};
const controlShots = await captureBothModes(
  browser,
  state,
  '/tenant/services',
  'portal-tenant-services-controls-success',
  setup,
);
check(
  result,
  'tenant-services-mutation-controls-absent',
  controlShots.lightText.includes('Report issue') &&
    !/create service|edit service|cancel service|delete|archive|void/i.test(controlShots.lightText),
  controlShots.lightText.slice(0, 1800),
);
const shots = await captureBothModes(
  browser,
  state,
  '/tenant/services',
  'portal-tenant-services-crosslink-success',
  setup,
  clickReport,
);
check(
  result,
  'tenant-services-crosslink-success-visible',
  shots.lightText.includes('Raise an Issue') &&
    shots.lightText.includes('Wi-Fi') &&
    shots.darkText.includes('Raise an Issue'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantServicesCrosslinkEdgeWalk');
