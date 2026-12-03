import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
export const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
export const PORTAL = process.env.PORTAL_BASE_URL ?? 'http://localhost:8080';
export const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
export const PORTAL_VIEWPORT_WIDTH = Number(process.env.PORTAL_CAPTURE_WIDTH ?? 900);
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

export function portalResult() {
  return { attempted: true, passed: 0, failed: 0, notes: [] };
}
export function check(result, name, ok, notes = '') {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
}
export async function portalLoginState(browser) {
  const context = await browser.newContext({
    viewport: { width: PORTAL_VIEWPORT_WIDTH, height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(PORTAL_VIEWPORT_WIDTH / 2, 442);
  await page.keyboard.type('rahul@example.com');
  await page.mouse.click(PORTAL_VIEWPORT_WIDTH / 2, 501);
  await page.keyboard.type('password123');
  await page.mouse.click(PORTAL_VIEWPORT_WIDTH / 2, 578);
  await page.waitForURL('**/#/tenant', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}
export async function openPortal(browser, state, mode, path, setup) {
  const context = await browser.newContext({
    viewport: { width: PORTAL_VIEWPORT_WIDTH, height: 900 },
    colorScheme: mode,
    storageState: state,
    permissions: ['geolocation'],
    geolocation: { latitude: 28.6139, longitude: 77.209 },
    timezoneId: 'Asia/Kolkata',
  });
  await context.addInitScript(() => {
    window.localStorage.setItem('flutter.tenet_theme', JSON.stringify('softClay'));
  });
  if (setup) await setup(context);
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  for (let i = 0; i < 18; i++) {
    await page
      .evaluate(() =>
        document
          .querySelector('flt-semantics-placeholder')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      )
      .catch(() => {});
    await page.waitForTimeout(650);
    if ((await page.locator('flt-semantics[role="button"]').count()) > 1) break;
  }
  await page.waitForTimeout(2200);
  return { context, page };
}
export async function semantics(page) {
  return (
    await page
      .locator('flt-semantics')
      .evaluateAll((xs) => {
        const out = [];
        for (const x of xs) {
          const label = (x.getAttribute('aria-label') || '').trim();
          if (label) out.push(label);
          if (!x.querySelector('flt-semantics')) {
            const text = (x.textContent || '').trim();
            if (text && text !== label) out.push(text);
          }
        }
        return [...new Set(out)];
      })
      .catch(() => [])
  ).join('\n');
}
export async function capturePortal(page, name, mode) {
  verifyCaptureBuild();
  const rendered = await semantics(page);
  const match = DEVELOPER_COPY.exec(rendered);
  if (match) throw new Error(`${name}-${mode} renders developer copy: ${match[0]}`);
  const fixture = FIXTURE_COPY.exec(rendered);
  if (fixture) throw new Error(`${name}-${mode} renders proof fixture data: ${fixture[0]}`);
  const file = `${OUT}/${name}-${mode}.png`;
  await page.screenshot({ path: file, fullPage: true });
  const dimensions = execSync(`identify -format '%w %h' "${file}"`, { encoding: 'utf8' })
    .trim()
    .split(/\s+/)
    .map(Number);
  if (dimensions[0] > PORTAL_VIEWPORT_WIDTH) {
    execSync(
      `convert "${file}" -crop ${PORTAL_VIEWPORT_WIDTH}x${dimensions[1]}+0+0 +repage "${file}"`,
    );
  }
  return statSync(file).size;
}
export async function captureBothModes(browser, state, path, name, setup, beforeCapture) {
  const out = {};
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openPortal(browser, state, mode, path, setup);
    if (beforeCapture) await beforeCapture(page, mode);
    out[mode] = await capturePortal(page, name, mode);
    out[`${mode}Text`] = await semantics(page);
    await context.close();
  }
  recordCaptureScreen(name);
  return out;
}
export async function finishPortal(browser, result, key) {
  console.log(JSON.stringify({ ok: result.failed === 0, [key]: result }, null, 2));
  await browser.close();
  if (result.failed) process.exit(1);
}
