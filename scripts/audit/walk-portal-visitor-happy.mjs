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
  name = `Portal Visitor ${stamp}`,
  phone = `98${stamp}`.slice(0, 10),
  purpose = 'Family visit';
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
await p.goto(`${base}/#/visitor/register`);
await p.waitForTimeout(3000);
await p.mouse.click(495, 136);
await p.keyboard.type(name, { delay: 8 });
await p.mouse.click(495, 196);
await p.keyboard.type(phone, { delay: 8 });
await p.mouse.click(495, 256);
await p.keyboard.type(purpose, { delay: 8 });
await p.screenshot({
  path: `${OUT}/portal-visitor-register-create-filled-light.png`,
  fullPage: true,
});
await p.mouse.click(495, 375);
await p.waitForTimeout(4000);
await p.screenshot({
  path: `${OUT}/portal-visitor-register-create-success-light.png`,
  fullPage: true,
});
const rows = await api('visitors/my');
const row = (Array.isArray(rows) ? rows : []).find((x) => x.visitorName === name);
const id = row?._id ?? row?.id;
check('visitor-created-server-truth', !!id, name);
if (id) {
  await p.goto(`${base}/#/visitor/status?id=${id}`);
  await p.waitForTimeout(3000);
  check('visitor-status-url', p.url().includes(`id=${id}`), p.url());
  await p.screenshot({
    path: `${OUT}/portal-visitor-status-detail-success-light.png`,
    fullPage: true,
  });
}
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
    path: `${OUT}/portal-visitor-status-detail-success-dark.png`,
    fullPage: true,
  });
  check('visitor-status-dark-url', d.url().includes(`id=${id}`), d.url());
}
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalVisitorHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
