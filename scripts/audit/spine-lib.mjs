import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
export const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
export const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
export const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
export const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@pgmanagement.local';
export const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@123456';
mkdirSync(OUT, { recursive: true });

export async function loginToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`);
  return body.data.accessToken;
}

export async function apiData(token, path) {
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}

async function shot(page, name, mode) {
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}-${mode}.png`, fullPage: false });
}
export async function captureBoth(page, name) {
  await shot(page, name, 'light');
  await shot(page, name, 'dark');
}

export async function adminPage() {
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
  return { browser, page };
}

export function spineResult() {
  return { attempted: true, passed: 0, failed: 0, notes: [] };
}
export function expectText(result, text, patterns) {
  if (patterns.every((pattern) => pattern.test(text))) result.passed += 1;
  else result.failed += 1;
}
export async function finishSpine(browser, result, key) {
  console.log(JSON.stringify({ ok: result.failed === 0, [key]: result }, null, 2));
  await browser.close();
  if (result.failed) process.exit(1);
}
