import { test, expect } from '@playwright/test';
import { apiSuccess, fulfillJson, mockApi, setupAdminPage } from './fixtures/admin';

const FLOOR = {
  _id: 'floor-1',
  floorNumber: 1,
  label: '1st Floor',
  totalRooms: 4,
  isActive: true,
};

const ROOM = {
  _id: 'room-101',
  roomNumber: '101',
  floorId: FLOOR,
  floor: FLOOR,
  sharingType: 2,
  monthlyRent: 8000,
  isActive: true,
  beds: [{ bedId: 'A', isOccupied: true }],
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

const SERVICE = {
  _id: 'service-1',
  name: '1st Floor Fiber WiFi',
  type: 'wifi',
  floorId: FLOOR,
  status: 'operational',
  note: 'Router upgraded in October',
  lastUpdated: '2026-10-15T10:00:00.000Z',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-15T10:00:00.000Z',
};

const COMPLAINT = {
  _id: 'complaint-1',
  title: 'Leaking bathroom tap',
  description: 'Cold water tap in room 101 drips continuously.',
  category: 'plumbing',
  priority: 'high',
  status: 'open',
  tenantId: TENANT,
  roomId: ROOM,
  internalNotes: 'Plumber scheduled for tomorrow',
  createdAt: '2026-10-18T09:00:00.000Z',
  updatedAt: '2026-10-18T09:00:00.000Z',
};

const MACHINE = {
  _id: 'machine-1',
  machineNumber: 'WM-01',
  label: 'Front Loader 1st Floor',
  floorId: FLOOR,
  status: 'available',
  timerDuration: 45,
  notes: 'Use liquid detergent only',
  isActive: true,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const FLOOR_OVERVIEW = {
  ...FLOOR,
  stats: {
    activeRooms: 1,
    totalBeds: 2,
    occupiedBeds: 1,
    vacantBeds: 1,
    occupancyPct: 50,
    potentialRent: 16000,
    services: { operational: 1, degraded: 0, down: 0, openComplaints: 0 },
  },
  beds: [{ bedId: 'A', isOccupied: true }],
};

const LAUNDRY_SLOT = {
  _id: 'laundry-1',
  tenant: TENANT,
  tenantId: TENANT,
  machineId: MACHINE,
  date: '2026-10-20',
  slotDate: '2026-10-20',
  timeSlot: '08:00-09:00',
  slotTime: '08:00-09:00',
  items: 2,
  status: 'booked',
  bagCount: 2,
  notes: 'Delicate cycle',
  createdAt: '2026-10-19T12:00:00.000Z',
  updatedAt: '2026-10-19T12:00:00.000Z',
};

const MEAL_FEEDBACK = {
  _id: 'meal-1',
  tenant: TENANT,
  tenantId: TENANT,
  date: '2026-10-20',
  mealType: 'lunch',
  rating: 4,
  comment: 'Dal and paneer were fresh and warm.',
  createdAt: '2026-10-20T13:30:00.000Z',
  updatedAt: '2026-10-20T13:30:00.000Z',
};

const MENU = {
  _id: 'menu-1',
  date: '2026-12-12',
  isActive: true,
  meals: {
    breakfast: [{ name: 'Poha', description: 'With peanuts and sev', category: 'veg' }],
    lunch: [{ name: 'Rajma Chawal', description: 'Served with raita', category: 'veg' }],
    snacks: [{ name: 'Masala Chai', description: 'Ginger tea', category: 'beverage' }],
    dinner: [{ name: 'Paneer Butter Masala', description: 'With phulka', category: 'veg' }],
  },
  breakfast: [{ name: 'Poha', description: 'With peanuts and sev', category: 'veg' }],
  lunch: [{ name: 'Rajma Chawal', description: 'Served with raita', category: 'veg' }],
  snacks: [{ name: 'Masala Chai', description: 'Ginger tea', category: 'beverage' }],
  dinner: [{ name: 'Paneer Butter Masala', description: 'With phulka', category: 'veg' }],
  createdAt: '2026-10-19T10:00:00.000Z',
  updatedAt: '2026-10-19T10:00:00.000Z',
};

const ASSET = {
  _id: 'asset-1',
  name: 'Kent RO Purifier',
  category: 'appliance',
  status: 'working',
  location: '1st Floor Corridor',
  floorId: FLOOR,
  roomId: ROOM,
  quantity: 2,
  lowStockThreshold: 1,
  notes: 'Filter serviced every quarter',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-10T00:00:00.000Z',
};

test.describe('Facilities Domain CRUD', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
    await mockApi(page, 'floors/overview', async (route) => {
      await fulfillJson(route, apiSuccess([FLOOR_OVERVIEW]));
    });
    await mockApi(page, 'floors', async (route) => {
      await fulfillJson(route, apiSuccess([FLOOR], { total: 1 }));
    });
    await mockApi(page, 'rooms', async (route) => {
      await fulfillJson(route, apiSuccess([ROOM], { total: 1 }));
    });
    await mockApi(page, 'tenants', async (route) => {
      await fulfillJson(route, apiSuccess([TENANT], { total: 1 }));
    });
  });

  test('services: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'services', async (route) => {
      if (route.request().method() === 'POST') {
        await fulfillJson(route, apiSuccess(SERVICE), 201);
        return;
      }
      await fulfillJson(route, apiSuccess([SERVICE], { total: 1 }));
    });
    await mockApi(page, 'services/service-1', async (route) => {
      await fulfillJson(route, apiSuccess(SERVICE));
    });

    await page.goto('/services');
    await expect(page.getByRole('heading', { level: 1, name: /Service status/i })).toBeVisible();
    await expect(
      page
        .locator('main')
        .getByText(/1st Floor|WiFi|Wi-Fi/i)
        .first(),
    ).toBeVisible();

    await page.goto('/services/new');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();

    await page.goto('/services/service-1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/services/service-1/edit');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('textarea[name="note"], input[name="note"]').first()).toHaveValue(
      'Router upgraded in October',
    );
  });

  test('complaints: list, create validation, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'complaints/stats', async (route) => {
      await fulfillJson(route, apiSuccess({ byStatus: { open: 1 }, byCategory: { plumbing: 1 } }));
    });
    await mockApi(page, 'complaints', async (route) => {
      await fulfillJson(route, apiSuccess([COMPLAINT], { total: 1 }));
    });
    await mockApi(page, 'complaints/complaint-1', async (route) => {
      await fulfillJson(route, apiSuccess(COMPLAINT));
    });

    await page.goto('/complaints');
    await expect(page.getByRole('heading', { level: 1, name: /Complaints/i })).toBeVisible();
    await expect(page.locator('table').getByText('Leaking bathroom tap').first()).toBeVisible();

    await page.goto('/complaints/new');
    await expect(page.getByPlaceholder('Brief title for the complaint')).toBeVisible();
    await page
      .locator('form')
      .first()
      .evaluate((form) => {
        (form as HTMLFormElement).noValidate = true;
      });
    await page.locator('button[type="submit"]').click();
    await expect(page.getByPlaceholder('Brief title for the complaint')).toBeVisible();

    await page.goto('/complaints/complaint-1');
    await expect(
      page.getByRole('heading', { level: 1, name: /Leaking bathroom tap/ }),
    ).toBeVisible();

    await page.goto('/complaints/complaint-1/edit');
    await expect(page.locator('input[name="title"]')).toHaveValue('Leaking bathroom tap');
  });

  test('laundry: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'washing-machines', async (route) => {
      await fulfillJson(route, apiSuccess([MACHINE], { total: 1 }));
    });
    await mockApi(page, 'laundry-slots', async (route) => {
      await fulfillJson(route, apiSuccess([LAUNDRY_SLOT], { total: 1 }));
    });
    await mockApi(page, 'laundry-slots/laundry-1', async (route) => {
      await fulfillJson(route, apiSuccess(LAUNDRY_SLOT));
    });

    await page.goto('/laundry');
    await expect(page.getByRole('heading', { level: 1, name: /Laundry/i })).toBeVisible();
    await expect(page.locator('table').getByText('Amit Verma').first()).toBeVisible();

    await page.goto('/laundry/new');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();

    await page.goto('/laundry/laundry-1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/laundry/laundry-1/edit');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('textarea[name="notes"], input[name="notes"]').first()).toHaveValue(
      'Delicate cycle',
    );
  });

  test('washing-machines: list, create validation, detail, and edit hydration', async ({
    page,
  }) => {
    await mockApi(page, 'washing-machines', async (route) => {
      await fulfillJson(route, apiSuccess([MACHINE], { total: 1 }));
    });
    await mockApi(page, 'washing-machines/machine-1', async (route) => {
      await fulfillJson(route, apiSuccess(MACHINE));
    });

    await page.goto('/washing-machines');
    await expect(page.getByRole('heading', { level: 1, name: /Washing Machines/i })).toBeVisible();
    await expect(
      page
        .locator('main')
        .getByText(/WM-01|Front Loader/i)
        .first(),
    ).toBeVisible();

    await page.goto('/washing-machines/new');
    await expect(
      page.getByRole('heading', { level: 1, name: /New washing machine/i }),
    ).toBeVisible();
    await expect(page.locator('input[name="machineNumber"]')).toBeVisible();

    await page.goto('/washing-machines/machine-1');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/washing-machines/machine-1/edit');
    await expect(page.locator('input[name="label"]')).toHaveValue('Front Loader 1st Floor');
  });

  test('meals: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'meals/feedback', async (route) => {
      await fulfillJson(route, apiSuccess([MEAL_FEEDBACK], { total: 1 }));
    });
    await mockApi(page, 'meals/summary', async (route) => {
      await fulfillJson(route, apiSuccess([]));
    });
    await mockApi(page, 'meals', async (route) => {
      await fulfillJson(route, apiSuccess([MEAL_FEEDBACK], { total: 1 }));
    });
    await mockApi(page, 'meals/meal-1', async (route) => {
      await fulfillJson(route, apiSuccess(MEAL_FEEDBACK));
    });

    await page.goto('/meals');
    await expect(page.getByRole('heading', { level: 1, name: /Meal feedback/i })).toBeVisible();
    await expect(page.locator('table').getByText('Amit Verma').first()).toBeVisible();

    await page.goto('/meals/new');
    await expect(
      page.getByRole('heading', { level: 1, name: /Record a meal rating/i }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save the rating' })).toBeVisible();

    await page.goto('/meals/meal-1');
    await expect(page.getByRole('heading', { level: 1, name: /Meal feedback/i })).toBeVisible();
    await expect(page.getByText('Dal and paneer were fresh and warm.')).toBeVisible();

    await page.goto('/meals/meal-1/edit');
    await expect(
      page.getByRole('heading', { level: 1, name: /Edit meal feedback/i }),
    ).toBeVisible();
    await expect(page.locator('textarea[name="comment"]')).toHaveValue(
      'Dal and paneer were fresh and warm.',
    );
  });

  test('menus: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'attendance/today', async (route) => {
      await fulfillJson(route, apiSuccess({ date: '2026-12-12' }));
    });
    await mockApi(page, 'menus', async (route) => {
      await fulfillJson(route, apiSuccess([MENU], { total: 1 }));
    });
    await mockApi(page, 'menus/menu-1', async (route) => {
      await fulfillJson(route, apiSuccess(MENU));
    });

    await page.goto('/menus');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page
        .locator('main')
        .getByText(/Poha|Rajma Chawal/i)
        .first(),
    ).toBeVisible();

    await page.goto('/menus/new');
    await expect(page.getByRole('heading', { level: 1, name: 'Plan a day' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save the day' })).toBeVisible();

    await page.goto('/menus/menu-1');
    await expect(page.getByText('The meals of this day')).toBeVisible();
    await expect(page.getByText('Rajma Chawal').first()).toBeVisible();

    await page.goto('/menus/menu-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: 'Change the day' })).toBeVisible();
    await expect(page.locator('input[name="breakfast.0.name"]')).toHaveValue('Poha');
  });

  test('assets: list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'assets', async (route) => {
      await fulfillJson(route, apiSuccess([ASSET], { total: 1 }));
    });
    await mockApi(page, 'assets/asset-1', async (route) => {
      await fulfillJson(route, apiSuccess(ASSET));
    });

    await page.goto('/assets');
    await expect(page.getByRole('heading', { level: 1, name: /Assets/i })).toBeVisible();
    await expect(page.locator('table').getByText('Kent RO Purifier').first()).toBeVisible();

    await page.goto('/assets/new');
    await expect(page.getByRole('heading', { level: 1, name: 'Register an asset' })).toBeVisible();
    await expect(page.locator('input[name="name"]')).toBeVisible();

    await page.goto('/assets/asset-1');
    await expect(page.getByRole('heading', { level: 1, name: 'Kent RO Purifier' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'The asset' })).toBeVisible();

    await page.goto('/assets/asset-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: 'Edit asset' })).toBeVisible();
    await expect(page.locator('input[name="name"]')).toHaveValue('Kent RO Purifier');
    await expect(page.locator('input[name="location"]')).toHaveValue('1st Floor Corridor');
  });
});
