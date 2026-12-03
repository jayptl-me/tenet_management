import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const phase = process.env.PHASE;
const out = `/home/ubuntu/.agents/artifacts/tenet-pg-management/2026-12-03/theme-contrast-${phase}`;
mkdirSync(out, { recursive: true });
const api = 'http://localhost:8000/api/v1';
const loginRes = await fetch(`${api}/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@pgmanagement.local', password: process.env.TENET_CAPTURE_ADMIN_PASSWORD }),
});
const login = (await loginRes.json()).data;
const tenantsRes = await fetch(`${api}/tenants?limit=1`, { headers: { authorization: `Bearer ${login.accessToken}` } });
const tenantsBody = await tenantsRes.json();
const rows = Array.isArray(tenantsBody.data) ? tenantsBody.data : tenantsBody.data?.items ?? tenantsBody.data?.rows ?? [];
const tenantId = rows[0]?._id ?? rows[0]?.id;
if (!tenantId) throw new Error('no tenant row');
const auth = { state: { user: login.user, accessToken: login.accessToken, refreshToken: login.refreshToken, isAuthenticated: true }, version: 0 };
const browser = await chromium.launch({ headless: true });
const results=[];
for (const mode of ['light','dark']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(({auth,mode}) => {
    localStorage.setItem('pg-auth-storage', JSON.stringify(auth));
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'brutalist', mode }));
  }, {auth,mode});
  const page = await context.newPage();
  await page.route('**/api/v1/app-config**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ success: true, data: { theme: { preset: 'brutalist', mode } } }),
  }));
  for (const [name,path] of [['admin-leaves', '/leaves'], ['admin-tenants-detail', `/tenants/${tenantId}`]]) {
    await page.goto(`http://localhost:3012${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    const file = `${out}/${name}-1440-${mode}.png`;
    await page.screenshot({ path: file, fullPage: false });
    results.push(file);
  }
  await context.close();
}
await browser.close();
console.log(JSON.stringify({tenantId,results},null,2));
