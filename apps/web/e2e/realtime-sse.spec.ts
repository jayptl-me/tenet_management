import { test, expect } from '@playwright/test';

function makeDashboardStats(opts: {
  openComplaints: number;
  recentComplaintTitle: string;
}) {
  return {
    occupancy: { totalRooms: 20, totalBeds: 50, occupiedBeds: 35, vacancyRate: 30 },
    revenue: { collected: 280000, expected: 300000, month: '2026-05' },
    complaints: {
      open: opts.openComplaints,
      inProgress: 1,
      resolved: 10,
      dismissed: 0,
    },
    services: { operational: 5, degraded: 0, down: 0 },
    enquiries: { pending: 1, contacted: 2, newThisWeek: 3 },
    pendingVerifications: 0,
    recent: {
      complaints: [
        {
          _id: 'cmp-1',
          title: opts.recentComplaintTitle,
          status: 'open',
          category: 'electrical',
          tenantId: { userId: { name: 'Aarav Sharma' } },
          createdAt: '2026-05-10T10:00:00.000Z',
        },
      ],
      enquiries: [],
    },
    revenueHistory: [{ month: '2026-05', collected: 280000, expected: 300000 }],
    occupancyHistory: [{ month: '2026-05', occupied: 35, total: 50 }],
    mealFeedbackTrend: [{ date: '2026-05-10', breakfast: 4.2, lunch: 4.5, dinner: 4.1 }],
    complaintsByCategory: [{ _id: 'electrical', count: opts.openComplaints }],
    paymentFunnel: {
      paid: { count: 30, totalAmount: 280000 },
      sent: { count: 5, totalAmount: 20000 },
    },
    amenityHealth: {},
    complaintHeatmap: {},
    serviceHistory: [],
    roomOccupancyMatrix: [],
  };
}

test.describe('Real-Time SSE Stream & Admin Badge Updates', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'pg-auth-storage',
        JSON.stringify({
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
        }),
      );
    });
  });

  test('admin dashboard connects to SSE, updates badges, and refreshes KPIs on live events', async ({
    page,
  }) => {
    let statsFetchCount = 0;

    await page.route('**/app-config', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    });

    let badgesServed = false;
    await page.route('**/dashboard/badges', async (route) => {
      badgesServed = true;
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

    await page.route('**/dashboard/stats', async (route) => {
      statsFetchCount += 1;
      const isRefetchedAfterSse = statsFetchCount > 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: makeDashboardStats({
            openComplaints: isRefetchedAfterSse ? 5 : 2,
            recentComplaintTitle: isRefetchedAfterSse
              ? 'Urgent AC outage in 302'
              : 'Initial leaky faucet',
          }),
        }),
      });
    });

    let sseRequests = 0;
    await page.route('**/sse/admin*', async (route) => {
      sseRequests += 1;
      // Let initial badges fetch settle before delivering live SSE updates
      if (!badgesServed) {
        await new Promise((r) => setTimeout(r, 150));
      } else {
        await new Promise((r) => setTimeout(r, 50));
      }
      const streamPayload = [
        'event: connected',
        'data: {"clientId":"admin-test-1"}',
        '',
        'event: badges-update',
        'data: {"unreadNotifications":7,"openComplaints":5,"pendingEnquiries":2}',
        '',
        'event: new_complaint',
        'data: {"id":"cmp-live-1","title":"Urgent AC outage in 302"}',
        '',
        '',
      ].join('\n');

      await route.fulfill({
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
        body: streamPayload,
      });
    });

    await page.goto('/dashboard');
    await expect(page).toHaveURL('/dashboard');

    // Verify SSE endpoint was actually requested with the admin token
    await expect.poll(() => sseRequests).toBeGreaterThan(0);

    // Verify NotificationBell unread badge updated from 3 -> 7 via badges-update SSE event
    const notificationButton = page.getByRole('button', { name: 'Notifications' });
    await expect(notificationButton).toContainText('7', { timeout: 10000 });

    // Verify dashboard refetched stats in response to new_complaint SSE event and updated the DOM
    await expect.poll(() => statsFetchCount, { timeout: 10000 }).toBeGreaterThan(1);
    await expect(page.getByText('Urgent AC outage in 302')).toBeVisible({ timeout: 10000 });
  });
});
