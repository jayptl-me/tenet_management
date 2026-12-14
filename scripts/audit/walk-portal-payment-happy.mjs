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
const stamp = Date.now().toString().slice(-10),
  utr = `UTR${stamp}`.slice(0, 12);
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
await p.goto(`${base}/#/tenant/payments`);
await p.waitForTimeout(3500);
await p.mouse.click(500, 694);
await p.keyboard.type(utr, { delay: 8 });
await p.screenshot({
  path: `${OUT}/portal-tenant-payment-create-filled-light.png`,
  fullPage: true,
});
await p.mouse.click(500, 810);
await p.waitForTimeout(5000);
await p.screenshot({
  path: `${OUT}/portal-tenant-payment-create-success-light.png`,
  fullPage: true,
});
const rows = await api('payments/my');
const row = (Array.isArray(rows) ? rows : []).find((x) => String(x.utrNumber ?? '') === utr);
const id = row?._id ?? row?.id;
check('payment-submitted-server-truth', !!id, utr);
if (row)
  check(
    'payment-pending-server-status',
    ['pending', 'submitted', 'pending_verification'].includes(String(row.status ?? 'pending')),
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
await d.goto(`${base}/#/tenant/payments`);
await d.waitForTimeout(3500);
await d.screenshot({
  path: `${OUT}/portal-tenant-payment-create-success-dark.png`,
  fullPage: true,
});
check('payment-list-dark-url', d.url().includes('#/tenant/payments'), d.url());
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalPaymentHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
