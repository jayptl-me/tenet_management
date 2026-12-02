#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  chromium,
  portalLoginState,
  openPortal,
  capturePortal,
  semantics,
  portalResult,
  check,
  finishPortal,
} from './portal-edge-lib.mjs';

const API = 'http://localhost:8000/api/v1';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const login = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
}).then((r) => r.json());
const token = login.data?.accessToken;
const me = await fetch(`${API}/auth/me`, {
  headers: { authorization: `Bearer ${token}` },
}).then((r) => r.json());
const tenantId = me.data?.tenantId;
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
async function selectTheme(theme) {
  await fetch(`${API}/auth/theme`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ themePreference: theme }),
  });
}
function themeSetup(theme) {
  return async (c) => {
    await c.addInitScript(
      (v) => window.localStorage.setItem('flutter.tenet_theme', JSON.stringify(v)),
      theme,
    );
  };
}
async function settle(page) {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await page.waitForTimeout(400);
}
for (const theme of ['softClay', 'calmTeal']) {
  await selectTheme(theme);
  const texts = [];
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openPortal(
      browser,
      state,
      mode,
      '/tenant/washing-machines',
      themeSetup(theme),
    );
    await settle(page);
    texts.push(await semantics(page));
    const name = `portal-tenant-washing-machines-design-after-${theme}`;
    await capturePortal(page, name, mode);
    const before = `docs/audit/captures/2026-12-01/portal-tenant-washing-machines-design-before-${theme}-${mode}.png`;
    const after = `docs/audit/captures/2026-12-01/${name}-${mode}.png`;
    check(
      result,
      `washing-machine-design-${theme}-${mode}-repainted`,
      sha(before) !== sha(after),
      `${sha(before)} ${sha(after)}`,
    );
    await context.close();
  }
  check(
    result,
    `washing-machine-design-${theme}-truth-visible`,
    texts.every(
      (t) =>
        t.includes('Machine 1') &&
        t.includes('Ground Floor') &&
        t.includes('Available') &&
        t.includes('Free now') &&
        t.includes('Utility room truth') &&
        !t.includes('Audit Spine Machine'),
    ),
    texts[0]?.slice(0, 1800) ?? '',
  );
}
await selectTheme('softClay');
const in40 = new Date(Date.now() + 40 * 60000).toISOString();
const in70 = new Date(Date.now() + 70 * 60000).toISOString();
const machines = [
  {
    _id: 'state-free',
    machineNumber: 1,
    status: 'available',
    timerDuration: 50,
    timerEndsAt: null,
    floorLabel: 'Ground Floor',
  },
  {
    _id: 'state-mine',
    machineNumber: 2,
    status: 'in_use',
    timerDuration: 50,
    timerEndsAt: in40,
    floorLabel: 'Ground Floor',
    currentUser: { id: tenantId, name: 'Rahul Sharma', room: 'R01' },
  },
  {
    _id: 'state-other',
    machineNumber: 3,
    status: 'in_use',
    timerDuration: 50,
    timerEndsAt: in70,
    floorLabel: 'Ground Floor',
    currentUser: { id: 'someone-else', name: 'Priya Mehta', room: 'R02' },
  },
  {
    _id: 'state-maintenance',
    machineNumber: 4,
    status: 'under_maintenance',
    timerDuration: 50,
    timerEndsAt: null,
    floorLabel: 'Ground Floor',
  },
  {
    _id: 'state-down',
    machineNumber: 5,
    status: 'down',
    timerDuration: 50,
    timerEndsAt: null,
    floorLabel: 'Ground Floor',
  },
];
const stateSetup = async (c) => {
  await themeSetup('softClay')(c);
  await c.route(/\/api\/v1\/washing-machines(?:\?|$)/, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: machines }),
    }),
  );
};
const stateTexts = [];
for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(
    browser,
    state,
    mode,
    '/tenant/washing-machines',
    stateSetup,
  );
  await settle(page);
  stateTexts.push(await semantics(page));
  await capturePortal(page, 'portal-tenant-washing-machines-design-states-softClay', mode);
  await context.close();
}
check(
  result,
  'washing-machine-design-all-real-states-visible',
  stateTexts.every(
    (t) =>
      t.includes('Free now') &&
      t.includes('Yours until') &&
      t.includes('Free at') &&
      t.includes('Maintenance') &&
      t.includes('Out of service') &&
      t.includes('Machine 5'),
  ),
  stateTexts[0]?.slice(0, 2400) ?? '',
);
await finishPortal(browser, result, 'portalTenantWashingMachinesDesignWalk');
