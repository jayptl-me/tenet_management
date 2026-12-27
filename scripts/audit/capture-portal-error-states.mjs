import { resolveAuditConfig } from './config.mjs';

process.env.PORTAL_CAPTURE_WIDTH ??= '390';
process.env.CAPTURE_DIR ??= resolveAuditConfig().captureDir;

const { captureBothModes, chromium, finishPortal, PORTAL, portalLoginState, portalResult } =
  await import('./portal-edge-lib.mjs');

const browser = await chromium.launch({ headless: true });
const result = portalResult();

function failApi(path) {
  return async (context) => {
    await context.route(`**/api/v1/${path}**`, async (route) => {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'This record cannot be loaded right now. Please try again.' },
        }),
      });
    });
  };
}

async function guardianLoginState() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(195, 442);
  await page.keyboard.type('rajesh.sharma@example.com');
  await page.mouse.click(195, 501);
  await page.keyboard.type('password123');
  await page.mouse.click(195, 578);
  await page.waitForURL('**/#/guardian', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}

async function captureOne(state, path, slug, failedPath) {
  try {
    const out = await captureBothModes(browser, state, path, slug, failApi(failedPath));
    for (const mode of ['light', 'dark']) {
      const text = out[`${mode}Text`] ?? '';
      if (!text.includes('This record cannot be loaded right now. Please try again.')) {
        throw new Error(
          `${slug}-${mode} did not render the server-error banner; semantics: ${text.slice(0, 500)}`,
        );
      }
    }
    result.passed += 2;
    console.log(`captured ${slug}`);
  } catch (error) {
    result.failed += 1;
    result.notes.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`FAILED ${slug}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

try {
  const tenantState = await portalLoginState(browser);
  await captureOne(tenantState, '/tenant', 'phone-resident-home-error', 'invoices/my');
  await captureOne(tenantState, '/visitor', 'phone-visitor-home-error', 'visitors/my');
  const guardianState = await guardianLoginState();
  await captureOne(guardianState, '/guardian', 'phone-guardian-home-error', 'guardians/me/ward');
} finally {
  await finishPortal(browser, result, 'portalErrorCapture');
}
