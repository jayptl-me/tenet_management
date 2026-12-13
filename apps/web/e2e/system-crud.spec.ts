import { test, expect } from '@playwright/test';
import { apiSuccess, fulfillJson, mockApi, setupAdminPage } from './fixtures/admin';

const ROOM = {
  _id: 'room-101',
  roomNumber: '101',
  floor: { _id: 'floor-1', label: '1st Floor' },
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

const ATTENDANCE_RECORD = {
  _id: 'att-1',
  tenantId: TENANT,
  tenant: TENANT,
  date: '2026-10-20',
  status: 'present',
  checkInTime: '2026-10-20T08:30:00.000Z',
  checkOutTime: '2026-10-20T21:15:00.000Z',
  notes: 'Verified at front desk',
  createdAt: '2026-10-20T08:30:00.000Z',
  updatedAt: '2026-10-20T21:15:00.000Z',
};

const LEAVE_RECORD = {
  _id: 'leave-1',
  tenantId: TENANT,
  tenant: TENANT,
  startDate: '2026-10-25',
  endDate: '2026-10-28',
  reason: 'Visiting hometown for Diwali',
  status: 'pending',
  createdAt: '2026-10-18T10:00:00.000Z',
  updatedAt: '2026-10-18T10:00:00.000Z',
};

test.describe('System Domain CRUD (attendance, leaves)', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
    await mockApi(page, 'tenants', async (route) => {
      await fulfillJson(route, apiSuccess([TENANT], { total: 1 }));
    });
    await mockApi(page, 'tenants/tenant-1', async (route) => {
      await fulfillJson(route, apiSuccess(TENANT));
    });
  });

  test('attendance: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'attendance/today', async (route) => {
      await fulfillJson(route, apiSuccess({ date: '2026-10-20' }));
    });
    await mockApi(page, 'attendance', async (route) => {
      await fulfillJson(route, apiSuccess([ATTENDANCE_RECORD], { total: 1 }));
    });
    await mockApi(page, 'attendance/att-1', async (route) => {
      await fulfillJson(route, apiSuccess(ATTENDANCE_RECORD));
    });

    await page.goto('/attendance');
    await expect(page.getByRole('heading', { level: 1, name: /Attendance/i })).toBeVisible();
    await expect(page.locator('main').getByText('Amit Verma').first()).toBeVisible();

    await page.goto('/attendance/new');
    await expect(page.getByRole('heading', { level: 1, name: 'Mark attendance' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Write the record' })).toBeVisible();

    await page.goto('/attendance/att-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Attendance record' })).toBeVisible();

    await page.goto('/attendance/att-1/edit');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Correct an attendance record' }),
    ).toBeVisible();
    await expect(page.locator('textarea[name="notes"]')).toHaveValue('Verified at front desk');
  });

  test('leaves: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'leaves', async (route) => {
      await fulfillJson(route, apiSuccess([LEAVE_RECORD], { total: 1 }));
    });
    await mockApi(page, 'leaves/leave-1', async (route) => {
      await fulfillJson(route, apiSuccess(LEAVE_RECORD));
    });

    await page.goto('/leaves');
    await expect(page.getByRole('heading', { level: 1, name: /Leave/i })).toBeVisible();
    await expect(page.locator('main').getByText('Amit Verma').first()).toBeVisible();

    await page.goto('/leaves/new');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByPlaceholder('Reason for the leave...')).toBeVisible();

    await page.goto('/leaves/leave-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Leave request' })).toBeVisible();
    await expect(page.getByText('Visiting hometown for Diwali')).toBeVisible();

    await page.goto('/leaves/leave-1/edit');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Decide on this leave' }),
    ).toBeVisible();
  });
});
