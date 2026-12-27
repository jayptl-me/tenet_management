import type { Page, Route } from '@playwright/test';

const adminUser = {
  id: 'admin-001',
  name: 'Super Admin',
  email: 'admin@sunrisepg.in',
  role: 'admin',
  isActive: true,
};

const accessToken = 'mock_valid_admin_token';
const refreshToken = 'mock_valid_refresh_token';

const adminSession = {
  state: {
    user: adminUser,
    accessToken,
    refreshToken,
    isAuthenticated: true,
  },
  version: 0,
};

async function fulfillAuth(route: Route, data: unknown): Promise<void> {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data }),
  });
}

/** Answer auth and shell API requests with the envelopes the API returns. */
export async function mockAdminApi(page: Page): Promise<void> {
  await page.route('**/api/v1/health', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'ok', mongodb: 'connected' }),
    });
  });
  await page.route('**/api/v1/app-config', async (route) => fulfillAuth(route, {}));
  await page.route('**/dashboard/badges', async (route) =>
    fulfillAuth(route, { unreadNotifications: 0, openComplaints: 0, pendingEnquiries: 0 }),
  );
  await page.route('**/api/v1/sse/**', (route) => route.abort());
  await page.route('**/auth/login', async (route) => {
    await fulfillAuth(route, { user: adminUser, accessToken, refreshToken });
  });
  await page.route('**/auth/me', async (route) => {
    await fulfillAuth(route, adminUser);
  });
  await page.route('**/auth/refresh', async (route) => {
    await fulfillAuth(route, { user: adminUser, accessToken, refreshToken });
  });
}

/** Wait through the intentional cold-load identity verification before assertions. */
export async function gotoAdminPage(
  page: Page,
  url: string,
  options?: Parameters<Page['goto']>[1],
): Promise<void> {
  const confirmed = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname.endsWith('/auth/me') &&
      response.status() === 200,
  );
  await Promise.all([page.goto(url, options), confirmed]);
}

/** Seed the persisted admin and answer every cold-load session check. */
export async function mockAdminSession(page: Page): Promise<void> {
  await mockAdminApi(page);
  await page.addInitScript((session) => {
    localStorage.setItem('pg-auth-storage', JSON.stringify(session));
  }, adminSession);
}
