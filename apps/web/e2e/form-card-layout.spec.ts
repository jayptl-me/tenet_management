import { expect, test } from '@playwright/test';

const AUTH_STORAGE_KEY = 'pg-auth-storage';

const adminSession = {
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
};

test.describe('shared form card layout', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(
      (payload: { key: string; value: string }) => {
        localStorage.setItem(payload.key, payload.value);
      },
      { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
    );
    await page.route('**/auth/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { accessToken: 'mock_valid_admin_token', refreshToken: 'mock_valid_refresh_token' },
        }),
      });
    });
    await page.route('**/tenants?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
      });
    });
  });

  test('submit footer never covers form fields at the first viewport', async ({ page }) => {
    await page.goto('/payments/new');

    const notes = page.getByLabel(/Internal Notes/i);
    const footer = page.locator('form > div').last();
    await expect(notes).toBeVisible();
    await expect(footer).toBeVisible();

    const geometry = await page.evaluate(() => {
      const field = document.querySelector('textarea')?.getBoundingClientRect();
      const actionBar = document.querySelector('form > div:last-child')?.getBoundingClientRect();
      if (!field || !actionBar) return null;
      return {
        fieldBottom: field.bottom,
        actionTop: actionBar.top,
        overlap: Math.max(
          0,
          Math.min(field.bottom, actionBar.bottom) - Math.max(field.top, actionBar.top),
        ),
      };
    });

    expect(geometry).not.toBeNull();
    expect(geometry!.overlap).toBeLessThanOrEqual(0);
  });

  test('empty invoice submission shows the validation error instead of a dead button', async ({
    page,
  }) => {
    await page.goto('/invoices/new');

    const submit = page.getByRole('button', { name: /Issue Invoice/i });
    await expect(submit).toBeVisible();
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page.getByText(/select a target tenant/i)).toBeVisible();
  });

  test('paid offline collection copy matches the server verification truth', async ({ page }) => {
    const payment = {
      _id: 'payment-1',
      amount: 6500,
      method: 'cash',
      type: 'rent',
      status: 'paid',
      createdAt: '2026-12-01T10:00:00.000Z',
      paidAt: '2026-12-01T10:00:00.000Z',
      dueDate: '2026-06-05T00:00:00.000Z',
      tenantId: {
        _id: 'tenant-1',
        bedId: 'B',
        user: { name: 'Priya Mehta', phone: '+919876543212' },
        room: { _id: 'room-1', roomNumber: 'R02', floor: { label: 'Ground Floor' } },
      },
      invoiceId: { _id: 'invoice-1', invoiceNumber: 'INV-202606-002', month: '2026-06' },
    };
    await page.route('**://localhost:8000/api/v1/payments/payment-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: payment }),
      });
    });
    await page.route('**://localhost:8000/api/v1/audit-logs?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });
    await page.route('**://localhost:8000/api/v1/tenants/tenant-1/dues', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { totalDue: 0, unpaidInvoices: [] } }),
      });
    });
    await page.route('**://localhost:8000/api/v1/invoices/invoice-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { _id: 'invoice-1', invoiceNumber: 'INV-202606-002', balance: 0, paidAmount: 6500 },
        }),
      });
    });

    await page.goto('/payments/payment-1');

    await expect(
      page.getByText(/office-recorded collection is verified when it is saved/i),
    ).toBeVisible();
    await expect(
      page.getByText(/resident transfer becomes paid only when an admin verifies it/i),
    ).toBeVisible();
  });
});
