#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolveAuditConfig } from './config.mjs';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const { portalBaseUrl: base, apiBaseUrl: API, captureDir: OUT } = resolveAuditConfig();
mkdirSync(OUT, { recursive: true });
async function api(path, method = 'GET', body) {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  const token = login.data?.accessToken ?? login.data?.token;
  const res = await fetch(`${API}/${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  }).then((r) => r.json());
  return res.data ?? res;
}
const cats = [
  ['wifi', 190, 410],
  ['water', 290, 410],
  ['electricity', 392, 410],
  ['room_clean', 505, 410],
  ['washroom', 625, 410],
  ['laundry', 200, 455],
  ['food', 290, 455],
  ['fridge', 396, 455],
  ['lights', 480, 455],
  ['noise', 568, 455],
  ['other', 654, 455],
];
const existing = await api('complaints/my').catch(() => []);
const used = new Set(
  (Array.isArray(existing) ? existing : []).map((x) => String(x.category ?? '')),
);
const cat = cats.find(([c]) => !used.has(c)) ?? cats[10];
const stamp = Date.now().toString().slice(-8),
  title = `Portal spine issue ${stamp}`,
  desc = `Portal spine detail ${stamp}`;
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
async function login(ctx) {
  const p = await ctx.newPage();
  await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(5200);
  await p.mouse.click(360, 590);
  await p.waitForTimeout(400);
  await p.mouse.click(445, 542);
  await p.waitForTimeout(6500);
  return p;
}
const browser = await chromium.launch({ headless: true });
const light = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const p = await login(light);
await p.goto(`${base}/#/tenant/complaints`);
await p.waitForTimeout(3200);
await p.mouse.click(815, 855);
await p.waitForTimeout(1000);
await p.mouse.click(cat[1], cat[2]);
await p.mouse.click(450, 587);
await p.keyboard.press('Control+A');
await p.keyboard.type(title, { delay: 10 });
await p.mouse.click(450, 670);
await p.keyboard.type(desc, { delay: 5 });
await p.screenshot({
  path: `${OUT}/portal-tenant-complaint-create-filled-light.png`,
  fullPage: true,
});
await p.mouse.click(556, 844);
await p.waitForTimeout(3500);
await p.screenshot({
  path: `${OUT}/portal-tenant-complaint-create-success-light.png`,
  fullPage: true,
});
const mine = await api('complaints/my');
const row = (Array.isArray(mine) ? mine : []).find((x) => x.title === title);
const id = row?._id ?? row?.id;
check('complaint-created-server-truth', !!id, title);
if (id) {
  await p.goto(`${base}/#/tenant/complaints/${id}`);
  await p.waitForTimeout(3000);
  check('complaint-detail-url', p.url().includes(`/tenant/complaints/${id}`), p.url());
  await p.screenshot({
    path: `${OUT}/portal-tenant-complaint-detail-success-light.png`,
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
await d.goto(`${base}/#/tenant/complaints`);
await d.waitForTimeout(3200);
await d.screenshot({
  path: `${OUT}/portal-tenant-complaint-create-success-dark.png`,
  fullPage: true,
});
if (id) {
  await d.goto(`${base}/#/tenant/complaints/${id}`);
  await d.waitForTimeout(3000);
  await d.screenshot({
    path: `${OUT}/portal-tenant-complaint-detail-success-dark.png`,
    fullPage: true,
  });
  check('complaint-detail-dark-url', d.url().includes(`/tenant/complaints/${id}`), d.url());
}
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalComplaintHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
