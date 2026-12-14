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

const INVOICE_ID = '65f1a2b3c4d5e6f7a8b9c005';
const TENANT_ID = '65f1a2b3c4d5e6f7a8b9c002';
const ATTENDANCE_ID = '65f1a2b3c4d5e6f7a8b9c009';

const SAMPLE_INVOICE = {
  _id: INVOICE_ID,
  invoiceNumber: 'INV-2026-1205',
  month: '2026-12',
  status: 'partial',
  totalAmount: 14500,
  paidAmount: 10000,
  balance: 4500,
  rentAmount: 12000,
  electricityAmount: 1500,
  otherCharges: 1000,
  dueDate: '2026-12-10T00:00:00.000Z',
  createdAt: '2026-12-01T08:00:00.000Z',
  tenant: {
    _id: TENANT_ID,
    bedId: 'B2',
    user: { name: 'Aarav Sharma', email: 'aarav@example.com', phone: '9876543210' },
    room: { _id: '65f1a2b3c4d5e6f7a8b9c003', roomNumber: '204', floor: { label: 'Second Floor' } },
  },
};

const INVOICE_AUDIT_ENTRIES = [
  {
    _id: 'aud-inv-1',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'payment_verify',
    resource: 'invoice',
    resourceId: INVOICE_ID,
    details: { status: 'partial', amount: 10000, reason: 'UPI transfer verified' },
    timestamp: '2026-12-05T11:20:00.000Z',
  },
  {
    _id: 'aud-inv-2',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'create',
    resource: 'invoice',
    resourceId: INVOICE_ID,
    details: { status: 'pending', amount: 14500 },
    timestamp: '2026-12-01T08:00:00.000Z',
  },
];

const COMPLIANCE_AUDIT_ENTRIES = [
  {
    _id: 'aud-comp-1',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'update',
    resource: 'tenant_identity_consent',
    resourceId: TENANT_ID,
    details: { consent: 'granted' },
    timestamp: '2026-12-10T10:30:00.000Z',
  },
  {
    _id: 'aud-comp-2',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'update',
    resource: 'tenant_attendance_location_consent',
    resourceId: TENANT_ID,
    details: { consent: 'granted' },
    timestamp: '2026-12-10T10:20:00.000Z',
  },
  {
    _id: 'aud-comp-3',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'update',
    resource: 'tenant_privacy',
    resourceId: TENANT_ID,
    details: { exportRequested: true },
    timestamp: '2026-12-10T10:10:00.000Z',
  },
  {
    _id: 'aud-comp-4',
    userId: { _id: 'admin-001', name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
    action: 'update',
    resource: 'attendance_verification',
    resourceId: ATTENDANCE_ID,
    details: { status: 'verified' },
    timestamp: '2026-12-10T10:00:00.000Z',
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
        data: ['create', 'update', 'payment_verify'],
      }),
    });
  });
});

test('invoices/[id] queries server-filtered audit logs and deep-links to /audit-logs', async ({
  page,
}) => {
  const seenAuditUrls: URL[] = [];

  await page.route(`**://localhost:8000/api/v1/invoices/${INVOICE_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: SAMPLE_INVOICE }),
    });
  });

  await page.route('**://localhost:8000/api/v1/audit-logs?*', async (route) => {
    const url = new URL(route.request().url());
    seenAuditUrls.push(url);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: INVOICE_AUDIT_ENTRIES,
        meta: { total: INVOICE_AUDIT_ENTRIES.length, page: 1, limit: 20, totalPages: 1 },
      }),
    });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/invoices/${INVOICE_ID}`, { waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('heading', { name: 'Activity' })).toBeVisible();
  await expect(page.getByText('UPI transfer verified')).toBeVisible();
  await expect(page.getByText('Showing 2 of 2 entries.')).toBeVisible();

  // Verify the API request used server-side resourceId filtering, never limit=100 without resourceId
  expect(
    seenAuditUrls.some(
      (u) =>
        u.searchParams.get('resource') === 'invoice' &&
        u.searchParams.get('resourceId') === INVOICE_ID &&
        u.searchParams.get('limit') === '20',
    ),
  ).toBe(true);
  expect(
    seenAuditUrls.some(
      (u) => u.searchParams.get('limit') === '100' && !u.searchParams.get('resourceId'),
    ),
  ).toBe(false);

  // Follow the header deep-link to /audit-logs
  const deepLink = page.getByRole('link', { name: /Open the audit log/i });
  await expect(deepLink).toHaveAttribute(
    'href',
    `/audit-logs?resource=invoice&resourceId=${INVOICE_ID}`,
  );
  await deepLink.click();

  await expect(page).toHaveURL(`/audit-logs?resource=invoice&resourceId=${INVOICE_ID}`);
  const filterGroup = page.getByRole('group', { name: 'Active filters' });
  await expect(filterGroup).toBeVisible();
  await expect(filterGroup).toContainText(INVOICE_ID);
});

test('audit-logs renders clickable links for compliance and attendance verification resources', async ({
  page,
}) => {
  await page.route('**://localhost:8000/api/v1/audit-logs?*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: COMPLIANCE_AUDIT_ENTRIES,
        meta: { total: COMPLIANCE_AUDIT_ENTRIES.length, page: 1, limit: 25, totalPages: 1 },
      }),
    });
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/audit-logs', { waitUntil: 'domcontentloaded' });

  const tenantLinks = page.locator(`table a[href="/tenants/${TENANT_ID}"]`);
  await expect(tenantLinks).toHaveCount(3);
  await expect(page.locator(`table a[href="/attendance/${ATTENDANCE_ID}"]`)).toHaveCount(1);
});
