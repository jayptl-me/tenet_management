#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolveAuditConfig } from './config.mjs';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const { portalBaseUrl: base, apiBaseUrl: API, captureDir: OUT } = resolveAuditConfig();
mkdirSync(OUT, { recursive: true });
async function loginApi() {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  return login.data?.accessToken ?? login.data?.token;
}
async function api(path) {
  const token = await loginApi();
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } }).then(
    (r) => r.json(),
  );
  return res.data ?? res;
}
let passed = 0,
  failed = 0,
  notes = [];
const check = (n, ok, d = '') => {
  if (ok) passed++;
  else {
    failed++;
    notes.push(`${n}: ${d}`);
  }
};
const browser = await chromium.launch({ headless: true });
const light = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const p = await light.newPage();
await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5200);
await p.mouse.click(360, 590);
await p.waitForTimeout(400);
await p.mouse.click(445, 542);
await p.waitForTimeout(6500);
await p.goto(`${base}/#/tenant/laundry`);
await p.waitForTimeout(3500);
await p.mouse.click(450, 348);
await p.waitForTimeout(4500);
await p.screenshot({
  path: `${OUT}/portal-tenant-laundry-create-success-light.png`,
  fullPage: true,
});
const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const rows = await api('laundry-slots');
const row = (Array.isArray(rows) ? rows : []).find(
  (x) => String(x.slotDate ?? '').startsWith(tomorrow) && String(x.slotTime ?? '') === '10:00',
);
check('laundry-booking-server-truth', !!row, tomorrow);
if (row)
  check(
    'laundry-booking-status',
    String(row.status ?? 'booked') !== 'cancelled',
    String(row.status),
  );
const state = await light.storageState();
await light.close();
const dark = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'dark',
  storageState: state,
});
const d = await dark.newPage();
await d.goto(`${base}/#/tenant/laundry`);
await d.waitForTimeout(3500);
await d.screenshot({
  path: `${OUT}/portal-tenant-laundry-create-success-dark.png`,
  fullPage: true,
});
check('laundry-dark-url', d.url().includes('#/tenant/laundry'), d.url());
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalLaundryHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
