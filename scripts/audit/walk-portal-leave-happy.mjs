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
const stamp = Date.now().toString().slice(-8),
  reason = `Portal spine leave ${stamp}`;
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
await p.goto(`${base}/#/tenant/leaves`);
await p.waitForTimeout(3300);
await p.mouse.click(450, 398);
await p.waitForTimeout(1000);
await p.mouse.click(450, 777);
await p.keyboard.type(reason, { delay: 8 });
await p.screenshot({ path: `${OUT}/portal-tenant-leave-create-filled-light.png`, fullPage: true });
await p.mouse.click(450, 860);
await p.waitForTimeout(4500);
await p.screenshot({ path: `${OUT}/portal-tenant-leave-create-success-light.png`, fullPage: true });
const rows = await api('leaves/my');
const row = (Array.isArray(rows) ? rows : []).find((x) => String(x.reason ?? '').includes(stamp));
check('leave-created-server-truth', !!row, reason);
if (row)
  check(
    'leave-pending-server-status',
    String(row.status ?? 'pending') === 'pending',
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
await d.goto(`${base}/#/tenant/leaves`);
await d.waitForTimeout(3300);
await d.screenshot({ path: `${OUT}/portal-tenant-leave-create-success-dark.png`, fullPage: true });
check('leave-list-dark-url', d.url().includes('#/tenant/leaves'), d.url());
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalLeaveHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
