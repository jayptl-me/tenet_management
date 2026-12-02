#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  openPortal,
  semantics,
  capturePortal,
  finishPortal,
} from './portal-edge-lib.mjs';

const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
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
async function login(email) {
  const body = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123' }),
  }).then((r) => r.json());
  return body.data?.accessToken;
}
const token = await login('rahul@example.com');
async function api(path, options = {}) {
  const response = await fetch(`${API}/${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });
  return { status: response.status, body: await response.json() };
}
const me = (await api('auth/me')).body.data;
const tenantId = me.tenantId;
const machines = (await api('washing-machines')).body.data ?? [];
const realMachine = machines[0];
if (!realMachine) throw new Error('no washing machine fixture');
function machinePatch(patch) {
  return {
    ...realMachine,
    ...patch,
  };
}
async function clickLabel(page, label) {
  const r = await page.locator('flt-semantics').evaluateAll((nodes, wanted) => {
    let matches = nodes.filter(
      (x) =>
        (x.getAttribute('aria-label') || '').trim() === wanted ||
        (x.textContent || '').trim() === wanted,
    );
    if (!matches.length) {
      matches = nodes.filter((x) => (x.textContent || '').trim().startsWith(`${wanted}\n`));
    }
    matches.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    const n = matches[0];
    if (!n) return null;
    const q = n.getBoundingClientRect();
    return { x: q.x, y: q.y, width: q.width, height: q.height };
  }, label);
  if (!r) throw new Error(`${label} not found`);
  await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  await page.waitForTimeout(1300);
}
async function captureActionScenario(kind, name, setup, actionLabel, assertion) {
  const shots = {};
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openPortal(
      browser,
      state,
      mode,
      '/tenant/washing-machines',
      setup,
    );
    await clickLabel(page, actionLabel);
    const text = await semantics(page);
    shots[`${mode}Text`] = text;
    await capturePortal(page, `portal-tenant-washing-machines-${kind}-${name}`, mode);
    await context.close();
  }
  check(
    result,
    `tenant-washing-machines-${kind}-${name}`,
    assertion(shots),
    shots.lightText.slice(0, 1800),
  );
}
function listSetup(machine, extra) {
  return async (c) => {
    await c.route(/\/api\/v1\/washing-machines(?:\?|$)/, (r) =>
      r.request().method() === 'GET'
        ? json(r, 200, { success: true, data: [machine] })
        : r.continue(),
    );
    if (extra) await extra(c);
  };
}
const available = machinePatch({ status: 'available', currentUser: undefined });
const mineInUse = machinePatch({
  status: 'in_use',
  timerEndsAt: new Date(Date.now() + 45 * 60000).toISOString(),
  currentUser: { id: tenantId, name: 'Rahul Sharma', room: 'R01' },
});

await captureActionScenario(
  'claim',
  'loading',
  listSetup(available, async (c) => {
    await c.route(new RegExp(`/api/v1/washing-machines/${realMachine._id}/claim`), async (r) => {
      await new Promise((x) => setTimeout(x, 30000));
      await r.abort();
    });
  }),
  'Claim',
  (shots) => shots.lightText.includes('Claiming...') && shots.darkText.includes('Claiming...'),
);
await captureActionScenario(
  'claim',
  'error',
  listSetup(available, async (c) => {
    await c.route(new RegExp(`/api/v1/washing-machines/${realMachine._id}/claim`), (r) =>
      json(r, 500, { success: false, error: { message: 'forced machine claim failure' } }),
    );
  }),
  'Claim',
  (shots) =>
    /forced machine claim failure|temporarily unavailable|try again/i.test(shots.lightText) &&
    /forced machine claim failure|temporarily unavailable|try again/i.test(shots.darkText),
);
await captureActionScenario(
  'claim',
  'partial',
  async (c) => {
    let posted = false;
    await c.route(/\/api\/v1\/washing-machines/, (r) => {
      const method = r.request().method();
      if (method === 'POST' && r.request().url().includes(`/${realMachine._id}/claim`)) {
        posted = true;
        return json(r, 200, { success: true, data: mineInUse });
      }
      if (
        method === 'GET' &&
        r
          .request()
          .url()
          .match(/\/washing-machines(?:\?|$)/)
      ) {
        if (posted) {
          return json(r, 500, {
            success: false,
            error: { message: 'forced machine refresh failure' },
          });
        }
        return json(r, 200, { success: true, data: [available] });
      }
      return r.continue();
    });
  },
  'Claim',
  (shots) =>
    /forced machine refresh failure|temporarily unavailable|try again/i.test(shots.lightText) &&
    !shots.lightText.includes('No washing machines on your floor'),
);

await captureActionScenario(
  'release',
  'loading',
  listSetup(mineInUse, async (c) => {
    await c.route(new RegExp(`/api/v1/washing-machines/${realMachine._id}/release`), async (r) => {
      await new Promise((x) => setTimeout(x, 30000));
      await r.abort();
    });
  }),
  'Release',
  (shots) => shots.lightText.includes('Releasing...') && shots.darkText.includes('Releasing...'),
);
await captureActionScenario(
  'release',
  'error',
  listSetup(mineInUse, async (c) => {
    await c.route(new RegExp(`/api/v1/washing-machines/${realMachine._id}/release`), (r) =>
      json(r, 500, { success: false, error: { message: 'forced machine release failure' } }),
    );
  }),
  'Release',
  (shots) =>
    /forced machine release failure|temporarily unavailable|try again/i.test(shots.lightText) &&
    /forced machine release failure|temporarily unavailable|try again/i.test(shots.darkText),
);
await captureActionScenario(
  'release',
  'partial',
  async (c) => {
    let posted = false;
    await c.route(/\/api\/v1\/washing-machines/, (r) => {
      const method = r.request().method();
      if (method === 'POST' && r.request().url().includes(`/${realMachine._id}/release`)) {
        posted = true;
        return json(r, 200, { success: true, data: available });
      }
      if (
        method === 'GET' &&
        r
          .request()
          .url()
          .match(/\/washing-machines(?:\?|$)/)
      ) {
        if (posted) {
          return json(r, 500, {
            success: false,
            error: { message: 'forced machine release refresh failure' },
          });
        }
        return json(r, 200, { success: true, data: [mineInUse] });
      }
      return r.continue();
    });
  },
  'Release',
  (shots) =>
    /forced machine release refresh failure|temporarily unavailable|try again/i.test(
      shots.lightText,
    ) && !shots.lightText.includes('No washing machines on your floor'),
);

const otherInUse = machinePatch({
  status: 'in_use',
  timerEndsAt: new Date(Date.now() + 45 * 60000).toISOString(),
  currentUser: { id: 'another-tenant', name: 'Other Tenant', room: 'R02' },
});
for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(
    browser,
    state,
    mode,
    '/tenant/washing-machines',
    listSetup(otherInUse),
  );
  const text = await semantics(page);
  check(
    result,
    `tenant-washing-machines-controls-impossible-${mode}`,
    text.toLowerCase().includes('in use') &&
      !text.includes('\nClaim') &&
      !text.includes('\nRelease'),
    text.slice(0, 1800),
  );
  await capturePortal(page, 'portal-tenant-washing-machines-control-removed', mode);
  await context.close();
}

async function ensureAvailable() {
  const current = (await api('washing-machines')).body.data?.find((x) => x._id === realMachine._id);
  if (current?.status === 'in_use') {
    await api(`washing-machines/${realMachine._id}/release`, { method: 'POST', body: '{}' });
  }
}
for (const mode of ['light', 'dark']) {
  await ensureAvailable();
  const { context, page } = await openPortal(browser, state, mode, '/tenant/washing-machines');
  await clickLabel(page, 'Claim');
  await page.waitForTimeout(2200);
  let text = await semantics(page);
  let truth = (await api('washing-machines')).body.data?.find((x) => x._id === realMachine._id);
  check(
    result,
    `tenant-washing-machines-claim-success-${mode}`,
    text.includes('Release') && truth?.status === 'in_use',
    `${text.slice(0, 1200)} server=${truth?.status}`,
  );
  await capturePortal(page, 'portal-tenant-washing-machines-claim-success', mode);
  await clickLabel(page, 'Release');
  await page.waitForTimeout(2200);
  text = await semantics(page);
  truth = (await api('washing-machines')).body.data?.find((x) => x._id === realMachine._id);
  check(
    result,
    `tenant-washing-machines-release-success-${mode}`,
    text.includes('Claim') && truth?.status === 'available',
    `${text.slice(0, 1200)} server=${truth?.status}`,
  );
  await capturePortal(page, 'portal-tenant-washing-machines-release-success', mode);
  await context.close();
}

for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(browser, state, mode, '/tenant/more');
  await clickLabel(page, 'Washing Machines');
  await page.waitForTimeout(2600);
  const text = await semantics(page);
  check(
    result,
    `tenant-washing-machines-crosslink-success-${mode}`,
    page.url().includes('#/tenant/washing-machines') &&
      (/Machine\s+\d/.test(text) || text.includes('No washing machines on your floor')),
    `${page.url()} ${text.slice(0, 1000)}`,
  );
  await capturePortal(page, 'portal-tenant-washing-machines-crosslink-success', mode);
  await context.close();
}

await finishPortal(browser, result, 'portalTenantWashingMachinesActionEdgeWalk');
