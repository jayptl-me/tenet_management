import type { Page, Route } from '@playwright/test';

export const AUTH_STORAGE_KEY = 'pg-auth-storage';

export interface MockAdminUser {
  id: string;
  _id: string;
  name: string;
  email: string;
  role: 'admin';
  isActive: boolean;
}

export const DEFAULT_ADMIN_USER: MockAdminUser = {
  id: 'admin-001',
  _id: 'admin-001',
  name: 'Super Admin',
  email: 'admin@sunrisepg.in',
  role: 'admin',
  isActive: true,
};

export const DEFAULT_ADMIN_SESSION = {
  state: {
    user: DEFAULT_ADMIN_USER,
    accessToken: 'mock_valid_admin_token',
    refreshToken: 'mock_valid_refresh_token',
    isAuthenticated: true,
  },
  version: 0,
};

export const DEFAULT_PUBLIC_APP_CONFIG = {
  pgName: 'Sunrise PG',
  tagline: 'Your home, your space.',
  country: 'IN',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  primaryColor: '#f59e0b',
  amenities: ['High-Speed WiFi', 'Washing Machine', 'RO Water', 'Housekeeping'],
  roomPricing: {
    sharing2: 8000,
    sharing3: 6500,
    sharing4: 5000,
  },
  landingHeroHeadline: 'Premium PG Living, Effortlessly Managed',
  landingHeroSubline:
    'Safe, comfortable, and well-managed paying guest accommodations with transparent billing.',
  testimonials: [
    {
      name: 'Rahul Sharma',
      occupation: 'Software Engineer',
      rating: 5,
      quote: 'Clean rooms and prompt management.',
    },
  ],
  features: {
    attendanceEnabled: true,
    laundryEnabled: true,
    messEnabled: true,
    messFeedbackEnabled: true,
    visitorManagementEnabled: true,
    guardianPortalEnabled: true,
    noticeBoardEnabled: true,
    emergencyAlertsEnabled: true,
  },
};

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function apiSuccess<T>(data: T, meta?: Partial<PaginationMeta>) {
  if (meta) {
    const total = meta.total ?? (Array.isArray(data) ? data.length : 1);
    const limit = meta.limit ?? 25;
    const page = meta.page ?? 1;
    const totalPages = meta.totalPages ?? Math.max(1, Math.ceil(total / limit));
    return {
      success: true,
      data,
      meta: { total, page, limit, totalPages },
    };
  }
  return { success: true, data };
}

export function apiError(message: string, code = 'INTERNAL_ERROR') {
  return {
    success: false,
    error: { code, message },
  };
}

export async function fulfillJson(route: Route, body: unknown, status = 200): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

export async function seedAdminSession(
  page: Page,
  userOverrides: Partial<MockAdminUser> = {},
): Promise<void> {
  const session = {
    ...DEFAULT_ADMIN_SESSION,
    state: {
      ...DEFAULT_ADMIN_SESSION.state,
      user: { ...DEFAULT_ADMIN_USER, ...userOverrides },
    },
  };

  await page.addInitScript(
    (payload: { key: string; value: string }) => {
      localStorage.setItem(payload.key, payload.value);
    },
    { key: AUTH_STORAGE_KEY, value: JSON.stringify(session) },
  );
}

export interface AdminShellStubOptions {
  user?: Partial<MockAdminUser>;
  badges?: Partial<{
    unreadNotifications: number;
    openComplaints: number;
    pendingEnquiries: number;
    pendingVerification: number;
  }>;
  appConfig?: Record<string, unknown>;
}

/**
 * Registers baseline admin-shell API route stubs in Playwright's LIFO order.
 * Registering the catch-all first ensures specific `page.route(...)` handlers
 * registered inside individual tests always take precedence.
 */
export async function stubAdminShell(
  page: Page,
  options: AdminShellStubOptions = {},
): Promise<void> {
  const user = { ...DEFAULT_ADMIN_USER, ...options.user };
  const badges = {
    unreadNotifications: 0,
    openComplaints: 0,
    pendingEnquiries: 0,
    pendingVerification: 0,
    ...options.badges,
  };
  const appConfig = { ...DEFAULT_PUBLIC_APP_CONFIG, ...options.appConfig };

  // Catch-all fallback so auxiliary shell queries never fail with ECONNREFUSED.
  await page.route('**/api/v1/**', async (route) => {
    await fulfillJson(route, apiSuccess([], { total: 0 }));
  });

  await page.route('**/api/v1/sse/**', (route) => route.abort());

  await page.route('**/auth/refresh', async (route) => {
    await fulfillJson(
      route,
      apiSuccess({
        accessToken: 'mock_valid_admin_token',
        refreshToken: 'mock_valid_refresh_token',
      }),
    );
  });

  await page.route('**/auth/me', async (route) => {
    await fulfillJson(route, apiSuccess(user));
  });

  await page.route('**/dashboard/badges**', async (route) => {
    await fulfillJson(route, apiSuccess(badges));
  });

  await page.route('**/app-config', async (route) => {
    if (route.request().method() === 'GET') {
      await fulfillJson(route, apiSuccess(appConfig));
      return;
    }
    await route.fallback();
  });
}

export async function setupAdminPage(
  page: Page,
  options: AdminShellStubOptions = {},
): Promise<void> {
  await seedAdminSession(page, options.user);
  await stubAdminShell(page, options);
}

/**
 * Intercepts an API endpoint under `/api/v1/` by matching `url.pathname`, so
 * query parameters always match, list routes never collide with `/:id` detail
 * routes, and Next.js page navigations are never intercepted.
 */
export async function mockApi(
  page: Page,
  pathPattern: string,
  handler: (route: Route) => Promise<void> | void,
): Promise<void> {
  const cleaned = pathPattern.replace(/^\/+/, '').split('?')[0] ?? '';
  const target = `/api/v1/${cleaned}`;
  if (cleaned.endsWith('/*')) {
    const prefix = target.slice(0, -1);
    await page.route((url) => url.pathname.startsWith(prefix), handler);
    return;
  }
  await page.route((url) => url.pathname === target, handler);
}
