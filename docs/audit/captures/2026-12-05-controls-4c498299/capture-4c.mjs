/* Capture the control surfaces of commit 4c498299 in light and dark.
 *
 * Method (the proven one, from 20261205-0459-e4978851-darkfix and
 * -0546-e4978851-darkfix2): the app's /app-config RESPONSE is intercepted
 * before the app loads and ONLY theme.mode is rewritten to the frame's mode;
 * preset, brandColor and fonts stay exactly as the server sent them. Both
 * halves of a pair share one browser run, one seed, one logged-in session and
 * one viewport.
 *
 * data-mode is read from <html> immediately BEFORE the shutter and again AFTER
 * it; a mismatch refuses the frame and the partial file is deleted.
 *
 * Runs ON <BUILD_BOX> inside ~/work/cert4c. Nothing here touches the Mac.
 * Env: REPO, WEB, OUT, SCREENS (comma list), API.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync, unlinkSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const REPO = process.env.REPO ?? '<BOX_HOME>/work/cert4c';
const { chromium } = createRequire(`${REPO}/apps/web/package.json`)('@playwright/test');
const WEB = process.env.WEB ?? 'http://127.0.0.1:3001';
const OUT = process.env.OUT;
const SHA = '4c4982995fd0e3ece59f06950b2d7f3dc168f771';
if (!OUT) throw new Error('OUT required');
mkdirSync(OUT, { recursive: true });

const ADMIN_EMAIL = 'admin@tenet.local';
const ADMIN_PASSWORD = 'LocalCapture!2345';
const VIEWPORT = { width: 1440, height: 900 };
const MODES = ['light', 'dark'];

const frames = [];
const problems = [];
const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── shared navigation helpers ─────────────────────────────────────────── */

async function goto(page, url) {
  // Trap 2: a cold deep link can bounce to /login on the auth-hydration race.
  // One retry, and the URL is reported so a bounce can never pass silently.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    await page.goto(`${WEB}${url}`, { waitUntil: 'networkidle', timeout: 120000 });
    if (!page.url().includes('/login')) return;
    console.log(`bounced to /login on ${url} (attempt ${attempt})`);
    await page.waitForTimeout(700);
  }
  throw new Error(`deep link ${url} kept bouncing to /login`);
}

/** The first row's Edit action on a list page; yesterday as the fallback date. */
async function openFirstEdit(page, listUrl) {
  const tried = [];
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  for (const url of [listUrl, `${listUrl}?date=${yesterday}`, `${listUrl}?from=${yesterday}`]) {
    await goto(page, url);
    const edit = page.locator('button[aria-label="Edit"]:visible');
    try {
      await edit.first().waitFor({ timeout: 20000 });
    } catch {
      tried.push(`${url}: no visible Edit action`);
      continue;
    }
    await edit.first().click();
    try {
      await page.waitForURL(/\/[a-f0-9]{24}\/edit/, { timeout: 30000 });
    } catch {
      tried.push(`${url}: click did not open an edit form (${page.url()})`);
      continue;
    }
    await page.waitForLoadState('networkidle');
    return page.url().replace(WEB, '');
  }
  throw new Error(`no editable row: ${tried.join('; ')}`);
}

async function openVisitorEdit(page, labelText) {
  await goto(page, '/visitors');
  if (labelText) {
    const named = page.locator('a[href^="/visitors/"]:visible', {
      hasText: new RegExp(labelText, 'i'),
    });
    if (await named.count()) {
      await named.first().click();
      await page.waitForURL(/\/visitors\/[a-f0-9]{24}$/, { timeout: 30000 });
      await goto(page, `${page.url().replace(WEB, '')}/edit`);
      return page.url().replace(WEB, '');
    }
  }
  let detail = null;
  for (let attempt = 1; attempt <= 3 && !detail; attempt += 1) {
    await goto(page, '/visitors');
    try {
      await page.waitForSelector('a[href^="/visitors/"]', { timeout: 25000 });
    } catch {
      console.log(`visitors list had no rows on attempt ${attempt}`);
    }
    const links = page.locator('a[href^="/visitors/"]');
    const n = await links.count();
    for (let i = 0; i < n; i += 1) {
      const h = await links.nth(i).getAttribute('href');
      if (h && /^\/visitors\/[a-f0-9]{24}$/.test(h)) {
        detail = h;
        break;
      }
    }
    if (!detail) await page.waitForTimeout(1500);
  }
  if (!detail) throw new Error('no visitor detail link on /visitors after 3 attempts');
  await goto(page, `${detail}/edit`);
  return `${detail}/edit`;
}

async function openRecordPaymentModal(page) {
  await goto(page, '/invoices');
  await page.waitForSelector('a[href^="/invoices/"]:visible', { timeout: 40000 });
  const links = page.locator('a[href^="/invoices/"]:visible');
  const n = await links.count();
  const hrefs = [];
  for (let i = 0; i < n; i += 1) {
    const h = await links.nth(i).getAttribute('href');
    if (h && /^\/invoices\/[a-f0-9]{24}$/.test(h) && !hrefs.includes(h)) hrefs.push(h);
  }
  if (!hrefs.length) throw new Error('no invoice detail link on /invoices');
  const tried = [];
  for (const h of hrefs.slice(0, 8)) {
    await goto(page, h);
    const rec = page.locator('button:has-text("Record Payment"):visible');
    if ((await rec.count()) === 0) {
      tried.push(`${h}: not collectible`);
      continue;
    }
    await rec.first().click();
    await page.waitForSelector('[role="dialog"][aria-label="Record Payment"]', { timeout: 30000 });
    await page.waitForSelector('button[aria-label="Payment Date & Time"]', { timeout: 30000 });
    await page.waitForTimeout(500);
    return h;
  }
  throw new Error(`no collectible invoice: ${tried.join('; ')}`);
}

/* The notice toast: Notices, open "Welcome to Sunrise PG", Copy Text. */
async function noticeCopy(page) {
  await goto(page, '/notices');
  await page.waitForSelector('tbody tr', { timeout: 30000 });
  // the notices list is a table; the row's own actions are View / Edit / Archive
  const row = page.locator('tbody tr', { hasText: /Welcome to Sunrise PG/i });
  if ((await row.count()) === 0) throw new Error('no "Welcome to Sunrise PG" row on /notices');
  await row.first().locator('button[aria-label="View"]').first().click();
  await page.waitForURL(/\/notices\/[a-f0-9]{24}$/, { timeout: 30000 });
  await page.waitForLoadState('networkidle');
  const copy = page.locator('button:has-text("Copy Text"):visible');
  await copy.first().waitFor({ timeout: 30000 });
  const url = page.url().replace(WEB, '');
  await copy.first().click();
  return url;
}

/* The error toast: a resident's Documents card, a 6 MB file the office rejects. */
async function tenantOversizeUpload(page) {
  await goto(page, '/tenants');
  // the list renders a card layout and a table layout; the card copy is hidden
  await page.waitForSelector('a[href^="/tenants/"]:visible', { timeout: 30000 });
  const neha = page.locator('a[href^="/tenants/"]:visible', { hasText: /Neha Gupta/i });
  const link = (await neha.count())
    ? neha.first()
    : page.locator('a[href^="/tenants/"]:visible').first();
  await link.click();
  await page.waitForURL(/\/tenants\/[a-f0-9]{24}$/, { timeout: 30000 });
  await page.waitForLoadState('networkidle');
  const url = page.url().replace(WEB, '');
  const input = page.locator('input[type="file"]').first();
  await input.waitFor({ state: 'attached', timeout: 30000 });
  await input.setInputFiles({
    name: 'resident-id-scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(6 * 1024 * 1024, 0x20),
  });
  return url;
}

/* ── the surfaces ──────────────────────────────────────────────────────── */

const SCREENS = [
  {
    name: 'attendance-new',
    run: async (page) => {
      await goto(page, '/attendance/new');
      return '/attendance/new';
    },
  },
  {
    name: 'attendance-new-open',
    run: async (page) => {
      await goto(page, '/attendance/new');
      const clocks = page.locator('button[aria-label="Common times"]');
      await clocks.last().waitFor({ timeout: 30000 });
      await clocks.last().click();
      await page.waitForTimeout(300);
      return '/attendance/new';
    },
  },
  {
    name: 'laundry-new',
    run: async (page) => {
      await goto(page, '/laundry/new');
      return '/laundry/new';
    },
  },
  {
    name: 'laundry-edit',
    run: async (page) => openFirstEdit(page, '/laundry'),
  },
  {
    name: 'payments-new',
    run: async (page) => {
      await goto(page, '/payments/new');
      return '/payments/new';
    },
  },
  {
    name: 'record-payment-modal',
    run: async (page) => openRecordPaymentModal(page),
  },
  {
    name: 'visitors-edit',
    run: async (page) => openVisitorEdit(page, 'Kabir Malhotra'),
  },
  {
    name: 'visitors-edit-open',
    run: async (page) => {
      const url = await openVisitorEdit(page, 'Kabir Malhotra');
      const trigger = page.locator('button[aria-label="Expected arrival"]');
      await trigger.first().waitFor({ timeout: 30000 });
      await trigger.first().click();
      await page.waitForSelector('button:has-text("Done")', { timeout: 20000 });
      await page.waitForTimeout(350);
      return url;
    },
  },
  {
    name: 'attendance-edit',
    run: async (page) => openFirstEdit(page, '/attendance'),
  },
  {
    name: 'toast-success',
    run: async (page) => {
      const url = await noticeCopy(page);
      await page
        .locator('li.pg-toast', { hasText: 'Notice copied to clipboard' })
        .first()
        .waitFor({ timeout: 10000 });
      return url;
    },
    shotDelay: 300,
  },
  {
    name: 'toast-error',
    run: async (page) => {
      const url = await tenantOversizeUpload(page);
      await page
        .locator('li.pg-toast', { hasText: 'File too large' })
        .first()
        .waitFor({ timeout: 15000 });
      return url;
    },
    shotDelay: 300,
  },
  {
    name: 'toast-reduced-motion-shown',
    run: async (page) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const url = await noticeCopy(page);
      await page
        .locator('li.pg-toast', { hasText: 'Notice copied to clipboard' })
        .first()
        .waitFor({ timeout: 10000 });
      return url;
    },
    shotDelay: 80,
    after: async (page) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    },
  },
  {
    name: 'toast-reduced-motion-cleared',
    run: async (page) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const url = await noticeCopy(page);
      const card = page.locator('li.pg-toast', { hasText: 'Notice copied to clipboard' }).first();
      await card.waitFor({ timeout: 10000 });
      await card.waitFor({ state: 'detached', timeout: 20000 });
      return url;
    },
    shotDelay: 150,
    after: async (page) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    },
  },
  {
    name: 'select-open',
    run: async (page) => {
      await goto(page, '/tenants/new');
      const trigger = page
        .locator('button[role="combobox"]:visible')
        .filter({ hasText: 'Select relation' })
        .first();
      await trigger.waitFor({ timeout: 30000 });
      await trigger.click();
      await page.waitForSelector('[role="listbox"]', { timeout: 15000 });
      await page.waitForTimeout(300);
      return '/tenants/new';
    },
  },
  {
    name: 'select-picked',
    run: async (page) => {
      await goto(page, '/tenants/new');
      const trigger = page
        .locator('button[role="combobox"]:visible')
        .filter({ hasText: 'Select relation' })
        .first();
      await trigger.waitFor({ timeout: 30000 });
      await trigger.click();
      const option = page.locator('[role="option"]').filter({ hasText: 'Friend' });
      await option.first().waitFor({ timeout: 15000 });
      await option.first().click();
      await page.waitForTimeout(400);
      return '/tenants/new';
    },
  },
  {
    name: 'searchable-select-filtered',
    run: async (page) => {
      await goto(page, '/payments/new');
      // SearchableSelect's trigger carries aria-haspopup="listbox" but no role="combobox"
      const trigger = page
        .locator('button[aria-haspopup="listbox"]')
        .filter({ hasText: /Search tenant/i })
        .first();
      await trigger.waitFor({ timeout: 30000 });
      await trigger.click();
      const search = page.locator('input[aria-label="Search options"]');
      await search.waitFor({ timeout: 15000 });
      await search.fill('a');
      await page.waitForTimeout(400);
      return '/payments/new';
    },
  },
  {
    name: 'datepicker-calendar',
    run: async (page) => {
      await goto(page, '/leaves/new');
      const trigger = page.locator('button[aria-label="From date"]');
      await trigger.first().waitFor({ timeout: 30000 });
      await trigger.first().click();
      await page.waitForSelector('button[aria-label="Next month"]', { timeout: 15000 });
      await page.waitForTimeout(300);
      return '/leaves/new';
    },
  },
  {
    name: 'datepicker-month-changed',
    run: async (page) => {
      await goto(page, '/leaves/new');
      const trigger = page.locator('button[aria-label="From date"]');
      await trigger.first().waitFor({ timeout: 30000 });
      await trigger.first().click();
      await page.waitForSelector('button[aria-label="Next month"]', { timeout: 15000 });
      await page.locator('button[aria-label="Next month"]').first().click();
      await page.waitForTimeout(400);
      return '/leaves/new';
    },
  },
];

const wanted = (process.env.SCREENS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const list = wanted.length ? SCREENS.filter((s) => wanted.includes(s.name)) : SCREENS;

/* ── browser ───────────────────────────────────────────────────────────── */

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
});

// Trap 2 handled once for the whole run: a real form login, then the saved
// storageState is given to both mode contexts.
const setupCtx = await browser.newContext({
  viewport: VIEWPORT,
  timezoneId: 'Asia/Kolkata',
  locale: 'en-IN',
  // the notice's Copy Text really writes the clipboard; without the grant the
  // promise rejects and the success toast never fires (proved by probe)
  permissions: ['clipboard-read', 'clipboard-write'],
});
const setupPage = await setupCtx.newPage();
let storageState;
for (let attempt = 1; attempt <= 4; attempt += 1) {
  if (setupPage.url().includes('/dashboard')) break;
  await setupPage.goto(`${WEB}/login`, { waitUntil: 'networkidle', timeout: 180000 });
  await setupPage.waitForTimeout(900);
  await setupPage.fill('input#email', ADMIN_EMAIL);
  await setupPage.fill('input#password', ADMIN_PASSWORD);
  await setupPage.click('button[type="submit"]');
  try {
    await setupPage.waitForURL(/dashboard/, { timeout: 30000 });
  } catch {
    console.log(`login attempt ${attempt} did not reach dashboard: ${setupPage.url()}`);
  }
}
if (!setupPage.url().includes('/dashboard')) throw new Error(`login failed; ${setupPage.url()}`);
storageState = await setupCtx.storageState();
console.log(`login ok -> ${new URL(setupPage.url()).pathname}`);
await setupCtx.close();

/** One frame: mode wait, read before, shutter, read after. */
async function shoot(page, mode, name, url, shotDelay) {
  const file = `${OUT}/${name}-${mode}.png`;
  // the app applies the intercepted theme a tick after the fetch resolves
  await page.waitForFunction(
    (m) => document.documentElement.getAttribute('data-mode') === m,
    mode,
    { timeout: 25000 },
  );
  await page.waitForTimeout(shotDelay ?? 400);
  const seen = await page.evaluate(() => ({
    dataMode: document.documentElement.getAttribute('data-mode'),
    dataTheme: document.documentElement.getAttribute('data-theme'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
  }));
  if (seen.dataMode !== mode)
    throw new Error(`dataMode was "${seen.dataMode}" but the frame is ${mode}`);
  await page.screenshot({ path: file, caret: 'hide', animations: 'disabled' });
  const after = await page.evaluate(() => document.documentElement.getAttribute('data-mode'));
  if (after !== mode) {
    try {
      unlinkSync(file);
    } catch {}
    throw new Error(`dataMode changed to "${after}" during the shot`);
  }
  const rec = {
    file: `${name}-${mode}.png`,
    surface: name,
    mode,
    modeBefore: seen.dataMode,
    modeAfter: after,
    url,
    viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
    dataTheme: seen.dataTheme,
    bodyBg: seen.bodyBg,
    bytes: readFileSync(file).length,
    sha256: sha256(file),
  };
  frames.push(rec);
  console.log('FRAME', JSON.stringify(rec));
}

for (const mode of MODES) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    permissions: ['clipboard-read', 'clipboard-write'],
    storageState,
  });
  const page = await ctx.newPage();

  // The stub. Only theme.mode changes; everything else is the server's.
  await page.route('**/app-config**', async (route) => {
    try {
      const res = await route.fetch();
      const body = await res.json();
      const data = body.data ?? {};
      const theme = data.theme ?? { preset: 'clay' };
      body.data = { ...data, theme: { ...theme, mode } };
      await route.fulfill({ response: res, json: body });
    } catch (err) {
      problems.push({ mode, where: 'route-stub', error: String(err) });
      await route.continue();
    }
  });

  // A first page load so the session cookie is warmed before the deep links.
  await goto(page, '/dashboard');
  console.log(`[${mode}] ready at ${page.url()}`);

  for (const screen of list) {
    try {
      const url = await screen.run(page);
      await shoot(page, mode, screen.name, url, screen.shotDelay);
      if (screen.after) await screen.after(page);
    } catch (err) {
      problems.push({ surface: screen.name, mode, error: String(err).slice(0, 400) });
      console.log(`PROBLEM ${screen.name} ${mode}: ${String(err).slice(0, 400)}`);
      try {
        mkdirSync(`${OUT}/_debug`, { recursive: true });
        await page.screenshot({
          path: `${OUT}/_debug/failed-${screen.name}-${mode}.png`,
          caret: 'hide',
        });
      } catch {}
      try {
        if (screen.after) await screen.after(page);
      } catch {}
    }
  }
  await ctx.close();
}

await browser.close();

// A partial re-run (a few surfaces named on the command line) must not drop the
// frames an earlier run already proved, so the record is merged by surface.
let prior = { frames: [], problems: [] };
try {
  prior = JSON.parse(readFileSync(`${OUT}/results.json`, 'utf8'));
} catch {}
const ran = new Set(list.map((s) => s.name));
const mergedFrames = [...(prior.frames ?? []).filter((f) => !ran.has(f.surface)), ...frames].sort(
  (a, b) => a.surface.localeCompare(b.surface) || a.mode.localeCompare(b.mode),
);
const mergedProblems = [
  ...(prior.problems ?? []).filter((p) => p.surface && !ran.has(p.surface)),
  ...problems,
];

const meta = {
  sha: SHA,
  app: WEB,
  api: process.env.API ?? 'http://localhost:8002/api/v1',
  viewport: `${VIEWPORT.width}x${VIEWPORT.height}`,
  method:
    'app-config response intercepted; only theme.mode rewritten to the frame mode (preset/brandColor/fonts left as the server sent them); data-mode read before and after every shutter',
  capturedAt: new Date().toISOString(),
  frames: mergedFrames,
  problems: mergedProblems,
};
writeFileSync(`${OUT}/results.json`, `${JSON.stringify(meta, null, 2)}\n`);
console.log(`DONE frames=${frames.length} problems=${problems.length}`);
process.exit(problems.length === 0 ? 0 : 2);
