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

// Meals spine: record one meal rating, then prove list/detail success.
let meals = await apiData('meals/feedback?limit=100');
if (!Array.isArray(meals)) meals = [];
let meal = meals.find((m) => /audit spine meal comment/i.test(m.comment ?? '')) ?? meals[0];
if (true) {
  await page.goto(`${WEB}/meals/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: /^Resident$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: /^Date$/i }).click();
  await page.getByRole('button', { name: /^Today$/i }).click();
  await page.getByRole('combobox', { name: /^Meal$/i }).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.getByLabel(/^Comment$/i).fill('Audit spine meal comment');
  await captureBoth(page, 'home-admin-meal-create-filled');
  await page.getByRole('button', { name: /Save the rating/i }).click();
  await page.waitForURL('**/meals', { timeout: 10000 });
  await page.waitForTimeout(1800);
  let text = (await page.locator('body').innerText()) ?? '';
  if (/Meal/i.test(text) && /Audit spine meal comment|Breakfast/i.test(text)) result.passed += 1;
  else result.failed += 1;
  await captureBoth(page, 'home-admin-meal-create-success-list');
  meals = await apiData('meals/feedback?limit=100');
  meal = meals.find((m) => /audit spine meal comment/i.test(m.comment ?? ''));
} else result.passed += 1;
if (!meal?._id) throw new Error('meal rating missing');
await page.goto(`${WEB}/meals`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
let text = (await page.locator('body').innerText()) ?? '';
if (
  /Meal/i.test(text) &&
  /Audit spine meal comment|Breakfast|rating/i.test(text) &&
  !/No meal/i.test(text)
)
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-meals-list-success');
await page.goto(`${WEB}/meals/${meal._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
text = (await page.locator('body').innerText()) ?? '';
if (/Audit spine meal comment/i.test(text) && /Breakfast|rating|Resident/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-meal-detail-success');
console.log(JSON.stringify({ ok: result.failed === 0, mealSpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
