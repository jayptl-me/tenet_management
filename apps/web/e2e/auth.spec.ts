import { test, expect } from '@playwright/test';
import { mockAdminApi } from './support/auth';
import { mockDashboardStats } from './support/dashboard';

/**
 * Admin authentication and the admin-only role guard.
 *
 * The API is stubbed on purpose: this suite drives the admin UI, and the API
 * has its own contract tests in the test-api job. The stubbed payloads are
 * the exact envelopes the API returns (apps/api/src/routes/auth.ts), so the
 * client parses them the way it parses the real server.
 */
const LOGIN_ROUTE = '**/auth/login';

test.describe('Admin Panel Authentication & Role Guard Barrier', () => {
  test.beforeEach(async ({ page }) => {
    await mockAdminApi(page);
    await page.goto('/login');
  });

  test('displays login page with required elements', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Admin Login');
    await expect(page.locator('input#email')).toBeVisible();
    await expect(page.locator('input#password')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('logs in with typed controlled inputs and persists across reload', async ({ page }) => {
    await mockDashboardStats(page);
    await page.fill('input#email', 'admin@example.com');
    await page.fill('input#password', 'LocalTestAdmin123');
    await expect(page.locator('input#email')).toHaveValue('admin@example.com');
    await expect(page.locator('input#password')).toHaveValue('LocalTestAdmin123');

    const initialStatsRead = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith('/dashboard/stats') && response.status() === 200,
    );
    await Promise.all([initialStatsRead, page.locator('button[type="submit"]').click()]);

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
    await expect(page.locator('h1')).toContainText('Dashboard');

    const authConfirmed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith('/auth/me') && response.status() === 200,
    );
    const reloadedStatsRead = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith('/dashboard/stats') && response.status() === 200,
    );
    await Promise.all([page.reload(), authConfirmed, reloadedStatsRead]);
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
    await expect(page.locator('h1')).toContainText('Dashboard');
  });

  test('shows validation errors for empty fields', async ({ page }) => {
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText(/Enter a valid email|Email is required/i)).toBeVisible();
  });

  test('shows error message on invalid credentials', async ({ page }) => {
    await page.route(LOGIN_ROUTE, async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' },
        }),
      });
    });

    await page.fill('input#email', 'wrongadmin@example.com');
    await page.fill('input#password', 'WrongPassword123');
    await page.locator('button[type="submit"]').click();

    // The banner shows the message the client derives from the API error code.
    await expect(page.getByText(/email or password you entered is incorrect/i)).toBeVisible({
      timeout: 8000,
    });
  });

  test('shows admin-only disclaimer for tenant/guardian credentials', async ({ page }) => {
    // Intercept login API to simulate tenant login response
    await page.route(LOGIN_ROUTE, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            user: {
              id: 'tenant-123',
              name: 'John Tenant',
              email: 'tenant@example.com',
              role: 'tenant',
              isActive: true,
            },
            accessToken: 'mock_jwt_token',
            refreshToken: 'mock_refresh_token',
          },
        }),
      });
    });

    await page.fill('input#email', 'tenant@example.com');
    await page.fill('input#password', 'Tenant@123');
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText(/This login is for administrators only/i)).toBeVisible();
    await expect(
      page.getByText(/Use the Flutter app under \/mobile.*resident portals/i),
    ).toBeVisible();
  });
});

import './session-persistence.suite.ts';
