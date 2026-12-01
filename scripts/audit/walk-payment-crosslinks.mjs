#!/usr/bin/env node
/* Walk payment ledger list states on the running local admin app, light and dark. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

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
const res = await fetch(`${API}/payments?status=paid&limit=1`, {
  headers: { authorization: `Bearer ${token}` },
});
const rows = (await res.json()).data ?? [];
const payment = rows[0];
if (!payment?._id) throw new Error('need one paid payment');
const invoiceId = payment.invoiceId?._id ?? payment.invoiceId;

// Loading: hold the payment detail read and capture the detail skeleton.
await page.route(`**/api/v1/payments/${payment._id}`, async (route) => {
  const response = await route.fetch();
  await new Promise((resolve) => setTimeout(resolve, 1600));
  await route.fulfill({ response });
});
await page.goto(`${WEB}/payments/${payment._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(350);
await captureBoth(page, 'money-admin-payment-crosslink-loading');
await page.waitForTimeout(1800);
await page.unroute(`**/api/v1/payments/${payment._id}`).catch(() => {});

// Success and partial chain: payment -> invoice -> back -> tenant.
let text = (await page.locator('body').textContent()) ?? '';
if (/Payment Information/i.test(text) && /Tenant Information/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-crosslink-success');
const invoiceLink = page.locator(`a[href='/invoices/${invoiceId}']`).first();
await invoiceLink.click();
await page.waitForURL(new RegExp(`/invoices/${invoiceId}`), { timeout: 10000 });
await page.waitForTimeout(1000);
text = (await page.locator('body').textContent()) ?? '';
if (page.url().includes(`/invoices/${invoiceId}`) && /invoice/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-crosslink-invoice-target');
await page.goBack();
await page.waitForTimeout(1200);
const tenantLink = page.locator("a[href^='/tenants/']").first();
const tenantHref = await tenantLink.getAttribute('href');
await tenantLink.click();
await page.waitForURL(new RegExp(tenantHref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), {
  timeout: 10000,
});
await page.waitForTimeout(1000);
text = (await page.locator('body').textContent()) ?? '';
if (page.url().includes(tenantHref) && /tenant|resident/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-crosslink-tenant-target');

// Error: a missing payment id is an error surface, not a blank detail page.
await page.goto(`${WEB}/payments/000000000000000000000000`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
text = (await page.locator('body').textContent()) ?? '';
if (/not found|could not be loaded|error/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-crosslink-error-missing');

// Impossible target: the invoice link can be followed, but a missing target
// invoice must not render payment data as though it were the invoice.
await page.goto(`${WEB}/payments/${payment._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
await page.route(`**/api/v1/invoices/${invoiceId}`, async (route) => {
  await route.fulfill({
    status: 404,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'Invoice missing in audit proof' } }),
  });
});
await page.locator(`a[href='/invoices/${invoiceId}']`).first().click();
await page.waitForTimeout(2200);
text = (await page.locator('body').textContent()) ?? '';
if (/Invoice missing in audit proof|not found|could not be loaded/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-crosslink-impossible-target');

console.log(JSON.stringify({ ok: result.failed === 0, paymentCrosslinkWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
