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
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}
const visitorsRoute = /\/api\/v1\/visitors\/my(?:\?|$)/;
const emptySetup = async (c) => {
  await c.route(visitorsRoute, (r) =>
    r.request().method() === 'GET' ? json(r, 200, { success: true, data: [] }) : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/visitor',
  'portal-visitor-home-list-empty',
  emptySetup,
);
check(
  result,
  'visitor-home-empty-visible',
  shots.lightText.includes('No visitors yet') && shots.darkText.includes('No visitors yet'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route(visitorsRoute, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/visitor',
  'portal-visitor-home-list-loading',
  loadingSetup,
);
check(
  result,
  'visitor-home-loading-visible',
  !shots.lightText.includes('No visitors yet') && !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(visitorsRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced visitor home failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/visitor',
  'portal-visitor-home-list-error',
  errorSetup,
);
check(
  result,
  'visitor-home-error-visible',
  /temporarily unavailable|forced visitor home failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No visitors yet'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalVisitorHomeListEdgeWalk');
