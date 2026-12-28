import { expect, test, type Page } from '@playwright/test';
import { gotoAdminPage, mockAdminSession } from './support/auth';

const invoiceTenant = {
  _id: 'tenant-1',
  user: { name: 'Neha Gupta', phone: '+919876543216' },
  userId: { name: 'Neha Gupta', phone: '+919876543216' },
  room: { roomNumber: 'R08' },
  roomId: { roomNumber: 'R08' },
  monthlyRent: 8000,
  isActive: true,
};

async function mockInvoiceWorkspace(page: Page) {
  await page.route('**://localhost:8000/api/v1/tenants?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [invoiceTenant], meta: { total: 1 } }),
    });
  });
  await page.route('**://localhost:8000/api/v1/tenants/tenant-1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: invoiceTenant }),
    });
  });
  await page.route('**://localhost:8000/api/v1/tenants/tenant-1/dues', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { totalDue: 0, unpaidInvoices: [] } }),
    });
  });
  await page.route('**://localhost:8000/api/v1/invoices?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
    });
  });
  await page.route('**://localhost:8000/api/v1/electricity/share?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: null }),
    });
  });
}

test.describe('shared form card layout', () => {
  test.beforeEach(async ({ page }) => {
    await mockAdminSession(page);
    await page.route('**/tenants?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
      });
    });
  });

  test('submit footer never covers form fields at the first viewport', async ({ page }) => {
    await gotoAdminPage(page, '/payments/new');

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
    await gotoAdminPage(page, '/invoices/new');

    const submit = page.getByRole('button', { name: /Issue Invoice/i });
    await expect(submit).toBeVisible();
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page.getByText(/select a target tenant/i)).toBeVisible();
  });

  test('zero-total invoice validation stays available without a dead button', async ({ page }) => {
    await mockInvoiceWorkspace(page);
    const generationCalls: string[] = [];
    await page.route('**://localhost:8000/api/v1/invoices/generate-single', async (route) => {
      generationCalls.push(route.request().url());
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { _id: 'invoice-proof-success' } }),
      });
    });

    await gotoAdminPage(page, '/invoices/new');
    await page.getByText('Select an active tenant...').click();
    await page
      .getByText(/Neha Gupta/)
      .first()
      .click();
    await page.getByRole('button', { name: 'Add Item', exact: true }).click();
    await page.getByLabel('Item 1 description').fill('Test charge');
    await page.getByLabel('Item 1 amount').evaluate((element: HTMLInputElement) => {
      element.value = '0';
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const submit = page.getByRole('button', { name: /Issue Invoice/i });
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByText('Invoice total must be greater than zero.')).toBeVisible();
    expect(generationCalls).toHaveLength(0);

    await page.getByLabel('Item 1 amount').evaluate((element: HTMLInputElement) => {
      element.value = '125.50';
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await submit.click();
    await expect.poll(() => generationCalls.length).toBe(1);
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

    await gotoAdminPage(page, '/payments/payment-1');

    await expect(
      page.getByText(/office-recorded collection is verified when it is saved/i),
    ).toBeVisible();
    await expect(
      page.getByText(/resident transfer becomes paid only when an admin verifies it/i),
    ).toBeVisible();
  });

  test('invoice creation copy says the server creates a draft', async ({ page }) => {
    await gotoAdminPage(page, '/invoices/new');

    await expect(page.getByText(/office issues the invoice as draft/i)).toBeVisible();
    await expect(page.getByText(/send it from the invoice detail when ready/i)).toBeVisible();
  });

  test('invoice truth copy keeps each sentence in one inline flow', async ({ page }) => {
    await gotoAdminPage(page, '/invoices/new');
    await expect(page.getByText(/office issues/i)).toBeVisible();

    const structure = await page.evaluate(() => {
      const paragraph = [...document.querySelectorAll('p')].find((node) =>
        node.textContent?.includes('The office issues'),
      );
      if (!paragraph) return null;
      return {
        directStrong: [...paragraph.children].some((node) => node.tagName === 'STRONG'),
        inlineWrappers: [...paragraph.children].filter((node) => node.tagName === 'SPAN').length,
      };
    });

    expect(structure).not.toBeNull();
    expect(structure!.directStrong).toBe(false);
    expect(structure!.inlineWrappers).toBeGreaterThan(0);
  });

  test('invoice summary amount never overlaps its label', async ({ page }) => {
    await mockInvoiceWorkspace(page);
    await gotoAdminPage(page, '/invoices/new');
    await page.getByText('Select an active tenant...').click();
    await page
      .getByText(/Neha Gupta/)
      .first()
      .click();
    await expect(page.getByText(/Resident is charged/i)).toBeVisible();

    const geometry = await page.evaluate(() => {
      const label = [...document.querySelectorAll('span')].find(
        (node) => node.textContent?.trim() === 'Resident is charged',
      );
      const amount = label?.parentElement?.querySelector('.text-2xl');
      if (!label || !amount) return null;
      const a = label.getBoundingClientRect();
      const b = amount.getBoundingClientRect();
      return {
        overlapX: Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)),
        overlapY: Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)),
        labelRight: a.right,
        amountLeft: b.left,
        labelHeight: a.height,
      };
    });

    expect(geometry).not.toBeNull();
    expect(Math.min(geometry!.overlapX, geometry!.overlapY)).toBe(0);
    expect(geometry!.labelHeight).toBeLessThanOrEqual(24);
  });

  test('payment edit rail reports server money without a client-projected balance', async ({
    page,
  }) => {
    const payment = {
      _id: 'payment-edit-1',
      amount: 8500,
      method: 'upi',
      type: 'rent',
      status: 'pending',
      tenantId: {
        _id: 'tenant-1',
        userId: { name: 'Amit Kumar' },
        roomId: { _id: 'room-1', roomNumber: 'R04' },
      },
      invoiceId: { _id: 'invoice-1', invoiceNumber: 'INV-202612-004', month: '2026-12' },
    };
    await page.route('**://localhost:8000/api/v1/payments/payment-edit-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: payment }),
      });
    });
    await page.route('**://localhost:8000/api/v1/invoices/invoice-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            _id: 'invoice-1',
            invoiceNumber: 'INV-202612-004',
            status: 'sent',
            totalAmount: 8500,
            balance: 5000,
            paidAmount: 0,
          },
        }),
      });
    });

    await gotoAdminPage(page, '/payments/payment-edit-1/edit');

    await expect(page.getByText(/Balance reported now/i)).toBeVisible();
    await expect(page.getByText(/Projected balance after/i)).toHaveCount(0);
    await expect(page.getByText(/Paid is set only through Verify/i)).toHaveCount(0);
    await expect(page.getByText(/Paid is not editable here/i)).toBeVisible();
    await expect(page.getByText(/above the balance the server reports/i)).toHaveCount(0);
  });

  test('missing payment error does not render an enabled edit form', async ({ page }) => {
    await page.route('**://localhost:8000/api/v1/payments/payment-missing', async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'Payment not found' } }),
      });
    });

    await gotoAdminPage(page, '/payments/payment-missing/edit');

    await expect(page.getByText(/Payment could not be loaded/i)).toBeVisible();
    await expect(page.getByText(/Payment not found/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Save Changes/i })).toHaveCount(0);
    await expect(page.getByLabel(/Amount/i)).toHaveCount(0);
  });

  test('locked paid payment edit does not display a false pending status', async ({ page }) => {
    const payment = {
      _id: 'payment-paid-1',
      amount: 6500,
      method: 'cash',
      type: 'rent',
      status: 'paid',
      tenantId: {
        _id: 'tenant-1',
        userId: { name: 'Priya Mehta' },
        roomId: { _id: 'room-1', roomNumber: 'R02' },
      },
      invoiceId: { _id: 'invoice-1', invoiceNumber: 'INV-202606-002', month: '2026-06' },
    };
    await page.route('**://localhost:8000/api/v1/payments/payment-paid-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: payment }),
      });
    });
    await page.route('**://localhost:8000/api/v1/invoices/invoice-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { _id: 'invoice-1', status: 'paid', totalAmount: 6500, balance: 0 },
        }),
      });
    });

    await gotoAdminPage(page, '/payments/payment-paid-1/edit');

    await expect(page.getByText(/marked paid and cannot be edited/i)).toBeVisible();
    await expect(page.getByLabel(/^Status$/i)).toHaveCount(0);
    await expect(page.getByText(/Server-recorded status/i)).toBeVisible();
  });

  test('void paid payment uses an accessible app confirmation instead of native chrome', async ({
    page,
  }) => {
    const payment = {
      _id: 'payment-void-1',
      amount: 6500,
      method: 'cash',
      type: 'rent',
      status: 'paid',
      createdAt: '2026-12-01T10:00:00.000Z',
      tenantId: {
        _id: 'tenant-1',
        userId: { name: 'Priya Mehta' },
        roomId: { _id: 'room-1', roomNumber: 'R02' },
      },
      invoiceId: { _id: 'invoice-1', invoiceNumber: 'INV-202606-002', month: '2026-06' },
    };
    await page.route('**://localhost:8000/api/v1/payments/payment-void-1', async (route) => {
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
    await page.route('**://localhost:8000/api/v1/invoices/invoice-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { _id: 'invoice-1', status: 'paid', totalAmount: 6500, balance: 0 },
        }),
      });
    });

    let nativeDialog = false;
    page.on('dialog', (dialog) => {
      nativeDialog = true;
      void dialog.dismiss();
    });
    await gotoAdminPage(page, '/payments/payment-void-1');
    await page
      .getByRole('button', { name: /Void payment/i })
      .first()
      .click();

    expect(nativeDialog).toBe(false);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/amount returns to owed/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('payment ledger server failure does not render a false empty state', async ({ page }) => {
    await page.route('**://localhost:8000/api/v1/payments?**', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'Ledger failed in audit proof' },
        }),
      });
    });

    await gotoAdminPage(page, '/payments');

    await expect(page.getByText(/Ledger failed in audit proof/i).first()).toBeVisible({
      timeout: 12000,
    });
    await expect(page.getByText(/Payments could not be loaded/i)).toBeVisible();
    await expect(page.getByText(/No payments found/i)).toHaveCount(0);
  });

  test('invoice ledger server failure does not render a false empty state', async ({ page }) => {
    await page.route('**://localhost:8000/api/v1/invoices?**', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'Invoice ledger failed in audit proof' },
        }),
      });
    });

    await gotoAdminPage(page, '/invoices');

    await expect(page.getByText(/Invoice ledger failed in audit proof/i).first()).toBeVisible({
      timeout: 12000,
    });
    await expect(page.getByText(/Invoices could not be loaded/i)).toBeVisible();
    await expect(page.getByText(/No invoices yet/i)).toHaveCount(0);
  });

  test('invoice payment modal does not project a client-side balance', async ({ page }) => {
    await page.route('**://localhost:8000/api/v1/invoices/invoice-partial', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            _id: 'invoice-partial',
            invoiceNumber: 'INV-202612-010',
            tenantId: {
              _id: 'tenant-1',
              userId: { name: 'Vikram Rao', phone: '+919876543210' },
              roomId: { _id: 'room-1', roomNumber: 'R07' },
            },
            month: '2026-12',
            lineItems: [{ description: 'Room Rent (2026-12)', amount: 8000 }],
            rentAmount: 8000,
            electricityAmount: 0,
            otherCharges: 0,
            totalAmount: 8000,
            paidAmount: 4000,
            balance: 4000,
            status: 'sent',
            dueDate: '2026-12-05T00:00:00.000Z',
            createdAt: '2026-12-01T10:00:00.000Z',
            payments: [],
          },
        }),
      });
    });
    await page.route('**://localhost:8000/api/v1/tenants/tenant-1/dues', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { totalDue: 4000, unpaidInvoices: [] } }),
      });
    });
    await page.route('**://localhost:8000/api/v1/audit-logs?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });

    await gotoAdminPage(page, '/invoices/invoice-partial');
    await page
      .getByRole('button', { name: /Record Payment/i })
      .first()
      .click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByText(/Balance Due/i)).toBeVisible();
    await expect(page.getByRole('dialog').getByText(/Projected balance after/i)).toHaveCount(0);
  });

  test('invoice edit keeps money truth server-side without projected totals', async ({ page }) => {
    await page.route('**://localhost:8000/api/v1/invoices/invoice-edit-1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            _id: 'invoice-edit-1',
            invoiceNumber: 'INV-202612-011',
            month: '2026-12',
            rentAmount: 8000,
            electricityAmount: 0,
            otherCharges: 500,
            totalAmount: 8500,
            paidAmount: 0,
            balance: 8500,
            dueDate: '2026-12-05T00:00:00.000Z',
            status: 'sent',
            tenantId: {
              _id: 'tenant-1',
              userId: { name: 'Vikram Rao' },
              roomId: { roomNumber: 'R07' },
            },
          },
        }),
      });
    });

    await gotoAdminPage(page, '/invoices/invoice-edit-1/edit');
    await page.getByLabel(/Rent amount/i).fill('8100');

    await expect(page.getByText(/Current total/i)).toBeVisible();
    await expect(page.getByText(/Auto-calculated total/i)).toHaveCount(0);
    await expect(page.getByText(/would become/i)).toHaveCount(0);
    await expect(page.getByText(/server has not reported a balance/i)).toHaveCount(0);
  });

  test('missing invoice error does not render an enabled edit form', async ({ page }) => {
    await page.route('**://localhost:8000/api/v1/invoices/invoice-missing', async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'Invoice not found' } }),
      });
    });

    await gotoAdminPage(page, '/invoices/invoice-missing/edit');

    await expect(page.getByText(/Invoice could not be loaded/i)).toBeVisible();
    await expect(page.getByLabel(/Rent amount/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Save Changes/i })).toHaveCount(0);
  });

  test('created invoice opens the server-created record returned with id', async ({ page }) => {
    await mockInvoiceWorkspace(page);

    await page.route('**://localhost:8000/api/v1/invoices/generate-single', async (route) => {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { id: 'invoice-created', invoiceNumber: 'INV-202612-010', status: 'draft' },
        }),
      });
    });
    await page.route('**://localhost:8000/api/v1/invoices/invoice-created', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            _id: 'invoice-created',
            invoiceNumber: 'INV-202612-010',
            status: 'draft',
            month: '2026-12',
            totalAmount: 8000,
            rentAmount: 8000,
            lineItems: [{ description: 'Room Rent (2026-12)', amount: 8000 }],
            payments: [],
          },
        }),
      });
    });

    await gotoAdminPage(page, '/invoices/new');
    await page.getByText('Select an active tenant...').click();
    await page
      .getByText(/Neha Gupta/)
      .first()
      .click();
    await expect(page.getByLabel(/Item 1 description/i)).toHaveValue(/Room Rent/);
    await page.getByRole('button', { name: /Issue Invoice/ }).click();

    await expect(page).toHaveURL(/\/invoices\/invoice-created/);
  });
});
