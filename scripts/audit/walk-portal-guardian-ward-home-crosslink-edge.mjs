#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  openPortal,
  capturePortal,
  semantics,
  finishPortal,
  PORTAL,
} from './portal-edge-lib.mjs';

const result = portalResult();
const browser = await chromium.launch({ headless: true });

async function guardianLoginState() {
  const context = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(535, 590);
  await page.waitForTimeout(500);
  await page.mouse.click(445, 542);
  await page.waitForURL('**/#/guardian', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}

async function clickLabel(page, label) {
  const wanted = label.trim().toLowerCase();
  const box = await page.locator('flt-semantics').evaluateAll((xs, wantedText) => {
    const nodes = [...xs];
    let matches = nodes.filter(
      (x) =>
        (x.getAttribute('aria-label') || '').trim().toLowerCase() === wantedText ||
        (x.textContent || '').trim().toLowerCase() === wantedText,
    );
    if (!matches.length) {
      matches = nodes.filter((x) =>
        (x.textContent || '').trim().toLowerCase().startsWith(`${wantedText}\n`),
      );
    }
    matches.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    const r = matches[0]?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, wanted);
  if (!box) throw new Error(`${label} not found`);
  await page.mouse.click(box.x, box.y);
}

const state = await guardianLoginState();
for (const [label, slug, expected, marker] of [
  ['Ward Attendance', 'attendance', '#/guardian/attendance', 'In:'],
  ['PG Notices', 'notices', '#/guardian/notices', 'Welcome to Sunrise PG!'],
]) {
  const texts = [];
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openPortal(browser, state, mode, '/guardian');
    await clickLabel(page, label);
    await page.waitForTimeout(5200);
    const text = await semantics(page);
    texts.push(text);
    check(
      result,
      `guardian-ward-home-crosslink-${slug}-${mode}`,
      page.url().includes(expected) && text.includes(marker),
      `${page.url()} ${text.slice(0, 1000)}`,
    );
    await capturePortal(page, `portal-guardian-ward-home-crosslink-${slug}-success`, mode);
    await context.close();
  }
}
await finishPortal(browser, result, 'portalGuardianWardHomeCrosslinkEdgeWalk');
