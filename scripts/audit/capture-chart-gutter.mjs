import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { assertThemePair } from './image-pair-guard.mjs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const out =
  process.env.CAPTURE_DIR ??
  `${process.env.HOME}/.agents/artifacts/tenet-pg-management/2026-12-03/chart-gutter`;
mkdirSync(out, { recursive: true });
const apiBase = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const webBase = process.env.WEB_BASE_URL ?? 'http://localhost:3012';
const auth = await fetch(`${apiBase}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@pgmanagement.local', password: 'Admin@123456' }),
})
  .then((r) => r.json())
  .then((x) => x.data);
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const measurements = [];
for (const width of [1440, 1024])
  for (const mode of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width, height: 1100 }, colorScheme: mode });
    await ctx.addInitScript(
      ({ auth, mode }) => {
        localStorage.setItem(
          'pg-auth-storage',
          JSON.stringify({
            state: {
              user: auth.user,
              accessToken: auth.accessToken,
              refreshToken: auth.refreshToken,
            },
            version: 0,
          }),
        );
        localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode }));
      },
      { auth, mode },
    );
    await ctx.route('**/api/v1/app-config', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { theme: { preset: 'saas', mode } } }),
      }),
    );
    const page = await ctx.newPage();
    for (const [route, prefix] of [
      ['/dashboard', 'dashboard'],
      ['/invoices', 'invoices'],
    ]) {
      await page
        .goto(`${webBase}${route}`, { waitUntil: 'networkidle', timeout: 30000 })
        .catch(() => {});
      await page
        .waitForFunction(
          (m) => {
            const h = document.documentElement;
            const bg = getComputedStyle(document.body)
              .backgroundColor.match(/\d+/g)
              ?.map(Number) || [255, 255, 255];
            const lum = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255;
            return h.getAttribute('data-mode') === m && (m === 'dark' ? lum < 0.5 : lum > 0.5);
          },
          mode,
          { timeout: 10000 },
        )
        .catch(() => {
          throw new Error('theme repaint not observable for ' + mode);
        });
      await page.waitForTimeout(500);
      const charts = page.getByRole('region', { name: 'Trend chart' });
      const n = await charts.count();
      for (let i = 0; i < n; i++) {
        const el = charts.nth(i);
        await el.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(150);
        const mm = await el.evaluate((e) => {
          const svg = e.querySelector('svg');
          const ticks = [...svg.querySelectorAll('text')].filter(
            (t) => Number(t.getAttribute('x')) === 6,
          );
          const measured = ticks.map((t) => ({ label: t.textContent, width: t.getBBox().width }));
          const widestTick = measured.sort((a, b) => b.width - a.width)[0] ?? {
            label: '',
            width: 0,
          };
          const line = svg.querySelector('line');
          return {
            label: widestTick.label,
            widest: +widestTick.width.toFixed(2),
            gutter: line ? +line.getAttribute('x1') : 0,
          };
        });
        measurements.push({ width, mode, route, prefix, index: i, ...mm });
        await el.screenshot({ path: `${out}/${prefix}-chart-${i + 1}-${width}-${mode}.png` });
      }
    }
    await ctx.close();
  }
for (const width of [1440, 1024])
  for (const prefix of ['dashboard', 'invoices'])
    for (const n of [1, 2, 3]) {
      if (prefix === 'invoices' && n > 1) continue;
      const a = `${out}/${prefix}-chart-${n}-${width}-light.png`,
        b = `${out}/${prefix}-chart-${n}-${width}-dark.png`;
      assertThemePair(a, b);
    }
console.log(JSON.stringify(measurements));
await browser.close();
