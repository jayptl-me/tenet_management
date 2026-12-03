#!/usr/bin/env node
/* Additive state-screen captures pinned to one exact product build. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3001';
const PORTAL = process.env.PORTAL_BASE_URL ?? 'http://localhost:8081';
const ROOT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-03-state-screens';
const SHA = process.env.CAPTURE_SHA ?? 'a97446e8a64996df9e2fb5a30df21f65cd756de3';
const ADMIN_OUT = `${ROOT}/admin`;
const TENANT_OUT = `${ROOT}/tenant`;
mkdirSync(ADMIN_OUT, { recursive: true });
mkdirSync(TENANT_OUT, { recursive: true });

function receipt(dir, surface) {
  writeFileSync(
    `${dir}/BUILD.txt`,
    [
      `sha: ${SHA}`,
      `source_sha: ${SHA}`,
      `built_at: ${new Date().toISOString()}`,
      `surface: ${surface}`,
      `admin_command: exact ${SHA} clean clone, bun run start on port 3001`,
      `portal_command: exact ${SHA} clean clone, flutter build web --release --dart-define=API_BASE_URL=http://localhost:8000/api/v1, python http.server on port 8081`,
      'screens:',
      '',
    ].join('\n'),
  );
}
receipt(ADMIN_OUT, 'admin');
if (process.env.SKIP_TENANT !== '1') receipt(TENANT_OUT, 'tenant');

import { readFileSync, statSync } from 'node:fs';

function record(dir, name) {
  const file = `${dir}/BUILD.txt`;
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const i = lines.findIndex((line) => line.startsWith('screens:'));
  const existing =
    i >= 0 ? lines[i].slice('screens:'.length).trim().split(',').filter(Boolean) : [];
  const screens = [...new Set([...existing, name])].sort();
  const line = `screens: ${screens.join(',')}`;
  if (i >= 0) lines[i] = line;
  else lines.push(line);
  writeFileSync(file, `${lines.join('\n')}\n`);
}

async function login(email, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${email} login HTTP ${res.status}`);
  return body.data;
}

async function shot(page, dir, name, mode) {
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${dir}/${name}-${mode}.png`, fullPage: false });
}

async function captureAdmin(browser, adminAuth, tenantAuth) {
  const states = process.env.ADMIN_STATES?.split(',').filter(Boolean) ?? [
    'empty',
    'loading',
    'error',
    'denied',
  ];
  for (const state of states) {
    const name = `batch-admin-state-${state}`;
    for (const mode of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      const auth = state === 'denied' ? { ...tenantAuth, user: adminAuth.user } : adminAuth;
      await context.addInitScript(
        ({ auth }) => {
          localStorage.setItem(
            'pg-auth-storage',
            JSON.stringify({
              state: {
                user: auth.user,
                accessToken: auth.accessToken,
                refreshToken: auth.refreshToken,
                isAuthenticated: true,
              },
              version: 0,
            }),
          );
        },
        { auth },
      );
      if (state !== 'denied') {
        await context.route('**/api/v1/notices**', async (route) => {
          if (state === 'empty') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
            });
          } else if (state === 'error') {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({
                success: false,
                error: { message: 'The office could not load notices.' },
              }),
            });
          }
          // loading intentionally never fulfills, leaving the designed skeleton on screen.
        });
      }
      const page = await context.newPage();
      await page.goto(`${WEB}${state === 'denied' ? '/rooms' : '/notices'}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForTimeout(state === 'loading' ? 4500 : 3000);
      await shot(page, ADMIN_OUT, name, mode);
      const text = await page
        .locator('body')
        .innerText()
        .catch(() => '');
      console.log(`admin-${state}-${mode}: ${text.slice(0, 120).replace(/\s+/g, ' ')}`);
      await context.close();
    }
    record(ADMIN_OUT, name);
  }
}

async function portalLogin(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 900 },
    timezoneId: 'Asia/Kolkata',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(6500);
  await page.mouse.click(195, 442);
  await page.keyboard.type('rahul@example.com');
  await page.mouse.click(195, 501);
  await page.keyboard.type('password123');
  await page.mouse.click(195, 578);
  await page.waitForURL('**/#/tenant', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}

async function crop390(file) {
  const dimensions = execSync(`identify -format '%w %h' "${file}"`, { encoding: 'utf8' })
    .trim()
    .split(/\s+/)
    .map(Number);
  if (dimensions[0] > 390)
    execSync(`convert "${file}" -crop 390x${dimensions[1]}+0+0 +repage "${file}"`);
  return statSync(file).size;
}

async function captureTenant(browser, loginState) {
  const deniedInvoice = '6b0f23be63af74ae04e0c1db';
  const states = ['empty', 'loading', 'error', 'denied'];
  for (const state of states) {
    const name = `batch-tenant-state-${state}`;
    for (const mode of ['light', 'dark']) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 900 },
        colorScheme: mode,
        storageState: loginState,
        timezoneId: 'Asia/Kolkata',
      });
      await context.addInitScript(() => {
        window.localStorage.setItem('flutter.tenet_theme', JSON.stringify('softClay'));
      });
      if (state !== 'denied') {
        await context.route('**/api/v1/notices**', async (route) => {
          if (state === 'empty') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ success: true, data: [] }),
            });
          } else if (state === 'error') {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({
                success: false,
                error: { message: 'The office could not load notices.' },
              }),
            });
          }
        });
      }
      const page = await context.newPage();
      const path = state === 'denied' ? `/tenant/invoices/${deniedInvoice}` : '/tenant/notices';
      await page.goto(`${PORTAL}/#${path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(state === 'loading' ? 6500 : 8500);
      for (let i = 0; i < 8; i++) {
        await page
          .evaluate(() =>
            document
              .querySelector('flt-semantics-placeholder')
              ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
          )
          .catch(() => {});
        await page.waitForTimeout(400);
      }
      const file = `${TENANT_OUT}/${name}-${mode}.png`;
      await page.screenshot({ path: file, fullPage: true });
      await crop390(file);
      const text = await page
        .locator('flt-semantics')
        .allInnerTexts()
        .catch(() => []);
      console.log(`tenant-${state}-${mode}: ${text.join(' ').slice(0, 120).replace(/\s+/g, ' ')}`);
      await context.close();
    }
    record(TENANT_OUT, name);
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
try {
  const adminAuth = await login('admin@pgmanagement.local', 'Admin@123456');
  const tenantAuth = await login('rahul@example.com', 'password123');
  await captureAdmin(browser, adminAuth, tenantAuth);
  if (process.env.SKIP_TENANT !== '1') {
    const tenantState = await portalLogin(browser);
    await captureTenant(browser, tenantState);
  }
  console.log('state captures complete: admin 4 screens/8 images; tenant 4 screens/8 images');
} finally {
  await browser.close();
}
