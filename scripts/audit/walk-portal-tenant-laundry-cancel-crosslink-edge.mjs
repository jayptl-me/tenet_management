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
async function loginToken() {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  return login.data?.accessToken;
}
const token = await loginToken();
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
async function createSlot(tag, minuteOffset = 0) {
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  for (let i = 0; i < 40; i++) {
    const minute = (minuteOffset + i * 7) % 60;
    const hour = 13 + Math.floor(((minuteOffset + i * 7) % 240) / 60);
    const slotTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    const created = await api('laundry-slots', {
      method: 'POST',
      body: JSON.stringify({
        tenantId: 'server-resolved',
        slotDate: date,
        slotTime,
        items: 3,
        notes: `Audit ${tag}`,
      }),
    });
    if (created.status === 201) return created.body.data;
  }
  throw new Error('could not create laundry audit slot');
}
async function clickLabel(page, label) {
  const r = await page.locator('flt-semantics').evaluateAll((nodes, wanted) => {
    const matches = nodes.filter(
      (x) =>
        (x.getAttribute('aria-label') || '').trim() === wanted ||
        (x.textContent || '').trim() === wanted,
    );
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
  await page.waitForTimeout(1400);
}
async function cancelFlow(page) {
  await clickLabel(page, 'Cancel slot');
  await clickLabel(page, 'Cancel slot');
}
async function captureCancelScenario(name, setup, assertion, minuteOffset) {
  const fixture = await createSlot(`${name} fixture`, minuteOffset);
  const shots = {};
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openPortal(browser, state, mode, '/tenant/laundry', async (c) =>
      setup(c, fixture),
    );
    await cancelFlow(page);
    const text = await semantics(page);
    shots[`${mode}Text`] = text;
    await capturePortal(page, `portal-tenant-laundry-cancel-${name}`, mode);
    await context.close();
  }
  check(result, `tenant-laundry-cancel-${name}`, assertion(shots), shots.lightText.slice(0, 1800));
  return fixture;
}

const existing = (await api('laundry-slots')).body.data ?? [];
const cancelled = existing.find((x) => x.status === 'cancelled');
const controlSetup = async (c) => {
  await c.route(/\/api\/v1\/laundry-slots(?:\?|$)/, (r) =>
    r.request().method() === 'GET'
      ? json(r, 200, { success: true, data: cancelled ? [cancelled] : [] })
      : r.continue(),
  );
};
for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(browser, state, mode, '/tenant/laundry', controlSetup);
  const text = await semantics(page);
  check(
    result,
    `tenant-laundry-cancel-control-absent-${mode}`,
    text.includes('Cancelled') && !text.includes('Cancel slot'),
    text.slice(0, 1800),
  );
  await capturePortal(page, 'portal-tenant-laundry-cancel-control-removed', mode);
  await context.close();
}

await captureCancelScenario(
  'loading',
  async (c, fixture) => {
    await c.route(new RegExp(`/api/v1/laundry-slots/${fixture._id}/cancel`), async (r) => {
      await new Promise((x) => setTimeout(x, 30000));
      await r.abort();
    });
  },
  (shots) =>
    shots.lightText.includes('Booked') &&
    shots.darkText.includes('Booked') &&
    !shots.lightText.includes('Laundry slot cancelled'),
  11,
);
await captureCancelScenario(
  'error',
  async (c, fixture) => {
    await c.route(new RegExp(`/api/v1/laundry-slots/${fixture._id}/cancel`), (r) =>
      json(r, 500, { success: false, error: { message: 'forced laundry cancel failure' } }),
    );
  },
  (shots) =>
    /forced laundry cancel failure|something went wrong|try again/i.test(shots.lightText) &&
    /forced laundry cancel failure|something went wrong|try again/i.test(shots.darkText),
  23,
);
await captureCancelScenario(
  'partial',
  async (c, fixture) => {
    let cancelledOnce = false;
    await c.route(/\/api\/v1\/laundry-slots/, (r) => {
      const method = r.request().method();
      if (method === 'POST' && r.request().url().includes(`/${fixture._id}/cancel`)) {
        cancelledOnce = true;
        return json(r, 200, { success: true, data: { ...fixture, status: 'cancelled' } });
      }
      if (method === 'GET' && cancelledOnce) {
        return json(r, 500, {
          success: false,
          error: { message: 'forced laundry cancel refresh failure' },
        });
      }
      return r.continue();
    });
  },
  (shots) =>
    /forced laundry cancel refresh failure|temporarily unavailable|something went wrong/i.test(
      shots.lightText,
    ) && !shots.lightText.includes('No laundry slots'),
  37,
);

for (const [index, mode] of ['light', 'dark'].entries()) {
  const fixture = await createSlot(`cancel success ${mode}`, 101 + index * 17);
  const { context, page } = await openPortal(browser, state, mode, '/tenant/laundry');
  await cancelFlow(page);
  await page.waitForTimeout(2200);
  const text = await semantics(page);
  const truth = await api('laundry-slots');
  const row = (truth.body.data ?? []).find((x) => x._id === fixture._id);
  check(
    result,
    `tenant-laundry-cancel-success-${mode}`,
    text.includes('Cancelled') && row?.status === 'cancelled',
    `${text.slice(0, 1200)} server=${row?.status}`,
  );
  await capturePortal(page, 'portal-tenant-laundry-cancel-success', mode);
  await context.close();
}

for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(browser, state, mode, '/tenant');
  await clickLabel(page, 'Laundry');
  await page.waitForTimeout(2600);
  const text = await semantics(page);
  check(
    result,
    `tenant-laundry-crosslink-success-${mode}`,
    page.url().includes('#/tenant/laundry') && text.includes('Book a slot'),
    `${page.url()} ${text.slice(0, 1000)}`,
  );
  await capturePortal(page, 'portal-tenant-laundry-crosslink-success', mode);
  await context.close();
}

await finishPortal(browser, result, 'portalTenantLaundryCancelCrosslinkEdgeWalk');
