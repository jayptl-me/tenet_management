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
  name = `Tenant Visitor ${stamp}`,
  phone = `97${stamp}`.slice(0, 10);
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
await p.goto(`${base}/#/tenant/visitors`);
await p.waitForTimeout(3200);
await p.mouse.click(828, 856);
await p.waitForTimeout(2500);
check('register-route-from-tenant-tab', p.url().includes('#/visitor/register'), p.url());
await p.mouse.click(495, 136);
await p.keyboard.type(name, { delay: 8 });
await p.mouse.click(495, 196);
await p.keyboard.type(phone, { delay: 8 });
await p.mouse.click(495, 256);
await p.keyboard.type('Family visit', { delay: 8 });
await p.mouse.click(495, 375);
await p.waitForTimeout(4200);
await p.screenshot({
  path: `${OUT}/portal-tenant-visitors-create-success-light.png`,
  fullPage: true,
});
const rows = await api('visitors/my');
const row = (Array.isArray(rows) ? rows : []).find((x) => x.visitorName === name);
const id = row?._id ?? row?.id;
check('tenant-visitor-created-server-truth', !!id, name);
check('tenant-visitor-detail-url', !!id && p.url().includes(`id=${id}`), p.url());
if (id)
  await p.screenshot({
    path: `${OUT}/portal-tenant-visitors-detail-success-light.png`,
    fullPage: true,
  });
const state = await light.storageState();
await light.close();
const dark = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'dark',
  storageState: state,
});
const d = await dark.newPage();
if (id) {
  await d.goto(`${base}/#/visitor/status?id=${id}`);
  await d.waitForTimeout(3000);
  await d.screenshot({
    path: `${OUT}/portal-tenant-visitors-detail-success-dark.png`,
    fullPage: true,
  });
  check('tenant-visitor-dark-detail-url', d.url().includes(`id=${id}`), d.url());
}
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, tenantVisitorsHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
