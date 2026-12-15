import { test, expect } from '@playwright/test';
import { apiSuccess, fulfillJson, mockApi, setupAdminPage } from './fixtures/admin';

const FLOOR = {
  _id: 'floor-1',
  floorNumber: 1,
  label: '1st Floor',
  totalRooms: 4,
  isActive: true,
  amenities: { wifiRouters: 1, washingMachines: 1, waterCoolers: 1 },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const ROOM = {
  _id: 'room-101',
  roomNumber: '101',
  floorId: FLOOR,
  floor: FLOOR,
  sharingType: 2,
  monthlyRent: 8500,
  description: 'Corner double-sharing room',
  isActive: true,
  beds: [
    { bedId: 'A', isOccupied: true, tenantId: 'tenant-1', tenantName: 'Amit Verma' },
    { bedId: 'B', isOccupied: false },
  ],
  photoUrls: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const TENANT_REF = {
  _id: 'tenant-1',
  user: { _id: 'user-1', name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
  userId: { _id: 'user-1', name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
  room: { _id: 'room-101', roomNumber: '101', floor: { _id: 'floor-1', label: '1st Floor' } },
  roomId: { _id: 'room-101', roomNumber: '101', floor: { _id: 'floor-1', label: '1st Floor' } },
  bedId: 'A',
  status: 'active',
  monthlyRent: 8500,
  isActive: true,
};

const GUARDIAN = {
  _id: 'guardian-1',
  name: 'Ramesh Verma',
  phone: '+919876543299',
  email: 'ramesh@example.com',
  relation: 'Father',
  tenantId: TENANT_REF,
  isPrimary: true,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

test.describe('Residents Domain CRUD (rooms, floors, guardians)', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
  });

  test('rooms: list, create validation, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'floors', async (route) => {
      await fulfillJson(route, apiSuccess([FLOOR], { total: 1 }));
    });
    await mockApi(page, 'rooms', async (route) => {
      if (route.request().method() === 'POST') {
        await fulfillJson(route, apiSuccess(ROOM), 201);
        return;
      }
      await fulfillJson(route, apiSuccess([ROOM], { total: 1 }));
    });
    await mockApi(page, 'rooms/room-101', async (route) => {
      await fulfillJson(route, apiSuccess(ROOM));
    });

    // 1. List
    await page.goto('/rooms');
    await expect(page.getByRole('heading', { level: 1, name: 'Rooms' })).toBeVisible();
    await expect(page.locator('table').getByText(/101/).first()).toBeVisible();

    // 2. Create form validation
    await page.goto('/rooms/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New Room' })).toBeVisible();
    await page
      .locator('form')
      .first()
      .evaluate((form) => {
        (form as HTMLFormElement).noValidate = true;
      });
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('input[name="roomNumber"]')).toBeVisible();

    // 3. Detail
    await page.goto('/rooms/room-101');
    await expect(page.getByRole('heading', { level: 1, name: /Room 101/ })).toBeVisible();
    await expect(page.getByText('The beds of this room')).toBeVisible();

    // 4. Edit hydration
    await page.goto('/rooms/room-101/edit');
    await expect(page.locator('input[name="roomNumber"]')).toHaveValue('101');
    await expect(page.locator('input[name="monthlyRent"]')).toHaveValue('8500');
  });

  test('floors: list, create submit, detail, and edit hydration', async ({ page }) => {
    let createdFloor: Record<string, unknown> | null = null;

    await mockApi(page, 'floors/overview', async (route) => {
      await fulfillJson(
        route,
        apiSuccess([
          {
            ...FLOOR,
            stats: {
              activeRooms: 1,
              totalBeds: 2,
              occupiedBeds: 1,
              vacantBeds: 1,
              occupancyPct: 50,
              potentialRent: 17000,
              services: { operational: 2, degraded: 0, down: 0, openComplaints: 0 },
            },
            beds: [
              { bedId: 'A', isOccupied: true },
              { bedId: 'B', isOccupied: false },
            ],
          },
        ]),
      );
    });
    await mockApi(page, 'floors', async (route) => {
      if (route.request().method() === 'POST') {
        createdFloor = route.request().postDataJSON() as Record<string, unknown>;
        await fulfillJson(route, apiSuccess({ ...FLOOR, _id: 'floor-2', ...createdFloor }), 201);
        return;
      }
      await fulfillJson(route, apiSuccess([FLOOR], { total: 1 }));
    });
    await mockApi(page, 'floors/floor-1', async (route) => {
      await fulfillJson(route, apiSuccess(FLOOR));
    });
    await mockApi(page, 'floors/floor-1/rooms', async (route) => {
      await fulfillJson(
        route,
        apiSuccess({
          rooms: [ROOM],
          stats: { activeRooms: 1, totalRooms: 1, totalBeds: 2, occupiedBeds: 1, vacantBeds: 1 },
        }),
      );
    });

    // 1. List
    await page.goto('/floors');
    await expect(page.getByRole('heading', { level: 1, name: 'Floors' })).toBeVisible();
    await expect(page.locator('main').getByText('1st Floor').first()).toBeVisible();

    // 2. Create submit
    await page.goto('/floors/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New Floor' })).toBeVisible();
    await page.locator('input[name="label"]').fill('2nd Floor');
    await page.locator('input[name="floorNumber"]').fill('2');
    await page.locator('button[type="submit"]').click();
    await expect.poll(() => createdFloor).not.toBeNull();

    // 3. Detail
    await page.goto('/floors/floor-1');
    await expect(page.getByRole('heading', { level: 1, name: '1st Floor' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The floor' })).toBeVisible();

    // 4. Edit hydration
    await page.goto('/floors/floor-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: /Edit 1st Floor/ })).toBeVisible();
    await expect(page.locator('input[name="label"]')).toHaveValue('1st Floor');
  });

  test('guardians: list, create validation, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'guardians', async (route) => {
      await fulfillJson(route, apiSuccess([GUARDIAN], { total: 1 }));
    });
    await mockApi(page, 'guardians/guardian-1', async (route) => {
      await fulfillJson(route, apiSuccess(GUARDIAN));
    });
    await mockApi(page, 'tenants', async (route) => {
      await fulfillJson(route, apiSuccess([TENANT_REF], { total: 1 }));
    });
    await mockApi(page, 'tenants/tenant-1', async (route) => {
      await fulfillJson(route, apiSuccess(TENANT_REF));
    });
    await mockApi(page, 'tenants/tenant-1/dues', async (route) => {
      await fulfillJson(route, apiSuccess({ totalDue: 0, unpaidInvoices: [] }));
    });

    // 1. List
    await page.goto('/guardians');
    await expect(page.getByRole('heading', { level: 1, name: 'Guardians' })).toBeVisible();
    await expect(page.locator('table').getByText('Ramesh Verma').first()).toBeVisible();

    // 2. Create form validation
    await page.goto('/guardians/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New Guardian' })).toBeVisible();
    await page
      .locator('form')
      .first()
      .evaluate((form) => {
        (form as HTMLFormElement).noValidate = true;
      });
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('input[name="name"]')).toBeVisible();

    // 3. Detail
    await page.goto('/guardians/guardian-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Ramesh Verma' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The resident they pay for' })).toBeVisible();

    // 4. Edit hydration
    await page.goto('/guardians/guardian-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: 'Edit Guardian' })).toBeVisible();
    await expect(page.locator('input[name="name"]')).toHaveValue('Ramesh Verma');
    await expect(page.locator('input[name="email"]')).toHaveValue('ramesh@example.com');
  });
});
