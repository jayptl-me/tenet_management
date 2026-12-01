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

// Invoice cross-links from detail to tenant and room, including target failure.
const inv = partialRows[0] ?? sentRows[0] ?? paidRows[0];
if (!inv?._id) throw new Error('need invoice crosslink fixture');
await page.route(`**/api/v1/invoices/${inv._id}`, async (route) => {
  const response = await route.fetch();
  await new Promise((r) => setTimeout(r, 1500));
  await route.fulfill({ response });
});
await page.goto(`${WEB}/invoices/${inv._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(400);
if (await page.locator('.animate-pulse').count()) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-crosslink-loading');
await page.waitForTimeout(1700);
await page.unroute(`**/api/v1/invoices/${inv._id}`).catch(() => {});
// success tenant target
await page.locator('a[href^="/tenants/"]').first().click();
await page.waitForURL('**/tenants/**', { timeout: 8000 });
await page.waitForTimeout(1200);
let text = (await page.locator('body').textContent()) ?? '';
if (/Tenant|Resident|Room/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-crosslink-tenant-target');
await page.goBack();
await page.waitForTimeout(1400);
// partial chain: return to source then open room target
await page.locator('a[href^="/rooms/"]').first().click();
await page.waitForURL('**/rooms/**', { timeout: 8000 });
await page.waitForTimeout(1200);
text = (await page.locator('body').textContent()) ?? '';
if (/Room|Bed|Floor/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-crosslink-room-target');
// error target: force tenant read failure after clicking the invoice resident link
await page.goBack();
await page.waitForTimeout(1200);
await page.route('**/api/v1/tenants/*', async (route) => {
  if (route.request().method() === 'GET')
    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'Tenant missing in audit proof' } }),
    });
  return route.continue();
});
await page.locator('a[href^="/tenants/"]').first().click();
await page.waitForTimeout(2200);
text = (await page.locator('body').textContent()) ?? '';
if (/Tenant missing in audit proof|could not be loaded|not found/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-crosslink-error-target');
// impossible: a missing invoice id has no cross-links to operate
await page.goto(`${WEB}/invoices/000000000000000000000000`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
const linkCount = await page.locator('a[href^="/tenants/"],a[href^="/rooms/"]').count();
if (linkCount === 0) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-crosslink-impossible-missing');
console.log(JSON.stringify({ ok: result.failed === 0, invoiceCrosslinkWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
