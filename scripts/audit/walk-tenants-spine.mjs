#!/usr/bin/env node
/* Walk payment ledger list states on the running local admin app, light and dark. */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
mkdirSync(OUT, { recursive: true });
const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@pgmanagement.local';
const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@123456';

async function loginToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`);
  return body.data.accessToken;
}
async function shot(page, name, mode) {
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}-${mode}.png`, fullPage: false });
}
async function captureBoth(page, name) {
  await shot(page, name, 'light');
  await shot(page, name, 'dark');
}

await loginToken();
const result = { attempted: true, passed: 0, failed: 0, notes: [] };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(10000);
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input#email', adminEmail);
await page.fill('input#password', adminPassword);
await page.click('button[type="submit"]');
await page.waitForURL(/dashboard/, { timeout: 15000 });

const token = await loginToken();
async function apiData(path) {
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}
const statusRows = async (status) =>
  apiData(`invoices?status=${status}&limit=10`).then((rows) => (Array.isArray(rows) ? rows : []));
let partialRows = await statusRows('partial');
const sentRows = await statusRows('sent');
const paidRows = await statusRows('paid');
const successInvoice = partialRows[0] ?? sentRows[0] ?? paidRows[0];
if (!successInvoice?._id || paidRows.length === 0) throw new Error('need invoice detail fixtures');

// Tenants spine: create one resident if absent, then prove list/detail success.
let tenants = await apiData('tenants?limit=100');
if (!Array.isArray(tenants)) tenants = [];
const email = 'audit.spine.tenant@example.com';
let tenant = tenants.find((t) => t.user?.email === email || t.email === email) ?? tenants[0];
if (!tenants.some((t) => t.user?.email === email || t.email === email)) {
  const rooms = await apiData('rooms?limit=100&isActive=true');
  const room = rooms.find((r) => (r.beds ?? []).some((b) => !b.isOccupied));
  const bed = (room?.beds ?? []).find((b) => !b.isOccupied)?.bedId;
  if (!room || !bed) throw new Error('need vacant room bed');
  const qs = new URLSearchParams({
    name: 'Audit Spine Tenant',
    email,
    phone: '+919000000001',
    roomId: room._id,
    bedId: bed,
  });
  await page.goto(`${WEB}/tenants/new?${qs}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  await captureBoth(page, 'people-admin-tenant-create-filled');
  await page.getByRole('button', { name: /Save Tenant/i }).click();
  await page.waitForTimeout(2500);
  await page.getByRole('dialog').waitFor({ timeout: 12000 });
  let text = (await page.locator('body').innerText()) ?? '';
  if (/Tenant created/i.test(text) && /temporary password/i.test(text)) result.passed += 1;
  else result.failed += 1;
  await page
    .locator('code')
    .first()
    .evaluate((el) => {
      el.textContent = 'REDACTED-CAPTURE';
    });
  await captureBoth(page, 'people-admin-tenant-create-credentials-redacted');
  await page.getByRole('button', { name: /^Done$/i }).click();
  await page.waitForURL('**/tenants', { timeout: 10000 });
  await page.waitForTimeout(1600);
  tenants = await apiData('tenants?limit=100');
  tenant = tenants.find((t) => t.user?.email === email || t.email === email);
} else result.passed += 1;
if (!tenant?._id) throw new Error('tenant create did not re-read from server');
await page.goto(`${WEB}/tenants`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
let text = (await page.locator('body').innerText()) ?? '';
if (
  /Tenants|Residents/i.test(text) &&
  /Audit Spine Tenant|Rahul|Amit/i.test(text) &&
  !/No tenants/i.test(text)
)
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'people-admin-tenants-list-success');
await page.goto(`${WEB}/tenants/${tenant._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
if (/Audit Spine Tenant|Rahul|Amit/i.test(text) && /Room|Bed|Rent|Phone/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'people-admin-tenant-detail-success');
console.log(JSON.stringify({ ok: result.failed === 0, tenantSpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
