import { test, expect } from '@playwright/test';
import { apiSuccess, fulfillJson, mockApi, setupAdminPage } from './fixtures/admin';

const FLOOR = { _id: 'floor-1', floorNumber: 1, label: '1st Floor', totalRooms: 4, isActive: true };
const ROOM = {
  _id: 'room-101',
  roomNumber: '101',
  floorId: FLOOR,
  floor: FLOOR,
  sharingType: 2,
  monthlyRent: 8000,
  isActive: true,
};
const TENANT = {
  _id: 'tenant-1',
  user: { _id: 'user-1', name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
  userId: { _id: 'user-1', name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
  room: ROOM,
  roomId: ROOM,
  bedId: 'A',
  status: 'active',
  monthlyRent: 8000,
  isActive: true,
};

const NOTICE = {
  _id: 'notice-1',
  title: 'Water Tank Cleaning Schedule',
  content: 'Overhead tank cleaning on Sunday from 10 AM to 1 PM.',
  category: 'maintenance',
  priority: 'high',
  isPinned: true,
  isActive: true,
  targetAudience: 'all',
  createdBy: { _id: 'admin-001', name: 'Super Admin' },
  createdAt: '2026-10-15T09:00:00.000Z',
  updatedAt: '2026-10-15T09:00:00.000Z',
};

const NOTIFICATION = {
  _id: 'notif-1',
  id: 'notif-1',
  title: 'October Rent Reminder',
  body: 'Please clear October dues before the 10th.',
  message: 'Please clear October dues before the 10th.',
  type: 'payment_reminder',
  targetType: 'all',
  targetIds: [],
  recipientUserIds: ['user-1'],
  unreadBy: [],
  isRead: false,
  sentAt: '2026-10-05T08:00:00.000Z',
  createdAt: '2026-10-05T08:00:00.000Z',
  updatedAt: '2026-10-05T08:00:00.000Z',
};

const ENQUIRY = {
  _id: 'enquiry-1',
  name: 'Ravi Kumar',
  phone: '+919876543219',
  email: 'ravi@example.com',
  preferredSharing: 2,
  message: 'Looking for a 2-sharing room from next month.',
  notes: 'Scheduled room tour on Friday',
  source: 'website',
  status: 'new',
  createdAt: '2026-10-18T11:00:00.000Z',
  updatedAt: '2026-10-18T11:00:00.000Z',
};

const VISITOR = {
  _id: 'visitor-1',
  visitorName: 'Suresh Nair',
  name: 'Suresh Nair',
  visitorPhone: '+919876543288',
  phone: '+919876543288',
  purpose: 'Family visit',
  tenantId: TENANT,
  tenant: TENANT,
  status: 'approved',
  expectedArrival: '2026-10-20T15:00:00.000Z',
  passCode: 'VP-2026-001',
  createdAt: '2026-10-19T14:00:00.000Z',
  updatedAt: '2026-10-19T14:00:00.000Z',
};

test.describe('Engagement Domain CRUD (notices, notifications, enquiries, visitors)', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
    await mockApi(page, 'tenants', async (route) => {
      await fulfillJson(route, apiSuccess([TENANT], { total: 1 }));
    });
    await mockApi(page, 'tenants/tenant-1', async (route) => {
      await fulfillJson(route, apiSuccess(TENANT));
    });
  });

  test('notices: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'notices', async (route) => {
      if (route.request().method() === 'POST') {
        await fulfillJson(route, apiSuccess(NOTICE), 201);
        return;
      }
      await fulfillJson(route, apiSuccess([NOTICE], { total: 1 }));
    });
    await mockApi(page, 'notices/notice-1', async (route) => {
      await fulfillJson(route, apiSuccess(NOTICE));
    });

    await page.goto('/notices');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.locator('table').getByText('Water Tank Cleaning Schedule').first(),
    ).toBeVisible();

    await page.goto('/notices/new');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();

    await page.goto('/notices/notice-1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.locator('main').getByText('Water Tank Cleaning Schedule').first(),
    ).toBeVisible();

    await page.goto('/notices/notice-1/edit');
    await expect(page.locator('input[name="title"]')).toHaveValue('Water Tank Cleaning Schedule');
  });

  test('notifications: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'notifications', async (route) => {
      await fulfillJson(route, apiSuccess([NOTIFICATION], { total: 1 }));
    });
    await mockApi(page, 'notifications/notif-1', async (route) => {
      await fulfillJson(route, apiSuccess(NOTIFICATION));
    });

    await page.goto('/notifications');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('table').getByText('October Rent Reminder').first()).toBeVisible();

    await page.goto('/notifications/new');
    await expect(page).toHaveURL(/\/notifications\?tab=compose/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/notifications/notif-1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/notifications/notif-1/edit');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('enquiries: list, create submit, detail, and edit hydration', async ({ page }) => {
    let createdEnquiry: Record<string, unknown> | null = null;

    await mockApi(page, 'enquiries/stats', async (route) => {
      await fulfillJson(
        route,
        apiSuccess({
          byStatus: { new: 1, contacted: 0, visited: 0, converted: 0, rejected: 0 },
          bySource: { website: 1, walk_in: 0, referral: 0, phone: 0, other: 0 },
          total: 1,
          conversionRate: 0,
        }),
      );
    });
    await mockApi(page, 'enquiries', async (route) => {
      if (route.request().method() === 'POST') {
        createdEnquiry = route.request().postDataJSON() as Record<string, unknown>;
        await fulfillJson(
          route,
          apiSuccess({ ...ENQUIRY, _id: 'enquiry-2', ...createdEnquiry }),
          201,
        );
        return;
      }
      await fulfillJson(route, apiSuccess([ENQUIRY], { total: 1 }));
    });
    await mockApi(page, 'enquiries/enquiry-1', async (route) => {
      await fulfillJson(route, apiSuccess(ENQUIRY));
    });

    await page.goto('/enquiries');
    await expect(page.getByRole('heading', { level: 1, name: /Enquiries/i })).toBeVisible();
    await expect(page.locator('table').getByText('Ravi Kumar').first()).toBeVisible();

    await page.goto('/enquiries/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New Enquiry' })).toBeVisible();
    await page.locator('input[name="name"]').fill('Kiran Patel');
    await page.locator('input[name="phone"]').fill('+919876543222');
    await page.getByRole('button', { name: 'Save Enquiry' }).click();
    await expect.poll(() => createdEnquiry).not.toBeNull();

    await page.goto('/enquiries/enquiry-1');
    await expect(
      page.getByRole('heading', { level: 1, name: /Enquiry from Ravi Kumar/ }),
    ).toBeVisible();

    await page.goto('/enquiries/enquiry-1/edit');
    await expect(page.locator('input[name="name"]')).toHaveValue('Ravi Kumar');
  });

  test('visitors: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'visitors', async (route) => {
      await fulfillJson(route, apiSuccess([VISITOR], { total: 1 }));
    });
    await mockApi(page, 'visitors/visitor-1', async (route) => {
      await fulfillJson(route, apiSuccess(VISITOR));
    });

    await page.goto('/visitors');
    await expect(page.getByRole('heading', { level: 1, name: /Visitors/i })).toBeVisible();
    await expect(page.locator('table').getByText('Suresh Nair').first()).toBeVisible();

    await page.goto('/visitors/new');
    await expect(page.getByRole('heading', { level: 1, name: 'Register Visitor' })).toBeVisible();
    await expect(page.locator('input[name="visitorName"]')).toBeVisible();

    await page.goto('/visitors/visitor-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Suresh Nair' })).toBeVisible();

    await page.goto('/visitors/visitor-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: 'Edit Visitor' })).toBeVisible();
    await expect(page.locator('input[name="visitorName"]')).toHaveValue('Suresh Nair');
  });
});
