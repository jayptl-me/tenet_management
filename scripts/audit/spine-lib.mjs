import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
export const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
export const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
export const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
export const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@pgmanagement.local';
export const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@123456';
mkdirSync(OUT, { recursive: true });

const FIXTURE_COPY =
  /\bAudit\s+(?:spine|edge|notice|tenant|floor|machine|user|visitor|complaint|meal|laundry|leave|payment)|cross empty|\b\d{13}\b/i;
const DEVELOPER_COPY = /apps\/api\/src|\b(?:GET|POST|PUT|PATCH|DELETE) \/|\b[Tt]he server\b/;
let buildVerified = false;
export function verifyCaptureBuild() {
  if (buildVerified) return;
  const receipt = `${OUT}/BUILD.txt`;
  if (!existsSync(receipt)) throw new Error(`capture build receipt missing: ${receipt}`);
  const sourceSha = execSync(
    'git log -1 --format=%H -- apps/web/src mobile/lib apps/api/src packages',
    {
      encoding: 'utf8',
    },
  ).trim();
  const text = readFileSync(receipt, 'utf8');
  if (!text.includes(`source_sha: ${sourceSha}`) && !text.includes(`sha: ${sourceSha}`)) {
    throw new Error(`capture build receipt is for another product sha; expected ${sourceSha}`);
  }
  buildVerified = true;
}
export function recordCaptureScreen(name) {
  const receipt = `${OUT}/BUILD.txt`;
  if (!existsSync(receipt)) return;
  const lines = readFileSync(receipt, 'utf8').split('\n').filter(Boolean);
  const index = lines.findIndex((line) => line.startsWith('screens:'));
  const existing =
    index >= 0 ? lines[index].slice('screens:'.length).trim().split(',').filter(Boolean) : [];
  const screens = [...new Set([...existing, name])].sort();
  const line = `screens: ${screens.join(',')}`;
  if (index >= 0) lines[index] = line;
  else lines.push(line);
  writeFileSync(receipt, `${lines.join('\n')}\n`);
}

async function assertRenderedCopy(page, name, mode) {
  const text = await page
    .locator('body')
    .innerText()
    .catch(() => '');
  const match = DEVELOPER_COPY.exec(text);
  if (match) throw new Error(`${name}-${mode} renders developer copy: ${match[0]}`);
  const fixture = FIXTURE_COPY.exec(text);
  if (fixture) throw new Error(`${name}-${mode} renders proof fixture data: ${fixture[0]}`);
}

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
  verifyCaptureBuild();
  await assertRenderedCopy(page, name, mode);
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(350);
  await assertRenderedCopy(page, name, mode);
  await page.screenshot({ path: `${OUT}/${name}-${mode}.png`, fullPage: false });
}
export async function captureBoth(page, name) {
  await shot(page, name, 'light');
  await shot(page, name, 'dark');
  recordCaptureScreen(name);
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
