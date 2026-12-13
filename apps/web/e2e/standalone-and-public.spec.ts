import { test, expect } from '@playwright/test';
import {
  apiSuccess,
  DEFAULT_PUBLIC_APP_CONFIG,
  fulfillJson,
  mockApi,
  setupAdminPage,
} from './fixtures/admin';

test.describe('Standalone Admin Routes (/export, /settings)', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
  });

  test('/export triggers stubbed CSV export download', async ({ page }) => {
    let exportUrl = '';
    await mockApi(page, 'exports/*', async (route) => {
      exportUrl = route.request().url();
      await route.fulfill({
        status: 200,
        contentType: 'text/csv; charset=utf-8',
        headers: {
          'Content-Disposition': 'attachment; filename="tenants_2026-10-20.csv"',
          'X-Export-Row-Count': '1',
          'X-Export-Truncated': 'false',
          'X-Export-Limit': '1000',
          'Access-Control-Expose-Headers':
            'Content-Disposition, X-Export-Row-Count, X-Export-Truncated, X-Export-Limit',
        },
        body: '\uFEFFName,Phone\r\nAmit Verma,+919876543210\r\n',
      });
    });

    await page.goto('/export');
    await expect(page.getByRole('heading', { level: 1, name: 'Data Export' })).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page
      .getByRole('button', { name: /Export|Download/i })
      .first()
      .click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('tenants_2026-10-20.csv');
    expect(exportUrl).toContain('/api/v1/exports/');
  });

  test('/settings switches configuration tabs and saves app-config updates', async ({ page }) => {
    let savedConfig: Record<string, unknown> | null = null;

    await mockApi(page, 'app-config', async (route) => {
      if (route.request().method() === 'PUT') {
        savedConfig = route.request().postDataJSON() as Record<string, unknown>;
        await fulfillJson(route, apiSuccess({ ...DEFAULT_PUBLIC_APP_CONFIG, ...savedConfig }));
        return;
      }
      await fulfillJson(route, apiSuccess(DEFAULT_PUBLIC_APP_CONFIG));
    });

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: /Settings/i }).first()).toBeVisible();

    const tabs = page.getByRole('tab');
    await expect(tabs.first()).toBeVisible();
    await tabs.nth(1).click();

    await page.getByRole('button', { name: 'Save All Settings' }).first().click();
    await expect.poll(() => savedConfig).not.toBeNull();
  });
});

test.describe('Public Routes (/, /reset-password, /crash-capture)', () => {
  test('/ loads public landing page and submits enquiry form', async ({ page }) => {
    let submittedEnquiry: Record<string, unknown> | null = null;

    await mockApi(page, 'app-config', async (route) => {
      await fulfillJson(route, apiSuccess(DEFAULT_PUBLIC_APP_CONFIG));
    });
    await mockApi(page, 'enquiries', async (route) => {
      if (route.request().method() === 'POST') {
        submittedEnquiry = route.request().postDataJSON() as Record<string, unknown>;
        await fulfillJson(route, apiSuccess({ _id: 'enq-public-1', ...submittedEnquiry }), 201);
        return;
      }
      await fulfillJson(route, apiSuccess([]));
    });

    await page.goto('/');
    await expect(page.getByText('Premium PG Living, Effortlessly Managed')).toBeVisible();

    await page.locator('input[name="name"]').fill('Priya Sharma');
    await page.locator('input[name="phone"]').fill('+919876543215');
    await page.locator('input[name="email"]').fill('priya@example.com');
    await page.locator('form button[type="submit"]').click();

    await expect.poll(() => submittedEnquiry).not.toBeNull();
    await expect(page.getByText('Thank You!')).toBeVisible();
  });

  test('/reset-password validates and submits password reset with token', async ({ page }) => {
    let resetBody: Record<string, unknown> | null = null;

    await mockApi(page, 'auth/reset-password', async (route) => {
      resetBody = route.request().postDataJSON() as Record<string, unknown>;
      await fulfillJson(route, apiSuccess({ message: 'Password updated' }));
    });

    await page.goto('/reset-password?token=test-reset-token-123');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Reset Your Password' }),
    ).toBeVisible();

    await page.locator('input[name="password"]').fill('NewSecurePass123!');
    await page.locator('input[name="confirmPassword"]').fill('NewSecurePass123!');
    await page.getByRole('button', { name: 'Reset Password' }).click();

    await expect
      .poll(() => resetBody)
      .toEqual({
        token: 'test-reset-token-123',
        password: 'NewSecurePass123!',
      });
    await expect(page.getByRole('heading', { name: 'Password Reset Successful' })).toBeVisible();
  });

  test('/crash-capture returns 404 by default when CRASH_CAPTURE is unset', async ({ page }) => {
    const response = await page.goto('/crash-capture');
    expect(response?.status()).toBe(404);
  });
});
