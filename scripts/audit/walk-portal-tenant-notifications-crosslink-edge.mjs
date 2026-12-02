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
  await page.mouse.click(450, 105);
  await page.waitForTimeout(1800);
}

async function clickFirstThenCloseDialog(page) {
  await clickFirst(page);
  const rect = await page.locator('flt-semantics').evaluateAll((nodes) => {
    const node = nodes.find((x) => (x.textContent || '').trim() === 'Close');
    if (!node) return null;
    const r = node.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  if (rect) {
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.waitForTimeout(1200);
  }
}

function fulfillJson(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function listPayload(rows) {
  return { success: true, data: rows };
}

const editErrorSetup = async (context) => {
  await context.route(/\/api\/v1\/notifications\/[^/]+\/read$/, (route) =>
    fulfillJson(route, 500, {
      success: false,
      error: { message: 'forced read failure' },
    }),
  );
  await context.route('**/api/v1/notifications*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return fulfillJson(
      route,
      200,
      listPayload([
        {
          _id: 'notice-read-edge',
          title: 'Read error edge',
          body: 'This item proves notification read failure truth.',
          type: 'system',
          isRead: false,
          createdAt: '2026-12-02T10:00:00.000Z',
          unreadBy: ['tenant-user'],
        },
      ]),
    );
  });
};

let shots = await captureBothModes(
  browser,
  state,
  '/tenant/notifications',
  'portal-tenant-notifications-edit-error',
  editErrorSetup,
  clickFirstThenCloseDialog,
);
check(
  result,
  'tenant-notifications-read-error-visible',
  shots.lightText.includes('Unable to mark notification read') &&
    shots.darkText.includes('Unable to mark notification read'),
  shots.lightText.slice(0, 1800),
);

const editSuccessSetup = async (context) => {
  await context.route(/\/api\/v1\/notifications\/[^/]+\/read$/, (route) =>
    fulfillJson(route, 200, { success: true, data: {} }),
  );
  await context.route('**/api/v1/notifications*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return fulfillJson(
      route,
      200,
      listPayload([
        {
          _id: 'notice-read-success-edge',
          title: 'Read success edge',
          body: 'This item proves notification read success truth.',
          type: 'system',
          isRead: false,
          createdAt: '2026-12-02T10:00:00.000Z',
          unreadBy: ['tenant-user'],
        },
      ]),
    );
  });
};

shots = await captureBothModes(
  browser,
  state,
  '/tenant/notifications',
  'portal-tenant-notifications-edit-success',
  editSuccessSetup,
  clickFirstThenCloseDialog,
);
check(
  result,
  'tenant-notifications-read-success-visible',
  shots.lightText.includes('Read success edge') &&
    !shots.lightText.includes('Mark all read') &&
    shots.darkText.includes('Read success edge'),
  shots.lightText.slice(0, 1800),
);

const crossSetup = async (context) => {
  await context.route('**/api/v1/notifications*', (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return fulfillJson(
      route,
      200,
      listPayload([
        {
          _id: 'notice-cross-edge',
          title: 'Electricity bill ready',
          body: 'Your electricity bill is ready.',
          type: 'electricity_bill',
          isRead: true,
          createdAt: '2026-12-02T10:00:00.000Z',
          unreadBy: [],
        },
      ]),
    );
  });
};

shots = await captureBothModes(
  browser,
  state,
  '/tenant/notifications',
  'portal-tenant-notifications-crosslink-success',
  crossSetup,
  clickFirst,
);
check(
  result,
  'tenant-notifications-crosslink-success-visible',
  shots.lightText.includes('Monthly electricity') &&
    !shots.lightText.includes('Notifications\nElectricity bill ready'),
  shots.lightText.slice(0, 1800),
);

await finishPortal(browser, result, 'portalTenantNotificationsCrosslinkEdgeWalk');
