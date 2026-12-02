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
const occupied = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-bedcards-proof-occupied',
);
check(
  result,
  'room-bedcards-occupied-content-visible',
  occupied.lightText.includes('Since 01 Jun 2025') &&
    occupied.lightText.includes('₹8,000 / month') &&
    occupied.lightText.includes('Audit Spine Tenant') &&
    occupied.darkText.includes('₹8,000 / month'),
  occupied.lightText.slice(0, 1800),
);
const vacantSetup = async (c) => {
  await c.route(/\/api\/v1\/rooms\/[^/]+$/, async (r) => {
    if (r.request().method() !== 'GET') return r.continue();
    const response = await r.fetch();
    const body = await response.json();
    if (Array.isArray(body?.data?.beds) && body.data.beds[1]) {
      body.data.beds[1] = {
        ...body.data.beds[1],
        isOccupied: false,
        tenantId: null,
        tenantName: null,
        tenantMoveInDate: null,
        tenantMonthlyRent: null,
      };
    }
    await r.fulfill({ response, body: JSON.stringify(body) });
  });
};
const vacant = await captureBothModes(
  browser,
  state,
  '/tenant/room',
  'portal-tenant-room-bedcards-proof-vacant',
  vacantSetup,
);
check(
  result,
  'room-bedcards-vacant-empty-state-visible',
  vacant.lightText.includes('Available') &&
    vacant.lightText.includes('Office can assign this bed') &&
    vacant.lightText.includes('Rent set on assignment') &&
    vacant.darkText.includes('Available'),
  vacant.lightText.slice(0, 1800),
);
check(
  result,
  'room-bedcards-no-overflow-copy-visible',
  !occupied.lightText.includes('OVERFLOWED') && !vacant.lightText.includes('OVERFLOWED'),
  (occupied.lightText + vacant.lightText).slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantRoomBedcardsWalk');
