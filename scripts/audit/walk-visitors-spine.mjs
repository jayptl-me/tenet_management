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

// Visitors spine: create one expected visitor if absent, then prove list/detail success.
let visitors = await apiData('visitors?limit=100');
if (!Array.isArray(visitors)) visitors = [];
let visitor = visitors.find((v) => v.visitorName === 'Audit Spine Visitor') ?? visitors[0];
if (!visitors.some((v) => v.visitorName === 'Audit Spine Visitor')) {
  await page.goto(`${WEB}/visitors/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: /^Tenant$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByLabel(/Visitor name/i).fill('Audit Spine Visitor');
  await page.getByLabel(/Visitor phone/i).fill('+919000000003');
  await page.getByLabel(/^Purpose$/i).fill('Family Visit');
  const tomorrow = new Date(Date.now() + 86400000);
  const stamp = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}T10:00`;
  await page.getByLabel(/Expected arrival/i).fill(stamp);
  await captureBoth(page, 'people-admin-visitor-create-filled');
  await page.getByRole('button', { name: /Register Visitor/i }).click();
  await page.waitForURL('**/visitors/*', { timeout: 10000 });
  await page.waitForTimeout(1600);
  let text = (await page.locator('body').innerText()) ?? '';
  if (/Audit Spine Visitor/i.test(text) && /Family Visit|expected/i.test(text)) result.passed += 1;
  else result.failed += 1;
  await captureBoth(page, 'people-admin-visitor-create-success-detail');
  visitor = { _id: page.url().split('/').pop() };
} else result.passed += 1;
await page.goto(`${WEB}/visitors`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
let text = (await page.locator('body').innerText()) ?? '';
if (/Visitors/i.test(text) && /Audit Spine Visitor/i.test(text) && !/No visitors/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'people-admin-visitors-list-success');
await page.goto(`${WEB}/visitors/${visitor._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
text = (await page.locator('body').innerText()) ?? '';
if (/Audit Spine Visitor/i.test(text) && /Family Visit|Expected|Phone|Tenant/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'people-admin-visitor-detail-success');
console.log(JSON.stringify({ ok: result.failed === 0, visitorSpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
