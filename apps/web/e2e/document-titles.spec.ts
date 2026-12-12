import { test, expect } from '@playwright/test';

const AUTH_STORAGE_KEY = 'pg-auth-storage';
const SAMPLE_TENANT_ID = '507f1f77bcf86cd799439011';
const SAMPLE_MACHINE_ID = '507f1f77bcf86cd799439022';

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

test.describe('Document titles across public, auth, and admin routes', () => {
  test('delivers route-specific <title> tags in initial server HTML for public and auth routes', async ({
    request,
  }) => {
    const cases: Array<{ path: string; expected: string }> = [
      { path: '/', expected: 'Home | Tenet PG Management' },
      { path: '/login', expected: 'Sign In | Tenet PG Management' },
      { path: '/reset-password', expected: 'Reset Password | Tenet PG Management' },
    ];

    for (const { path, expected } of cases) {
      const response = await request.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain(`<title>${expected}</title>`);
    }
  });

  test('displays descriptive titles in browser for public and auth routes', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Home | Tenet PG Management');

    await page.goto('/login');
    await expect(page).toHaveTitle('Sign In | Tenet PG Management');

    await page.goto('/reset-password');
    await expect(page).toHaveTitle('Reset Password | Tenet PG Management');
  });

  test('updates document.title across admin routes without exposing ObjectIds or bare fallback', async ({
    page,
  }) => {
    await page.route('**/api/v1/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/auth/me')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: adminSession.state.user }),
        });
        return;
      }
      if (url.includes('/auth/refresh')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              accessToken: 'mock_valid_admin_token',
              refreshToken: 'mock_valid_refresh_token',
            },
          }),
        });
        return;
      }
      if (url.includes(`/tenants/${SAMPLE_TENANT_ID}`)) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              _id: SAMPLE_TENANT_ID,
              user: { name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
              room: { _id: 'room-1', roomNumber: '101', floor: { label: '1st Floor' } },
              bedId: 'A',
              status: 'active',
              monthlyRent: 8000,
              depositPaid: 16000,
              moveInDate: '2026-01-01T00:00:00.000Z',
              kycStatus: 'verified',
              documents: [],
            },
          }),
        });
        return;
      }
      if (url.includes(`/washing-machines/${SAMPLE_MACHINE_ID}`)) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              _id: SAMPLE_MACHINE_ID,
              label: 'LG Front Load 1',
              machineNumber: 'WM-01',
              status: 'available',
              isActive: true,
            },
          }),
        });
        return;
      }
      if (url.includes('/dashboard') || url.includes('/app-config')) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: { message: 'Not found' } }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [],
          meta: { total: 0, page: 1, limit: 25, totalPages: 1 },
        }),
      });
    });

    await page.addInitScript(
      (payload: { key: string; value: string }) => {
        localStorage.setItem(payload.key, payload.value);
      },
      { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
    );

    const routesToCheck: Array<{ path: string; pattern: RegExp }> = [
      { path: '/dashboard', pattern: /^Dashboard \| Tenet PG Management$/ },
      { path: '/tenants', pattern: /^Tenants \| Tenet PG Management$/ },
      { path: '/tenants/new', pattern: /^New Tenant \| Tenet PG Management$/ },
      {
        path: `/tenants/${SAMPLE_TENANT_ID}`,
        pattern: /^(Amit Verma|Tenant Details) \| Tenet PG Management$/,
      },
      {
        path: `/tenants/${SAMPLE_TENANT_ID}/edit`,
        pattern: /^Edit Tenant \| Tenet PG Management$/,
      },
      {
        path: '/washing-machines',
        pattern: /^Washing [Mm]achines \| Tenet PG Management$/,
      },
      {
        path: `/washing-machines/${SAMPLE_MACHINE_ID}`,
        pattern: /^(LG Front Load 1|Washing [Mm]achine( Details)?) \| Tenet PG Management$/,
      },
      { path: '/settings', pattern: /^Settings \| Tenet PG Management$/ },
      { path: '/notifications/new', pattern: /^New Notification \| Tenet PG Management$/ },
    ];

    for (const { path, pattern } of routesToCheck) {
      await page.goto(path);
      await expect(page).toHaveTitle(pattern);
      const title = await page.title();
      expect(title).not.toBe('Tenet PG Management');
      expect(title).not.toContain(SAMPLE_TENANT_ID);
      expect(title).not.toContain(SAMPLE_MACHINE_ID);
    }

    // Confirm detail page refines title with loaded resident name
    await page.goto(`/tenants/${SAMPLE_TENANT_ID}`);
    await expect(page).toHaveTitle('Amit Verma | Tenet PG Management');
  });
});
