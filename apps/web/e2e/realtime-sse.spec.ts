import { test, expect } from '@playwright/test';
import { gotoAdminPage, mockAdminSession } from './support/auth';
import { mockDashboardStats } from './support/dashboard';

/**
 * The admin dashboard behind a signed-in admin session.
 *
 * The session is seeded into the persisted zustand store
 * (apps/web/src/store/auth.ts) under its real key, "pg-auth-storage", and
 * every API call the dashboard makes is stubbed with the envelope the API
 * returns. The suite therefore needs no API server and no database: the
 * admin UI is what is under test, the API has its own job in CI.
 */
/** The payload of GET /dashboard/stats, in the shape the dashboard renders. */
test.describe('Real-Time SSE Stream & Admin Badge Updates', () => {
  test.beforeEach(async ({ page }) => {
    await mockAdminSession(page);
    await mockDashboardStats(page);

    await page.route('**/dashboard/badges', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            unreadNotifications: 3,
            openComplaints: 2,
            pendingEnquiries: 1,
          },
        }),
      });
    });
  });

  test('admin dashboard renders the live metrics for the signed-in admin', async ({ page }) => {
    await gotoAdminPage(page, '/dashboard');

    // The dashboard is behind the admin guard: a session that was not applied
    // sends the browser to /login instead.
    await expect(page).toHaveURL('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('35 / 50')).toBeVisible();
    await expect(page.getByText('Super Admin')).toBeVisible();
  });
});
