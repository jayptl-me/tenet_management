import { test, expect } from '@playwright/test';

/**
 * The session must survive a full page load.
 *
 * The admin shell used to decide "nobody is signed in" from the store before
 * the persisted session had been restored, so every refresh, every shared link
 * and every bookmark dumped a signed-in admin on the login page. The store now
 * reports that it is still hydrating and the shell waits.
 *
 * This spec is the guard for that: it seeds the persisted session, loads an
 * admin page directly (a full page load, not a client-side navigation), and
 * asserts the admin is still on that page.
 */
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

test.describe('Admin session survives a full page load', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/v1/sse/**', (route) => route.abort());
    await page.route('**/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: adminSession.state.user,
        }),
      });
    });
    await page.route('**/auth/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { accessToken: 'mock_valid_admin_token', refreshToken: 'mock_valid_refresh_token' },
        }),
      });
    });
    await page.addInitScript(
      (payload: { key: string; value: string }) => {
        if (!localStorage.getItem(payload.key)) {
          localStorage.setItem(payload.key, payload.value);
        }
      },
      { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
    );
    // The page shell asks the API for its badges; answer it so the shell is
    // not waiting on a network error.
    await page.route('**/dashboard/badges**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { pendingVerification: 0, openComplaints: 0 },
        }),
      });
    });
  });

  test('keeps a signed-in admin on the page they opened', async ({ page }) => {
    await page.goto('/tenants');

    // Not the login page, and not a redirect on the way there.
    await expect(page).toHaveURL(/\/tenants$/);
    await expect(page.locator('h1')).not.toContainText('Admin Login');

    // The session is still there.
    const stored = await page.evaluate(() => localStorage.getItem('pg-auth-storage'));
    expect(stored).toContain('admin@sunrisepg.in');
  });

  test('keeps a signed-in admin on a form page', async ({ page }) => {
    await page.route('**/rooms?isActive=true', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.goto('/tenants/new');

    await expect(page).toHaveURL(/\/tenants\/new$/);
    await expect(page.locator('h1')).not.toContainText('Admin Login');
  });

  test('mounts the shell and starts page data fetches immediately while auth/me is pending', async ({
    page,
  }) => {
    let releaseAuthMe!: () => void;
    const authMeGate = new Promise<void>((resolve) => {
      releaseAuthMe = resolve;
    });
    let roomsRequestedBeforeAuthMeResolved = false;
    let authMeResolved = false;

    await page.route('**/auth/me', async (route) => {
      await authMeGate;
      authMeResolved = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: adminSession.state.user }),
      });
    });

    await page.route('**/rooms?isActive=true', async (route) => {
      if (!authMeResolved) roomsRequestedBeforeAuthMeResolved = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.goto('/tenants/new', { waitUntil: 'domcontentloaded' });

    // Shell and form render immediately without waiting for auth/me.
    await expect(page.locator('input#name, input[name="name"]').first()).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByText('Restoring your admin session')).toHaveCount(0);
    expect(roomsRequestedBeforeAuthMeResolved).toBe(true);

    releaseAuthMe();
  });

  test('keeps form state mounted without extra auth/me when tokens rotate after a 401', async ({
    page,
  }) => {
    let authMeCalls = 0;
    let roomsCallCount = 0;

    await page.route('**/auth/me', async (route) => {
      authMeCalls++;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: adminSession.state.user }),
      });
    });

    await page.route('**/auth/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'rotated_access_token_v2',
            refreshToken: 'rotated_refresh_token_v2',
          },
        }),
      });
    });

    await page.route('**/rooms?isActive=true', async (route) => {
      roomsCallCount++;
      if (roomsCallCount === 1) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Token expired' },
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.goto('/tenants/new', { waitUntil: 'domcontentloaded' });

    const nameInput = page.locator('input#name, input[name="name"]').first();
    await expect(nameInput).toBeVisible({ timeout: 5000 });
    await nameInput.fill('Unsaved Resident Draft');

    // Wait for the 401 -> /auth/refresh rotation to land in localStorage.
    await expect
      .poll(async () => {
        const raw = await page.evaluate(() => localStorage.getItem('pg-auth-storage'));
        return raw ? JSON.parse(raw).state?.accessToken : null;
      })
      .toBe('rotated_access_token_v2');

    // Form input must remain mounted with its unsaved draft intact.
    await expect(nameInput).toHaveValue('Unsaved Resident Draft');
    await expect(page.getByText('Restoring your admin session')).toHaveCount(0);
    expect(authMeCalls).toBe(1);
  });

  test('holds the loading gate for a token-only session until auth/me confirms admin', async ({
    page,
  }) => {
    let releaseAuthMe!: () => void;
    const authMeGate = new Promise<void>((resolve) => {
      releaseAuthMe = resolve;
    });

    const tokenOnlySession = {
      state: {
        user: null,
        accessToken: 'mock_valid_admin_token',
        refreshToken: 'mock_valid_refresh_token',
        isAuthenticated: false,
      },
      version: 0,
    };

    await page.addInitScript(
      (payload: { key: string; value: string }) => {
        localStorage.setItem(payload.key, payload.value);
      },
      { key: AUTH_STORAGE_KEY, value: JSON.stringify(tokenOnlySession) },
    );

    await page.route('**/auth/me', async (route) => {
      await authMeGate;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: adminSession.state.user }),
      });
    });

    await page.route('**/rooms?isActive=true', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await page.goto('/tenants/new', { waitUntil: 'domcontentloaded' });

    // Gate must remain visible until auth/me resolves.
    await expect(page.getByText('Restoring your admin session')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('input#name, input[name="name"]')).toHaveCount(0);

    releaseAuthMe();

    await expect(page.locator('input#name, input[name="name"]').first()).toBeVisible({
      timeout: 5000,
    });
  });

  test('logs out and redirects to /login when background auth/me detects a tenant mismatch', async ({
    page,
  }) => {
    await page.route('**/auth/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            id: 'tenant-999',
            name: 'Tampered Tenant',
            email: 'tenant@sunrisepg.in',
            role: 'tenant',
            isActive: true,
          },
        }),
      });
    });

    await page.route('**/rooms?isActive=true', async (route) => {
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Forbidden' },
        }),
      });
    });

    await page.goto('/tenants/new', { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(/\/login$/, { timeout: 8000 });
    const stored = await page.evaluate(() => localStorage.getItem('pg-auth-storage'));
    expect(stored ? JSON.parse(stored).state?.accessToken : null).toBeNull();
  });
});
