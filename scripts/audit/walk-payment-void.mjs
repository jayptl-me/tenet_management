#!/usr/bin/env node
/* Walk paid-payment void states on the running local admin app, light and dark. */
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

async function api(path, token, init = {}) {
  const res = await fetch(`${API}/${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}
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

const token = await loginToken();
const paidRows = await api('payments?status=paid&limit=2', token);
if (!Array.isArray(paidRows) || paidRows.length < 2) {
  console.log(JSON.stringify({ ok: false, reason: 'need two paid payments in local seed' }));
  process.exit(1);
}
const successTarget = String(paidRows[0]._id);
const errorTarget = String(paidRows[1]._id);
const result = { attempted: true, passed: 0, failed: 0 };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input#email', adminEmail);
await page.fill('input#password', adminPassword);
await page.click('button[type="submit"]');
await page.waitForURL(/dashboard/, { timeout: 15000 });

// Success and loading: delay the real write long enough to capture the modal's loading state.
await page.route(`**/api/v1/payments/${successTarget}/void`, async (route) => {
  const response = await route.fetch();
  await new Promise((resolve) => setTimeout(resolve, 1800));
  await route.fulfill({ response });
});
await page.goto(`${WEB}/payments/${successTarget}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1300);
await page
  .getByRole('button', { name: /Void payment/i })
  .first()
  .click();
await page.waitForTimeout(400);
await captureBoth(page, 'money-admin-payment-void-confirm');
await page
  .getByRole('dialog')
  .getByRole('button', { name: /Void payment/i })
  .click();
await page.waitForTimeout(300);
await captureBoth(page, 'money-admin-payment-void-loading');
await page.waitForTimeout(2200);
const successText = (await page.locator('body').textContent()) ?? '';
if (/Void saved/i.test(successText) && /cancelled/i.test(successText)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-void-success');

// Impossible: a payment already cancelled no longer offers the void action.
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
const voidButtons = await page.getByRole('button', { name: /Void payment/i }).count();
if (voidButtons === 0) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-void-impossible-cancelled');

// Error: the server refusal is shown and the payment remains paid.
await page.unroute(`**/api/v1/payments/${successTarget}/void`).catch(() => {});
await page.route(`**/api/v1/payments/${errorTarget}/void`, async (route) => {
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'Void failed in audit proof' } }),
  });
});
await page.goto(`${WEB}/payments/${errorTarget}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1300);
await page
  .getByRole('button', { name: /Void payment/i })
  .first()
  .click();
await page
  .getByRole('dialog')
  .getByRole('button', { name: /Void payment/i })
  .click();
await page.waitForTimeout(1000);
const errorText = (await page.locator('body').textContent()) ?? '';
if (/Void failed in audit proof/i.test(errorText) && !/Void saved/i.test(errorText))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-void-error');

console.log(JSON.stringify({ ok: result.failed === 0, voidWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
