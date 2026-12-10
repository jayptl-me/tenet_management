import { test, expect } from '@playwright/test';

test.describe('Admin Panel Authentication & Role Guard Barrier', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/app-config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    });
    await page.goto('/login');
  });

  test('displays login page with required elements', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Admin Login' })).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Sign In/i })).toBeVisible();
  });

  test('shows validation errors for empty fields', async ({ page }) => {
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page.getByText(/Enter a valid email|Email is required/i)).toBeVisible();
  });

  test('shows error message on invalid credentials', async ({ page }) => {
    await page.route('**/auth/login', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
        }),
      });
    });

    await page.getByLabel('Email').fill('wrongadmin@pg.com');
    await page.getByLabel('Password', { exact: true }).fill('WrongPassword123');
    await page.getByRole('button', { name: /Sign In/i }).click();

    const errorBanner = page.getByTestId('login-error-banner');
    await expect(errorBanner).toBeVisible({ timeout: 8000 });
    await expect(errorBanner).toHaveAttribute('role', 'alert');
    await expect(errorBanner).toContainText(
      /email or password.*incorrect|Invalid email or password/i,
    );
  });

  test('shows admin-only disclaimer for tenant/guardian credentials', async ({ page }) => {
    await page.route('**/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            user: {
              id: 'tenant-123',
              name: 'John Tenant',
              email: 'tenant@pg.com',
              role: 'tenant',
              isActive: true,
            },
            accessToken: 'mock_jwt_token',
            refreshToken: 'mock_refresh_token',
          },
        }),
      });
    });

    await page.getByLabel('Email').fill('tenant@pg.com');
    await page.getByLabel('Password', { exact: true }).fill('Tenant@123');
    await page.getByRole('button', { name: /Sign In/i }).click();

    const errorBanner = page.getByTestId('login-error-banner');
    await expect(errorBanner).toBeVisible();
    await expect(errorBanner).toHaveAttribute('role', 'alert');
    await expect(errorBanner).toContainText(/This login is for administrators only/i);
    await expect(errorBanner).toContainText(
      /Use the Flutter app under \/mobile \(web or mobile\) for resident portals/i,
    );
  });
});
