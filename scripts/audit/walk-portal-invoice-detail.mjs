#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync, statSync } from 'node:fs';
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
const rows = await api('invoices/my');
const row = (Array.isArray(rows) ? rows : []).find((x) => String(x.status) !== 'draft') ?? rows[0];
const id = row?._id ?? row?.id;
if (!id) throw new Error('no tenant invoice');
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
for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: scheme,
  });
  const p = await ctx.newPage();
  await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(5200);
  await p.mouse.click(360, 590);
  await p.waitForTimeout(400);
  await p.mouse.click(445, 542);
  await p.waitForTimeout(6500);
  await p.goto(`${base}/#/tenant/invoices/${id}`);
  await p.waitForTimeout(3500);
  check(`invoice-detail-${scheme}-url`, p.url().includes(`/tenant/invoices/${id}`), p.url());
  const file = `${OUT}/portal-tenant-invoice-detail-success-${scheme}.png`;
  await p.screenshot({ path: file, fullPage: true });
  check(`invoice-detail-${scheme}-capture`, statSync(file).size > 10000, `${statSync(file).size}`);
  await ctx.close();
}
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalInvoiceDetailWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
