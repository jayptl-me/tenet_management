import { expect, test } from '@playwright/test';

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
  test.use({
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  });
}

const AUTH_STORAGE_KEY = 'pg-auth-storage';

const adminSession = {
  state: {
    user: {
      id: 'admin-001',
      name: 'Super Admin',
      email: 'admin@sunrisepg.in',
      role: 'admin',
      isActive: true,
    },
    accessToken: 'mock_valid_admin_token',
    refreshToken: 'mock_valid_refresh_token',
    isAuthenticated: true,
  },
  version: 0,
};

const PAYMENT_ID = '65f1a2b3c4d5e6f7a8b9c001';
const TENANT_ID = '65f1a2b3c4d5e6f7a8b9c002';
const ROOM_ID = '65f1a2b3c4d5e6f7a8b9c003';
const FLOOR_ID = '65f1a2b3c4d5e6f7a8b9c004';
const INVOICE_ID = '65f1a2b3c4d5e6f7a8b9c005';
const USER_ID = '65f1a2b3c4d5e6f7a8b9c006';

const SAMPLE_LOGS = [
  {
    _id: 'log-1',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'payment_verify',
    resource: 'payment',
    resourceId: PAYMENT_ID,
    details: {
      amount: 12500,
      tenantId: TENANT_ID,
      roomId: ROOM_ID,
      floorId: FLOOR_ID,
      invoiceId: INVOICE_ID,
      paymentId: PAYMENT_ID,
      method: 'upi',
    },
    ip: '10.0.0.12',
    timestamp: '2026-12-10T10:30:00.000Z',
  },
  {
    _id: 'log-2',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'update',
    resource: 'floor',
    resourceId: FLOOR_ID,
    details: { label: 'Second Floor', floorId: FLOOR_ID },
    ip: '10.0.0.12',
    timestamp: '2026-12-10T09:15:00.000Z',
  },
  {
    _id: 'log-3',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'settings_change',
    resource: 'settings',
    resourceId: 'app_config',
    details: { maintenanceMode: false },
    ip: '10.0.0.12',
    timestamp: '2026-12-10T08:00:00.000Z',
  },
  {
    _id: 'log-4',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'login',
    resource: 'auth',
    resourceId: USER_ID,
    details: { channel: 'web' },
    ip: '10.0.0.12',
    timestamp: '2026-12-10T07:45:00.000Z',
  },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (payload: { key: string; value: string }) => {
      localStorage.setItem(payload.key, payload.value);
    },
    { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
  );
  await page.route('**/api/v1/sse/**', (route) => route.abort());
  await page.route('**://localhost:8000/api/v1/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
    });
  });
  await page.route('**://localhost:8000/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: adminSession.state.user }),
    });
  });
  await page.route('**://localhost:8000/api/v1/audit-logs/actions', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: ['create', 'update', 'payment_verify', 'settings_change', 'login', 'export'],
      }),
    });
  });
});

test('renders record links, resourceId filter chip, unmasked details, and captures light/dark/600px evidence', async ({
  page,
}) => {
  const seenAuditQueries: string[] = [];
  await page.route('**://localhost:8000/api/v1/audit-logs?*', async (route) => {
    const url = new URL(route.request().url());
    seenAuditQueries.push(url.search);
    const filterResourceId = url.searchParams.get('resourceId');
    const filtered = filterResourceId
      ? SAMPLE_LOGS.filter((row) => row.resourceId === filterResourceId)
      : SAMPLE_LOGS;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: filtered,
        meta: { total: filtered.length, page: 1, limit: 25, totalPages: 1 },
      }),
    });
  });

  // 1. Desktop light mode with URL filter chip (?resource=floor&resourceId=...)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/audit-logs?resource=floor&resourceId=${FLOOR_ID}`, {
    waitUntil: 'domcontentloaded',
  });

  const filterGroup = page.getByRole('group', { name: 'Active filters' });
  await expect(filterGroup).toBeVisible();
  await expect(filterGroup).toContainText(FLOOR_ID);
  expect(seenAuditQueries.some((q) => q.includes(`resourceId=${FLOOR_ID}`))).toBe(true);

  const captureEvidence = process.env.CAPTURE_EVIDENCE === '1';

  const floorLink = page.locator(`table a[href="/floors/${FLOOR_ID}"]`).first();
  await expect(floorLink).toBeVisible();

  if (captureEvidence) {
    await page.screenshot({ path: '/tmp/audit-logs-after-light-desktop.png', fullPage: false });
  }

  // Clear the filter chip -> shows all sample rows
  await page.getByRole('button', { name: 'Remove filter Record ID' }).click();
  await expect(filterGroup).toHaveCount(0);
  await expect(page.locator(`table a[href="/payments/${PAYMENT_ID}"]`).first()).toBeVisible();
  await expect(page.locator('table a[href="/settings"]').first()).toBeVisible();
  // Auth resource must NOT be a link
  await expect(page.locator(`a[href*="${USER_ID}"]`)).toHaveCount(0);
  await expect(page.locator('table').getByText(USER_ID)).toBeVisible();

  // 2. Open detail modal on payment row -> verify unmasked ObjectIds + reference links, capture dark desktop
  await page
    .getByRole('button', { name: /dark|light|theme|mode/i })
    .first()
    .click();
  await page.getByRole('button', { name: 'Details' }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Audit log details' });
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText('record reference');
  await expect(dialog.locator(`a[href="/payments/${PAYMENT_ID}"]`).first()).toBeVisible();
  await expect(dialog.locator(`a[href="/tenants/${TENANT_ID}"]`)).toBeVisible();
  await expect(dialog.locator(`a[href="/rooms/${ROOM_ID}"]`)).toBeVisible();
  await expect(dialog.locator(`a[href="/floors/${FLOOR_ID}"]`)).toBeVisible();
  await expect(dialog.locator(`a[href="/invoices/${INVOICE_ID}"]`)).toBeVisible();

  if (captureEvidence) {
    await page.screenshot({ path: '/tmp/audit-logs-after-dark-desktop.png', fullPage: false });
  }
  await page.getByRole('button', { name: 'Close modal' }).click();
  await expect(dialog).toBeHidden();

  // 3. 600px mobile card view (dark then light)
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(
    page.locator(`a[href="/payments/${PAYMENT_ID}"] >> visible=true`).first(),
  ).toBeVisible();
  if (captureEvidence) {
    await page.screenshot({ path: '/tmp/audit-logs-after-dark-600px.png', fullPage: false });
  }

  await page
    .getByRole('button', { name: /dark|light|theme|mode/i })
    .first()
    .click();
  if (captureEvidence) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: '/tmp/audit-logs-after-light-600px.png', fullPage: false });
  }
});

test('paginates CSV export at limit=100, logs recordCount, and warns on truncation', async ({
  page,
}) => {
  const exportPagesRequested: Array<{ page: string | null; limit: string | null }> = [];
  let loggedExportBody: Record<string, unknown> | null = null;

  await page.route('**://localhost:8000/api/v1/audit-logs/log-export', async (route) => {
    loggedExportBody = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Export logged successfully' }),
    });
  });

  await page.route('**://localhost:8000/api/v1/audit-logs?*', async (route) => {
    const url = new URL(route.request().url());
    const limit = url.searchParams.get('limit');
    const pageNum = Number(url.searchParams.get('page') ?? '1');

    if (limit === '100') {
      exportPagesRequested.push({ page: String(pageNum), limit });
      // Simulate 250 rows across 3 pages, while meta.total reports 300 (50 remaining -> truncation warning)
      const count = pageNum < 3 ? 100 : 50;
      const batch = Array.from({ length: count }, (_, idx) => ({
        _id: `export-${pageNum}-${idx}`,
        userId: {
          _id: 'admin-001',
          name: 'Super Admin',
          email: 'admin@sunrisepg.in',
          role: 'admin',
        },
        action: 'update',
        resource: 'tenant',
        resourceId: TENANT_ID,
        details: { idx },
        ip: '10.0.0.12',
        timestamp: '2026-12-10T10:30:00.000Z',
      }));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: batch,
          meta: { total: 300, page: pageNum, limit: 100, totalPages: 3 },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: SAMPLE_LOGS,
        meta: { total: 300, page: 1, limit: 25, totalPages: 12 },
      }),
    });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/audit-logs', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^audit-logs-\d{4}-\d{2}-\d{2}\.csv$/);

  expect(exportPagesRequested).toEqual([
    { page: '1', limit: '100' },
    { page: '2', limit: '100' },
    { page: '3', limit: '100' },
  ]);

  await expect(page.getByText(/Exported 250 of 300 matching audit rows/)).toBeVisible();
  expect(loggedExportBody).toEqual({
    resource: 'audit_logs',
    recordCount: 250,
    format: 'csv',
  });
});
