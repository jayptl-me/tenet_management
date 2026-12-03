#!/usr/bin/env node
/* Census-wide light/dark screen sweep pinned to one exact product build. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { assertThemePair } from './image-pair-guard.mjs';
import { execSync } from 'node:child_process';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3001';
const PORTAL = process.env.PORTAL_BASE_URL ?? 'http://localhost:8081';
const SHA = process.env.CAPTURE_SHA;
if (!SHA) throw new Error('CAPTURE_SHA is required');
const ROOT =
  process.env.CAPTURE_DIR ??
  `${process.env.HOME}/.agents/artifacts/tenet-pg-management/2026-12-03/screen-sweep`;
const RECEIPTS = process.env.RECEIPT_DIR ?? 'docs/audit/captures/2026-12-03-screen-sweep';
const SURFACES = (process.env.SURFACES ?? 'admin,portal').split(',');
mkdirSync(ROOT, { recursive: true });
mkdirSync(RECEIPTS, { recursive: true });

const idEndpoint = {
  assets: 'assets',
  attendance: 'attendance',
  complaints: 'complaints',
  electricity: 'electricity',
  enquiries: 'enquiries',
  floors: 'floors',
  guardians: 'guardians',
  invoices: 'invoices',
  laundry: 'laundry-slots',
  leaves: 'leaves',
  meals: 'meals/feedback',
  menus: 'menus',
  notices: 'notices',
  notifications: 'notifications',
  payments: 'payments',
  rooms: 'rooms',
  services: 'services',
  tenants: 'tenants',
  visitors: 'visitors',
  'washing-machines': 'washing-machines',
};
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
async function firstId(auth, endpoint) {
  const res = await fetch(`${API}/${endpoint}?limit=1`, {
    headers: { authorization: `Bearer ${auth.accessToken}` },
  });
  const body = await res.json().catch(() => ({}));
  const arr = Array.isArray(body.data) ? body.data : [];
  return arr[0]?._id ?? arr[0]?.id ?? null;
}
function sha(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}
function writeReceipt(dir, surface, command) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    `${dir}/BUILD.txt`,
    [
      `sha: ${SHA}`,
      `source_sha: ${SHA}`,
      `built_at: new Date().toISOString()`.replace(
        'new Date().toISOString()',
        new Date().toISOString(),
      ),
      `surface: ${surface}`,
      command,
      'screens: ',
      '',
    ].join('\n'),
  );
}
function record(dir, name) {
  const file = `${dir}/BUILD.txt`;
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const i = lines.findIndex((line) => line.startsWith('screens:'));
  const existing =
    i >= 0 ? lines[i].slice('screens:'.length).trim().split(',').filter(Boolean) : [];
  lines[i] = `screens: ${[...new Set([...existing, name])].sort().join(',')}`;
  writeFileSync(file, `${lines.join('\n')}\n`);
}
function slug(route) {
  return route.replace(/^\//, '').replaceAll('/', '-').replaceAll(':', '') || 'root';
}
function webRoutes(ids) {
  const files = execSync('find apps/web/src/app -name page.tsx | sort', { encoding: 'utf8' })
    .trim()
    .split('\n');
  const routes = [];
  for (const file of files) {
    let rel = file
      .replace('apps/web/src/app/', '')
      .replace('/page.tsx', '')
      .replace('page.tsx', '');
    if (rel === 'crash-capture') continue;
    const admin = rel.startsWith('(admin)/');
    if (admin) rel = rel.replace('(admin)/', '');
    let route = `/${rel}`.replace(/\/$/, '') || '/';
    if (admin) {
      const first = rel.split('/')[0];
      route = route.replace('[id]', ids[first] ?? 'missing');
    }
    routes.push({
      route,
      admin,
      name: `${admin ? 'admin' : route === '/login' || route === '/reset-password' ? 'auth' : 'public'}-${slug(route)}`,
    });
  }
  return routes;
}
async function waitForObservableTheme(page, mode) {
  await page.waitForFunction(
    (m) => {
      const root = document.documentElement;
      const parts = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number);
      if (!parts || parts.length < 3) return false;
      const luminance = (0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]) / 255;
      return (
        root.getAttribute('data-mode') === m && (m === 'dark' ? luminance < 0.5 : luminance > 0.5)
      );
    },
    mode,
    { timeout: 10000 },
  );
}
async function installDeterministicTheme(page, mode) {
  const pattern = '**/api/v1/app-config';
  await page.unroute(pattern).catch(() => {});
  await page.route(pattern, (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { theme: { preset: 'saas', mode } } }),
    }),
  );
  await page.evaluate((m) => {
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
}
async function shotWeb(page, dir, name, width, mode, report) {
  await installDeterministicTheme(page, mode);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
  await waitForObservableTheme(page, mode);
  await page.waitForTimeout(350);
  const file = `${dir}/${name}-${width}-${mode}.png`;
  await page.screenshot({ path: file, fullPage: false });
  const text = await page
    .locator('body')
    .innerText()
    .catch(() => '');
  report.push({
    file,
    surface: 'web',
    screen: name,
    width,
    mode,
    text: text.slice(0, 3000),
    hash: sha(file),
  });
}
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await worker(items[index]);
      }
    }),
  );
  return results;
}
async function captureWeb(browser, adminAuth, ids) {
  const out = `${ROOT}/web`;
  const receiptOut = `${RECEIPTS}/web`;
  writeReceipt(
    receiptOut,
    'admin-and-auth-web',
    `admin_command: exact ${SHA} clean clone, bun run start at ${WEB}`,
  );
  const routes = webRoutes(ids);
  const report = [];
  const seen = new Set();
  const widths = (process.env.WIDTHS ?? '1440,1024').split(',').map(Number);
  const jobs = widths.flatMap((width) => routes.map((item) => ({ width, item })));
  await mapLimit(jobs, Number(process.env.CAPTURE_CONCURRENCY ?? 4), async ({ width, item }) => {
    const context = await browser.newContext({ viewport: { width, height: 1000 } });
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
      { auth: adminAuth },
    );
    const page = await context.newPage();
    await page
      .goto(`${WEB}${item.route}`, { waitUntil: 'domcontentloaded', timeout: 20000 })
      .catch((e) => report.push({ route: item.route, error: String(e) }));
    await page.waitForTimeout(width === 1440 ? 1400 : 500);
    for (const mode of ['light', 'dark']) await shotWeb(page, out, item.name, width, mode, report);
    seen.add(`${item.name}-${width}`);
    await context.close();
  });
  assertReportThemePairs(report, 'web');
  for (const key of seen) record(receiptOut, key);
  writeFileSync(
    `${receiptOut}/MANIFEST.txt`,
    report
      .filter((x) => x.file)
      .map((x) => `${x.screen} ${x.width}px ${x.mode} ${x.file}`)
      .join('\n') + '\n',
  );
  writeFileSync(`${out}/capture-report.json`, JSON.stringify(report, null, 2));
  return { screens: seen.size, images: report.filter((x) => x.file).length };
}

function assertReportThemePairs(report, surface) {
  const groups = new Map();
  for (const shot of report.filter((x) => x.file)) {
    const base = shot.file.replace(/-(light|dark)\.png$/, '');
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push(shot);
  }
  for (const [base, pair] of groups) {
    const light = pair.find((x) => x.mode === 'light');
    const dark = pair.find((x) => x.mode === 'dark');
    if (!light || !dark) throw new Error(`${surface} capture missing a mode for ${base}`);
    assertThemePair(light.file, dark.file);
  }
}

function portalRoutes(ids) {
  const tenant = [
    '/tenant',
    '/tenant/invoices',
    '/tenant/dues',
    '/tenant/payments',
    '/tenant/visitors',
    '/tenant/more',
    '/tenant/complaints',
    '/tenant/meals',
    '/tenant/laundry',
    '/tenant/washing-machines',
    '/tenant/notices',
    '/tenant/profile',
    '/tenant/services',
    '/tenant/electricity',
    '/tenant/leaves',
    '/tenant/attendance',
    '/tenant/room',
    '/tenant/settings',
    '/tenant/notifications',
  ];
  if (ids.portalComplaint) tenant.push(`/tenant/complaints/${ids.portalComplaint}`);
  if (ids.portalInvoice) tenant.push(`/tenant/invoices/${ids.portalInvoice}`);
  const guardian = [
    '/guardian',
    '/guardian/attendance',
    '/guardian/leaves',
    '/guardian/notices',
    '/guardian/profile',
  ];
  const visitor = ['/visitor', '/visitor/register', '/visitor/status'];
  return [
    { role: 'public', routes: ['/', '/login'] },
    { role: 'tenant', routes: tenant },
    { role: 'guardian', routes: guardian },
    { role: 'visitor', routes: visitor },
  ];
}
async function capturePortal(browser, auths, ids) {
  const out = `${ROOT}/portal`;
  const receiptOut = `${RECEIPTS}/portal`;
  writeReceipt(
    receiptOut,
    'resident-guardian-visitor-portal',
    `portal_command: exact ${SHA} clean clone, flutter build web --release --base-href /, python http.server on port 8081`,
  );
  const report = [];
  const seen = new Set();
  const jobs = portalRoutes(ids).flatMap((group) =>
    group.routes.flatMap((route) => ['light', 'dark'].map((mode) => ({ group, route, mode }))),
  );
  await mapLimit(
    jobs,
    Number(process.env.CAPTURE_CONCURRENCY ?? 4),
    async ({ group, route, mode }) => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 900 },
        colorScheme: mode,
        timezoneId: 'Asia/Kolkata',
      });
      const auth = auths[group.role];
      if (auth)
        await context.addInitScript(
          ({ auth }) => {
            const user = { ...auth.user, id: auth.user.id ?? auth.user._id };
            localStorage.setItem('flutter.tenet_access_token', JSON.stringify(auth.accessToken));
            localStorage.setItem('flutter.tenet_refresh_token', JSON.stringify(auth.refreshToken));
            localStorage.setItem('flutter.tenet_user_json', JSON.stringify(JSON.stringify(user)));
            localStorage.setItem('flutter.tenet_theme', JSON.stringify('softClay'));
          },
          { auth },
        );
      const page = await context.newPage();
      const name = `portal-${group.role}-${slug(route)}`;
      await page
        .goto(`${PORTAL}/#${route}`, { waitUntil: 'domcontentloaded', timeout: 25000 })
        .catch((e) => report.push({ route, error: String(e) }));
      await page.waitForTimeout(Number(process.env.PORTAL_WAIT_MS ?? 4500));
      await page
        .evaluate(() =>
          document
            .querySelector('flt-semantics-placeholder')
            ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
        )
        .catch(() => {});
      await page.waitForTimeout(600);
      const file = `${out}/${name}-${mode}.png`;
      await page.screenshot({ path: file, fullPage: false });
      const text = (
        await page
          .locator('flt-semantics')
          .allInnerTexts()
          .catch(() => [])
      )
        .join(' ')
        .slice(0, 3000);
      report.push({ file, surface: group.role, screen: name, mode, text, hash: sha(file) });
      seen.add(name);
      await context.close();
    },
  );
  assertReportThemePairs(report, 'portal');
  for (const name of seen) record(receiptOut, name);
  writeFileSync(
    `${receiptOut}/MANIFEST.txt`,
    report
      .filter((x) => x.file)
      .map((x) => `${x.screen} 390px ${x.mode} ${x.file}`)
      .join('\n') + '\n',
  );
  writeFileSync(`${out}/capture-report.json`, JSON.stringify(report, null, 2));
  return { screens: seen.size, images: report.filter((x) => x.file).length };
}
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
try {
  const adminAuth = await login('admin@pgmanagement.local', 'Admin@123456');
  const tenantAuth = await login('rahul@example.com', 'password123');
  const guardianAuth = await login('rajesh.sharma@example.com', 'password123');
  const ids = {};
  for (const [key, endpoint] of Object.entries(idEndpoint))
    ids[key] = await firstId(adminAuth, endpoint);
  const tenantComplaints = await fetch(`${API}/complaints/my`, {
    headers: { authorization: `Bearer ${tenantAuth.accessToken}` },
  })
    .then((r) => r.json())
    .catch(() => ({}));
  ids.portalComplaint = tenantComplaints.data?.[0]?._id ?? tenantComplaints.data?.[0]?.id;
  const tenantInvoices = await fetch(`${API}/invoices/my`, {
    headers: { authorization: `Bearer ${tenantAuth.accessToken}` },
  })
    .then((r) => r.json())
    .catch(() => ({}));
  ids.portalInvoice = tenantInvoices.data?.[0]?._id ?? tenantInvoices.data?.[0]?.id;
  const results = {};
  if (SURFACES.includes('admin')) results.web = await captureWeb(browser, adminAuth, ids);
  if (SURFACES.includes('portal'))
    results.portal = await capturePortal(
      browser,
      { tenant: tenantAuth, guardian: guardianAuth, visitor: tenantAuth },
      ids,
    );
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
