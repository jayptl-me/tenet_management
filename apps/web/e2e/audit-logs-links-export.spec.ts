import { expect, test } from '@playwright/test';
import { mockAdminSession } from './support/auth';

if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
  test.use({
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  });
}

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
  await page.route('**/api/v1/sse/**', (route) => route.abort());
  await page.route('**://localhost:8000/api/v1/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
    });
  });
  await mockAdminSession(page);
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

  // Wait for the same API reads the shell and audit table require; the assertions and
  // the time they are allowed to take stay unchanged.
  const authConfirmed = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith('/auth/me') && response.status() === 200,
  );
  const auditLogsRead = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname.endsWith('/audit-logs') && response.status() === 200;
  });

  // 1. Desktop light mode with URL filter chip (?resource=floor&resourceId=...)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/audit-logs?resource=floor&resourceId=${FLOOR_ID}`, {
    waitUntil: 'domcontentloaded',
  });

  await Promise.all([authConfirmed, auditLogsRead]);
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

test('streams CSV export via /exports/audit-logs with filters and notifies on row-cap truncation', async ({
  page,
}) => {
  const exportRequests: URL[] = [];
  let legacyLogExportCalls = 0;

  await page.route('**://localhost:8000/api/v1/audit-logs/log-export', async (route) => {
    legacyLogExportCalls += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Export logged successfully' }),
    });
  });

  await page.route('**://localhost:8000/api/v1/audit-logs?*', async (route) => {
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

  await page.route('**://localhost:8000/api/v1/exports/audit-logs?*', async (route) => {
    exportRequests.push(new URL(route.request().url()));
    const csvBody = [
      'Timestamp,Action,Resource,Resource ID,User Name,User Email,Role,IP Address,Details JSON',
      `2026-12-10T10:30:00.000Z,update,tenant,${TENANT_ID},Super Admin,admin@sunrisepg.in,admin,10.0.0.12,"{}"`,
    ].join('\r\n');
    await route.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: {
        'Content-Disposition': 'attachment; filename="audit-logs_2026-12-10.csv"',
        'X-Export-Row-Count': '250',
        'X-Export-Truncated': 'true',
        'X-Export-Limit': '250',
        'Access-Control-Expose-Headers':
          'Content-Disposition, X-Export-Row-Count, X-Export-Truncated, X-Export-Limit',
      },
      body: `\uFEFF${csvBody}\r\n`,
    });
  });

  const authConfirmed = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith('/auth/me') && response.status() === 200,
  );
  const auditLogsRead = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname.endsWith('/audit-logs') && response.status() === 200;
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/audit-logs?resource=floor&resourceId=${FLOOR_ID}`, {
    waitUntil: 'domcontentloaded',
  });
  await Promise.all([authConfirmed, auditLogsRead]);
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('audit-logs_2026-12-10.csv');

  expect(exportRequests).toHaveLength(1);
  expect(exportRequests[0]?.searchParams.get('profile')).toBe('summary');
  expect(exportRequests[0]?.searchParams.get('resource')).toBe('floor');
  expect(exportRequests[0]?.searchParams.get('resourceId')).toBe(FLOOR_ID);
  expect(exportRequests[0]?.searchParams.has('page')).toBe(false);
  expect(exportRequests[0]?.searchParams.has('limit')).toBe(false);

  await expect(
    page.getByText(
      /Exported 250 audit logs \(capped at the 250-row limit\)\. Narrow the filters to export the remaining rows\./,
    ),
  ).toBeVisible();
  expect(legacyLogExportCalls).toBe(0);
});
