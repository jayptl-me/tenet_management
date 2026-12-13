import { test, expect } from '@playwright/test';
import { apiSuccess, fulfillJson, mockApi, setupAdminPage } from './fixtures/admin';

/**
 * The tenant directory, onboarding form, detail page, and edit page.
 *
 * Uses the shared admin fixture to seed pg-auth-storage and stub shell routes,
 * with per-test page.route interception using the standard { success, data, meta }
 * API envelope.
 */
const tenantRow = {
  _id: 'tenant-1',
  user: { name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
  userId: { _id: 'user-1', name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
  room: { _id: 'room-101', roomNumber: '101', floor: { _id: 'floor-1', label: '1st Floor' } },
  roomId: { _id: 'room-101', roomNumber: '101', floor: { _id: 'floor-1', label: '1st Floor' } },
  bedId: 'A',
  status: 'active',
  monthlyRent: 8000,
  depositPaid: 16000,
  depositAmount: 16000,
  moveInDate: '2026-01-01T00:00:00.000Z',
  emergencyContact: { name: 'Ramesh Verma', phone: '+919876543211', relation: 'Father' },
  kycVerified: false,
  isActive: true,
};

test.describe('Admin Tenant Management & Onboarding Flow', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
  });

  test('displays tenant list with search and filters', async ({ page }) => {
    await mockApi(page, 'tenants?*', async (route) => {
      await fulfillJson(route, apiSuccess([tenantRow], { total: 1 }));
    });

    await page.goto('/tenants');

    // The filter bar: the search box and the status filter.
    await expect(page.getByPlaceholder('Search by name...')).toBeVisible();
    await expect(page.getByRole('combobox').first()).toBeVisible();

    // The seeded row. The desktop table is the visible one at this viewport,
    // so the assertion is scoped to a table cell.
    await expect(page.getByRole('cell', { name: 'Amit Verma' })).toBeVisible();
    await expect(page.getByRole('cell', { name: /101/ })).toBeVisible();
  });

  test('validates required fields on tenant onboarding form', async ({ page }) => {
    await mockApi(page, 'rooms?isActive=true', async (route) => {
      await fulfillJson(route, apiSuccess([]));
    });

    await page.goto('/tenants/new');

    // The browser blocks a submit with empty required fields before the app
    // sees it, so the native validation is switched off to let the form run
    // its own schema.
    await page
      .locator('form')
      .first()
      .evaluate((form) => {
        (form as HTMLFormElement).noValidate = true;
      });

    await page.click('button[type="submit"]');

    await expect(page.getByText('Name must be at least 2 characters')).toBeVisible();
    await expect(page.getByText('Invalid email')).toBeVisible();
    await expect(page.getByText('Phone is required')).toBeVisible();
  });

  test('renders tenant detail page with resident profile and dues', async ({ page }) => {
    await mockApi(page, 'tenants/tenant-1', async (route) => {
      await fulfillJson(route, apiSuccess(tenantRow));
    });
    await mockApi(page, 'tenants/tenant-1/dues', async (route) => {
      await fulfillJson(route, apiSuccess({ totalDue: 8000, unpaidInvoices: [] }));
    });

    await page.goto('/tenants/tenant-1');

    await expect(page.getByRole('heading', { level: 1, name: 'Amit Verma' })).toBeVisible();
    await expect(page.getByText('What the resident owes')).toBeVisible();
    await expect(page.getByText('Documents and KYC')).toBeVisible();
  });

  test('hydrates tenant edit form and submits updates', async ({ page }) => {
    let submittedPayload: Record<string, unknown> | null = null;

    await mockApi(page, 'tenants/tenant-1', async (route) => {
      if (route.request().method() === 'PUT') {
        submittedPayload = route.request().postDataJSON() as Record<string, unknown>;
        await fulfillJson(route, apiSuccess({ ...tenantRow, ...submittedPayload }));
        return;
      }
      await fulfillJson(route, apiSuccess(tenantRow));
    });
    await mockApi(page, 'rooms?*', async (route) => {
      await fulfillJson(
        route,
        apiSuccess([
          {
            _id: 'room-101',
            roomNumber: '101',
            floor: { label: '1st Floor' },
            sharingType: 2,
            monthlyRent: 8000,
            beds: [
              { bedId: 'A', isOccupied: true },
              { bedId: 'B', isOccupied: false },
            ],
          },
        ]),
      );
    });
    await mockApi(page, 'rooms/room-101', async (route) => {
      await fulfillJson(
        route,
        apiSuccess({
          _id: 'room-101',
          roomNumber: '101',
          beds: [
            { bedId: 'A', isOccupied: true },
            { bedId: 'B', isOccupied: false },
          ],
        }),
      );
    });

    await page.goto('/tenants/tenant-1/edit');

    await expect(page.getByRole('heading', { name: 'Edit Tenant' })).toBeVisible();
    await expect(page.locator('input[name="name"]')).toHaveValue('Amit Verma');
    await expect(page.locator('input[name="email"]')).toHaveValue('amit@example.com');

    await page.locator('input[name="name"]').fill('Amit K. Verma');
    await page.getByRole('button', { name: 'Save Changes' }).click();

    await expect.poll(() => submittedPayload).not.toBeNull();
  });
});
