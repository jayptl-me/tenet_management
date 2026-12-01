#!/usr/bin/env node
/* Walk the washing-machine admin spine on the running local app, light and dark. */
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

const token = await loginToken();
async function apiData(path) {
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}

const result = { attempted: true, passed: 0, failed: 0, notes: [] };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(12000);
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input#email', adminEmail);
await page.fill('input#password', adminPassword);
await page.click('button[type="submit"]');
await page.waitForURL(/dashboard/, { timeout: 15000 });

let machines = await apiData('washing-machines?limit=100');
if (!Array.isArray(machines)) machines = [];
const machineNumber = Math.max(0, ...machines.map((m) => Number(m.machineNumber) || 0)) + 1;
const label = `Audit Spine Machine ${machineNumber}`;
const notes = `Audit spine washing machine ${machineNumber}`;

await page.goto(`${WEB}/washing-machines/new`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await page.getByRole('button', { name: /^Floor$/i }).click();
await page.getByRole('option').first().click();
await page.getByLabel(/^Machine Number$/i).fill(String(machineNumber));
await page.getByLabel(/^Label \(optional\)$/i).fill(label);
await page.getByLabel(/^Timer Duration \(minutes\)$/i).fill('50');
await page.getByLabel(/^Notes \(optional\)$/i).fill(notes);
await captureBoth(page, 'home-admin-washing-machine-create-filled');
await page.getByRole('button', { name: /Save Machine/i }).click();
await page.waitForURL('**/washing-machines', { timeout: 15000 });
await page.waitForTimeout(1800);
let text = (await page.locator('body').innerText()) ?? '';
if (new RegExp(label, 'i').test(text) && /available|free to claim/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-washing-machine-create-success-list');

machines = await apiData('washing-machines?limit=100');
if (!Array.isArray(machines)) machines = [];
const machine = machines.find((row) => String(row.label ?? '') === label);
if (!machine?._id) throw new Error('washing machine missing after create');

await page.goto(`${WEB}/washing-machines`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
if (new RegExp(label, 'i').test(text) && /Machine|available|free to claim/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-washing-machines-list-success');

await page.goto(`${WEB}/washing-machines/${machine._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
if (new RegExp(label, 'i').test(text) && new RegExp(notes, 'i').test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-washing-machine-detail-success');

console.log(JSON.stringify({ ok: result.failed === 0, washingMachineSpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
