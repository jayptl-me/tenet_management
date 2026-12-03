#!/usr/bin/env node
/* Focused light/dark captures for the admin readability repair batch. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3001';
const SHA = process.env.CAPTURE_SHA;
if (!SHA) throw new Error('CAPTURE_SHA is required');
const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-03-admin-readability';
mkdirSync(OUT, { recursive: true });
writeFileSync(
  `${OUT}/BUILD.txt`,
  [
    `sha: ${SHA}`,
    `source_sha: ${SHA}`,
    `built_at: ${new Date().toISOString()}`,
    'surface: admin',
    `admin_command: exact ${SHA} clean clone, bun run start on port 3001`,
    'portal_command: not run; tenant surface is not claimed by this admin-only batch',
    'screens:',
    '',
  ].join('\n'),
);

function record(name) {
  const file = `${OUT}/BUILD.txt`;
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const i = lines.findIndex((line) => line.startsWith('screens:'));
  const existing =
    i >= 0 ? lines[i].slice('screens:'.length).trim().split(',').filter(Boolean) : [];
  const screens = [...new Set([...existing, name])].sort();
  lines[i] = `screens: ${screens.join(',')}`;
  writeFileSync(file, `${lines.join('\n')}\n`);
}

async function login() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@pgmanagement.local', password: 'Admin@123456' }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`admin login HTTP ${res.status}`);
  return body.data;
}

async function firstRoomId(auth) {
  const res = await fetch(`${API}/rooms?limit=1`, {
    headers: { authorization: `Bearer ${auth.accessToken}` },
  });
  const body = await res.json().catch(() => ({}));
  const id = body?.data?.[0]?._id ?? body?.data?.[0]?.id;
  if (!res.ok || !id) throw new Error(`room lookup HTTP ${res.status}`);
  return id;
}

async function shot(page, name, mode) {
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/${name}-${mode}.png`, fullPage: false });
}

const auth = await login();
const roomId = await firstRoomId(auth);
const routes = [
  ['batch-admin-readability-nav-dashboard', '/dashboard'],
  ['batch-admin-readability-room-detail', `/rooms/${roomId}`],
  ['batch-admin-readability-new-complaint', '/complaints/new'],
];
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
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
  const page = await context.newPage();
  for (const [name, route] of routes) {
    await page.goto(`${WEB}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3500);
    await shot(page, name, 'light');
    await shot(page, name, 'dark');
    record(name);
    console.log(`captured ${name}`);
  }
  console.log(JSON.stringify({ screens: routes.length, images: routes.length * 2, roomId }));
} finally {
  await browser.close();
}
