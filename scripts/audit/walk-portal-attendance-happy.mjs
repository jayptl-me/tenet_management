#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolveAuditConfig } from './config.mjs';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const { portalBaseUrl: base, apiBaseUrl: API, captureDir: OUT } = resolveAuditConfig();
mkdirSync(OUT, { recursive: true });
async function api(path) {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  const token = login.data?.accessToken ?? login.data?.token;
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
  permissions: ['geolocation'],
  geolocation: { latitude: 28.6139, longitude: 77.209 },
});
const p = await light.newPage();
await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5200);
await p.mouse.click(360, 590);
await p.waitForTimeout(400);
await p.mouse.click(445, 542);
await p.waitForTimeout(6500);
await p.goto(`${base}/#/tenant/attendance`);
await p.waitForTimeout(3500);
await p.mouse.click(240, 216);
await p.waitForTimeout(2500);
// If the minor/unknown-age privacy consent sheet appears, accept it for this local proof.
await p.mouse.click(610, 690).catch(() => {});
await p.waitForTimeout(5500);
await p.screenshot({
  path: `${OUT}/portal-tenant-attendance-create-success-light.png`,
  fullPage: true,
});
const rows = await api('attendance/my?limit=10');
const today = new Date().toISOString().slice(0, 10);
const row = (Array.isArray(rows) ? rows : []).find(
  (x) => String(x.date ?? '').startsWith(today) && x.checkIn,
);
check('attendance-checkin-server-truth', !!row, today);
if (row)
  check(
    'attendance-status-server-truth',
    ['present', 'checked_in'].includes(String(row.status ?? 'present')),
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
await d.goto(`${base}/#/tenant/attendance`);
await d.waitForTimeout(3500);
await d.screenshot({
  path: `${OUT}/portal-tenant-attendance-create-success-dark.png`,
  fullPage: true,
});
check('attendance-dark-url', d.url().includes('#/tenant/attendance'), d.url());
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalAttendanceHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
