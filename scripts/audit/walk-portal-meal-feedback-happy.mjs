#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolveAuditConfig } from './config.mjs';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const { portalBaseUrl: base, apiBaseUrl: API, captureDir: OUT } = resolveAuditConfig();
mkdirSync(OUT, { recursive: true });
async function loginApi() {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  return login.data?.accessToken ?? login.data?.token;
}
async function api(path) {
  const token = await loginApi();
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } }).then(
    (r) => r.json(),
  );
  return res.data ?? res;
}
const comment = `Portal meal feedback ${Date.now().toString().slice(-8)}`;
let passed = 0,
  failed = 0,
  notes = [];
const check = (n, ok, d = '') => {
  if (ok) passed++;
  else {
    failed++;
    notes.push(`${n}: ${d}`);
  }
};
const browser = await chromium.launch({ headless: true });
const light = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const p = await light.newPage();
await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5200);
await p.mouse.click(360, 590);
await p.waitForTimeout(400);
await p.mouse.click(445, 542);
await p.waitForTimeout(6500);
await p.goto(`${base}/#/tenant/meals`);
await p.waitForTimeout(3500);
await p.mouse.move(450, 500);
await p.mouse.wheel(0, 750);
await p.waitForTimeout(800);
await p.mouse.click(450, 663);
await p.keyboard.type(comment, { delay: 8 });
await p.mouse.click(450, 721);
await p.waitForTimeout(4200);
await p.screenshot({ path: `${OUT}/portal-tenant-meals-create-success-light.png`, fullPage: true });
const today = new Date().toISOString().slice(0, 10);
const rows = await api('meals/feedback/my');
const row = (Array.isArray(rows) ? rows : []).find(
  (x) => String(x.date ?? '').startsWith(today) && String(x.mealType) === 'lunch',
);
check('meal-feedback-server-truth', !!row, today);
if (row)
  check(
    'meal-feedback-comment-server-truth',
    String(row.comment ?? '') === comment,
    String(row.comment),
  );
const state = await light.storageState();
await light.close();
const dark = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'dark',
  storageState: state,
});
const d = await dark.newPage();
await d.goto(`${base}/#/tenant/meals`);
await d.waitForTimeout(3500);
await d.mouse.move(450, 500);
await d.mouse.wheel(0, 750);
await d.waitForTimeout(800);
await d.screenshot({ path: `${OUT}/portal-tenant-meals-create-success-dark.png`, fullPage: true });
check('meals-dark-url', d.url().includes('#/tenant/meals'), d.url());
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalMealFeedbackHappyWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
