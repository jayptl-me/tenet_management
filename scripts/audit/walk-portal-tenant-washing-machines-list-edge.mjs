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
function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}
const emptySetup = async (c) => {
  await c.route(/\/api\/v1\/washing-machines(?:\?|$)/, (r) =>
    r.request().method() === 'GET' ? json(r, 200, { success: true, data: [] }) : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/washing-machines',
  'portal-tenant-washing-machines-list-empty',
  emptySetup,
);
check(
  result,
  'tenant-washing-machines-empty-visible',
  shots.lightText.includes('No washing machines on your floor') &&
    shots.darkText.includes('No washing machines on your floor'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route(/\/api\/v1\/washing-machines(?:\?|$)/, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/washing-machines',
  'portal-tenant-washing-machines-list-loading',
  loadingSetup,
);
check(
  result,
  'tenant-washing-machines-loading-visible',
  !shots.lightText.includes('No washing machines on your floor') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(/\/api\/v1\/washing-machines(?:\?|$)/, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced washing machine failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/washing-machines',
  'portal-tenant-washing-machines-list-error',
  errorSetup,
);
check(
  result,
  'tenant-washing-machines-error-visible',
  /temporarily unavailable|forced washing machine failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No washing machines on your floor'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantWashingMachinesListEdgeWalk');
