import { test, expect } from '@playwright/test';
import { apiSuccess, fulfillJson, mockApi, setupAdminPage } from './fixtures/admin';

const TENANT = {
  _id: 'tenant-1',
  user: { _id: 'user-1', name: 'Neha Gupta', email: 'neha@example.com', phone: '+919876543216' },
  userId: { _id: 'user-1', name: 'Neha Gupta', email: 'neha@example.com', phone: '+919876543216' },
  room: { _id: 'room-101', roomNumber: '101', floor: { _id: 'floor-1', label: '1st Floor' } },
  roomId: { _id: 'room-101', roomNumber: '101', floor: { _id: 'floor-1', label: '1st Floor' } },
  bedId: 'A',
  status: 'active',
  monthlyRent: 8000,
  isActive: true,
};

const INVOICE = {
  _id: 'invoice-1',
  invoiceNumber: 'INV-2026-0001',
  tenantId: TENANT,
  month: '2026-10',
  rentAmount: 8000,
  electricityAmount: 650,
  otherCharges: 0,
  totalAmount: 8650,
  paidAmount: 0,
  balanceDue: 8650,
  status: 'sent',
  dueDate: '2026-10-10T00:00:00.000Z',
  lineItems: [
    { description: 'Monthly Room Rent', amount: 8000 },
    { description: 'Electricity Share', amount: 650 },
  ],
  payments: [],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const PAYMENT = {
  _id: 'payment-1',
  tenantId: TENANT,
  invoiceId: {
    _id: 'invoice-1',
    invoiceNumber: 'INV-2026-0001',
    month: '2026-10',
    totalAmount: 8650,
    paidAmount: 4000,
    status: 'partial',
  },
  amount: 4000,
  type: 'rent',
  method: 'upi',
  status: 'pending_verification',
  transactionRef: 'UTR123456789',
  utrNumber: 'UTR123456789',
  paidAt: '2026-10-05T10:00:00.000Z',
  notes: 'Partial rent payment',
  createdAt: '2026-10-05T10:00:00.000Z',
  updatedAt: '2026-10-05T10:00:00.000Z',
};

const ROOM = {
  _id: 'room-101',
  roomNumber: '101',
  floor: { _id: 'floor-1', label: '1st Floor' },
  floorId: { _id: 'floor-1', label: '1st Floor' },
  sharingType: 2,
  monthlyRent: 8000,
  isActive: true,
  beds: [{ bedId: 'A', isOccupied: true }],
};

const ELECTRICITY_BILL = {
  _id: 'elec-1',
  month: '2026-10',
  totalBillAmount: 2400,
  status: 'draft',
  roomEntries: [
    {
      roomId: ROOM,
      previousReading: 100,
      currentReading: 300,
      unitsConsumed: 200,
      ratePerUnit: 12,
      totalCost: 2400,
      activeTenants: 2,
      costPerTenant: 1200,
    },
  ],
  notes: 'October meter cycle',
  varianceReason: '',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

test.describe('Finance Domain CRUD (payments, invoices, electricity)', () => {
  test.beforeEach(async ({ page }) => {
    await setupAdminPage(page);
  });

  test('payments: populated list, create submit, detail, and edit hydration', async ({ page }) => {
    let createdPayment: Record<string, unknown> | null = null;

    await mockApi(page, 'payments/offline', async (route) => {
      if (route.request().method() === 'POST') {
        createdPayment = route.request().postDataJSON() as Record<string, unknown>;
        await fulfillJson(
          route,
          apiSuccess({ ...PAYMENT, _id: 'payment-new', id: 'payment-new', ...createdPayment }),
          201,
        );
        return;
      }
      await route.fallback();
    });
    await mockApi(page, 'payments', async (route) => {
      await fulfillJson(route, apiSuccess([PAYMENT], { total: 1 }));
    });
    await mockApi(page, 'payments/payment-1', async (route) => {
      await fulfillJson(route, apiSuccess(PAYMENT));
    });
    await mockApi(page, 'invoices/invoice-1', async (route) => {
      await fulfillJson(route, apiSuccess({ ...INVOICE, balance: 8650 }));
    });
    await mockApi(page, 'tenants', async (route) => {
      await fulfillJson(route, apiSuccess([TENANT], { total: 1 }));
    });
    await mockApi(page, 'tenants/tenant-1', async (route) => {
      await fulfillJson(route, apiSuccess(TENANT));
    });
    await mockApi(page, 'tenants/tenant-1/dues', async (route) => {
      await fulfillJson(route, apiSuccess({ totalDue: 8650, unpaidInvoices: [INVOICE] }));
    });
    await mockApi(page, 'invoices', async (route) => {
      await fulfillJson(route, apiSuccess([INVOICE], { total: 1 }));
    });

    // 1. Populated list
    await page.goto('/payments');
    await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
    await expect(page.locator('table').getByText('Neha Gupta').first()).toBeVisible();
    await expect(page.locator('table').getByText(/4,000/).first()).toBeVisible();

    // 2. Create submit (/payments/new)
    await page.goto('/payments/new?tenantId=tenant-1&invoiceId=invoice-1');
    await expect(page.getByRole('button', { name: 'Record Payment' })).toBeVisible();
    await expect(page.locator('input[name="amount"]')).toHaveValue('8650');
    await page.locator('input[name="amount"]').fill('4000');
    await page.getByRole('button', { name: 'Record Payment' }).click();
    await expect.poll(() => createdPayment).not.toBeNull();

    // 3. Detail
    await page.goto('/payments/payment-1');
    await expect(page.getByText('Payment Information')).toBeVisible();
    await expect(page.getByText('UTR123456789').first()).toBeVisible();

    // 4. Edit hydration
    await page.goto('/payments/payment-1/edit');
    await expect(page.locator('input[name="amount"]')).toHaveValue('4000');
  });

  test('invoices: populated list, create form, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'invoices/aging', async (route) => {
      await fulfillJson(route, apiSuccess({ buckets: {}, totalOutstanding: 8650 }));
    });
    await mockApi(page, 'invoices/summary', async (route) => {
      await fulfillJson(
        route,
        apiSuccess({ month: '2026-10', collected: 0, expected: 8650, pending: 8650 }),
      );
    });
    await mockApi(page, 'invoices', async (route) => {
      await fulfillJson(route, apiSuccess([INVOICE], { total: 1 }));
    });
    await mockApi(page, 'invoices/invoice-1', async (route) => {
      await fulfillJson(route, apiSuccess(INVOICE));
    });
    await mockApi(page, 'tenants', async (route) => {
      await fulfillJson(route, apiSuccess([TENANT], { total: 1 }));
    });
    await mockApi(page, 'tenants/tenant-1', async (route) => {
      await fulfillJson(route, apiSuccess(TENANT));
    });
    await mockApi(page, 'tenants/tenant-1/dues', async (route) => {
      await fulfillJson(route, apiSuccess({ totalDue: 8650, unpaidInvoices: [INVOICE] }));
    });

    // 1. Populated list
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { level: 1, name: 'Invoices' })).toBeVisible();
    await expect(page.locator('table').getByText('INV-2026-0001').first()).toBeVisible();
    await expect(page.locator('table').getByText('Neha Gupta').first()).toBeVisible();

    // 2. Create form
    await page.goto('/invoices/new');
    await expect(page.getByPlaceholder('YYYY-MM')).toBeVisible();

    // 3. Detail
    await page.goto('/invoices/invoice-1');
    await expect(page.getByRole('heading', { level: 1, name: 'INV-2026-0001' })).toBeVisible();
    await expect(page.getByText('Invoice Total')).toBeVisible();

    // 4. Edit hydration
    await page.goto('/invoices/invoice-1/edit');
    await expect(page.getByRole('heading', { level: 1, name: 'Edit Invoice' })).toBeVisible();
    await expect(page.locator('input[name="rentAmount"]')).toHaveValue('8000');
    await expect(page.locator('input[name="electricityAmount"]')).toHaveValue('650');
  });

  test('electricity: list, create validation, detail, and edit hydration', async ({ page }) => {
    await mockApi(page, 'electricity', async (route) => {
      if (route.request().method() === 'POST') {
        await fulfillJson(route, apiSuccess(ELECTRICITY_BILL), 201);
        return;
      }
      await fulfillJson(route, apiSuccess([ELECTRICITY_BILL], { total: 1 }));
    });
    await mockApi(page, 'electricity/elec-1', async (route) => {
      await fulfillJson(route, apiSuccess(ELECTRICITY_BILL));
    });
    await mockApi(page, 'rooms', async (route) => {
      await fulfillJson(route, apiSuccess([ROOM], { total: 1 }));
    });

    // 1. List
    await page.goto('/electricity');
    await expect(page.getByRole('heading', { level: 1, name: 'Electricity' })).toBeVisible();
    await expect(
      page
        .locator('table')
        .getByText(/Oct 2026|October 2026|2026-10/i)
        .first(),
    ).toBeVisible();

    // 2. Create form validation
    await page.goto('/electricity/new');
    await expect(
      page.getByRole('heading', { level: 1, name: 'New Electricity Bill' }),
    ).toBeVisible();
    await page
      .locator('form')
      .first()
      .evaluate((form) => {
        (form as HTMLFormElement).noValidate = true;
      });
    await page.getByRole('button', { name: 'Save as draft' }).click();
    await expect(page.locator('input[name="month"]')).toBeVisible();

    // 3. Detail
    await page.goto('/electricity/elec-1');
    await expect(page.getByText('Room readings')).toBeVisible();
    await expect(page.getByText('What each resident pays')).toBeVisible();

    // 4. Edit hydration
    await page.goto('/electricity/elec-1/edit');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Edit Electricity Bill' }),
    ).toBeVisible();
    await expect(page.locator('input[name="month"]')).toHaveValue('2026-10');
    await expect(page.locator('input[name="totalBillAmount"]')).toHaveValue('2400');
  });
});
