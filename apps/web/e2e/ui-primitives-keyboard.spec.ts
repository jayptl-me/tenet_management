import { test, expect, type Page } from '@playwright/test';

async function loginAsAdmin(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, message: 'Not mocked' }),
    });
  });

  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          user: {
            id: 'admin-001',
            name: 'Super Admin',
            email: 'admin@sunrisepg.in',
            role: 'admin',
            isActive: true,
          },
          accessToken: 'mock_valid_admin_token',
          refreshToken: 'mock_valid_refresh_token',
        },
      }),
    });
  });

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          id: 'admin-001',
          name: 'Super Admin',
          email: 'admin@sunrisepg.in',
          role: 'admin',
          isActive: true,
        },
      }),
    });
  });

  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.fill('input#email', 'admin@sunrisepg.in');
  await page.fill('input#password', 'Admin@123');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function navigateInAdmin(page: Page, href: string) {
  const navLink = page.locator(`a[href="${href}"]`).first();
  if (!(await navLink.isVisible())) {
    const systemGroupBtn = page.locator('aside button', { hasText: /System/i }).first();
    if (await systemGroupBtn.isVisible()) {
      await systemGroupBtn.click();
    }
  }
  await navLink.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
}

test.describe('Shared UI primitives keyboard accessibility', () => {
  test('Input password toggle is tabbable, exposes aria-pressed, and activates on Enter and Space', async ({
    page,
  }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });

    const passwordInput = page.locator('input#password');
    const toggleBtn = page.getByRole('button', { name: 'Show password' });

    await passwordInput.fill('Admin@123');
    await passwordInput.focus();
    await page.keyboard.press('Tab');

    await expect(toggleBtn).toBeFocused();
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(passwordInput).toHaveAttribute('type', 'password');

    // Toggle on with Enter
    await page.keyboard.press('Enter');
    const hideBtn = page.getByRole('button', { name: 'Hide password' });
    await expect(hideBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(passwordInput).toHaveAttribute('type', 'text');

    // Toggle off with Space
    await page.keyboard.press('Space');
    await expect(toggleBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(passwordInput).toHaveAttribute('type', 'password');
  });

  test('SearchableSelect renders sibling clear button and restores focus to trigger on keyboard clear', async ({
    page,
  }) => {
    await loginAsAdmin(page);

    await page.route('**/api/v1/floors**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            { _id: 'floor-1', label: '1st Floor', floorNumber: 1 },
            { _id: 'floor-2', label: '2nd Floor', floorNumber: 2 },
          ],
        }),
      });
    });

    await page.route('**/api/v1/tenants?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              _id: 'tenant-1',
              user: { name: 'Amit Verma', email: 'amit@example.com', phone: '+919876543210' },
              room: { roomNumber: '101', floor: { label: '1st Floor' } },
              bedId: 'A',
              isActive: true,
              monthlyRent: 8000,
              depositPaid: 16000,
              moveInDate: '2026-01-01T00:00:00.000Z',
            },
          ],
          meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
        }),
      });
    });

    await navigateInAdmin(page, '/tenants');

    const triggerBtn = page.locator('button[aria-haspopup="listbox"]', { hasText: 'All Floors' });
    await expect(triggerBtn).toBeVisible();
    await triggerBtn.click();
    await page.getByRole('option', { name: '1st Floor' }).click();

    const selectedTrigger = page.locator('button[aria-haspopup="listbox"]', {
      hasText: '1st Floor',
    });
    await expect(selectedTrigger).toBeVisible();

    // No nested interactive elements inside trigger button
    const nestedInteractiveCount = await selectedTrigger
      .locator('button, [role="button"], a, input')
      .count();
    expect(nestedInteractiveCount).toBe(0);

    // Clear button is a native sibling button reachable via Tab
    const clearBtn = page.getByRole('button', { name: 'Clear selection' });
    await expect(clearBtn).toBeVisible();

    await selectedTrigger.focus();
    await page.keyboard.press('Tab');
    await expect(clearBtn).toBeFocused();

    // Activating clear with Enter clears selection and restores focus to trigger
    await page.keyboard.press('Enter');
    await expect(clearBtn).toBeHidden();
    await expect(triggerBtn).toBeFocused();

    // Re-select and activate clear with Space
    await triggerBtn.click();
    await page.getByRole('option', { name: '2nd Floor' }).click();
    const secondSelectedTrigger = page.locator('button[aria-haspopup="listbox"]', {
      hasText: '2nd Floor',
    });
    await secondSelectedTrigger.focus();
    await page.keyboard.press('Tab');
    await expect(clearBtn).toBeFocused();

    await page.keyboard.press('Space');
    await expect(clearBtn).toBeHidden();
    await expect(triggerBtn).toBeFocused();
  });

  test('DataTable desktop rows support Enter/Space without role="button" and ignore nested controls', async ({
    page,
  }) => {
    await loginAsAdmin(page);

    await page.route('**/api/v1/invoices/summary**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });
    await page.route('**/api/v1/invoices/aging**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { buckets: {}, totalOutstanding: 0 } }),
      });
    });
    await page.route('**/api/v1/invoices?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              _id: 'inv-1',
              invoiceNumber: 'INV-2026-001',
              tenantId: { userId: { name: 'Amit Verma' }, roomId: { roomNumber: '101' } },
              totalAmount: 8500,
              rentAmount: 8000,
              month: '2026-03',
              status: 'sent',
              createdAt: '2026-03-01T00:00:00.000Z',
            },
          ],
          meta: { total: 1, page: 1, limit: 25, totalPages: 1 },
        }),
      });
    });

    await navigateInAdmin(page, '/invoices');

    const row = page.locator('tbody tr', { hasText: 'INV-2026-001' });
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute('tabindex', '0');
    await expect(row).not.toHaveAttribute('role', 'button');

    // Pressing Space on nested row checkbox toggles checkbox only and does NOT navigate
    const checkbox = row.locator('input[type="checkbox"]');
    await checkbox.focus();
    await page.keyboard.press('Space');
    await expect(checkbox).toBeChecked();
    await expect(page).toHaveURL(/\/invoices$/);

    // Pressing Enter on the row itself navigates to invoice detail
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/invoices\/inv-1$/);
  });

  test('AuditLogsPage desktop row and mobile card open detail modal via Enter and Space without duplicate wrapper', async ({
    page,
  }) => {
    await loginAsAdmin(page);

    await page.route('**/api/v1/audit-logs/actions**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: ['TENANT_CREATE'] }),
      });
    });
    await page.route('**/api/v1/audit-logs?**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              _id: 'log-1',
              action: 'TENANT_CREATE',
              resource: 'Tenant',
              resourceId: 'tenant-123456789',
              userId: { name: 'Super Admin', email: 'admin@sunrisepg.in', role: 'admin' },
              ip: '127.0.0.1',
              timestamp: '2026-03-10T10:00:00.000Z',
              details: { note: 'Created tenant record' },
            },
          ],
          meta: { total: 1, page: 1, limit: 25, totalPages: 1 },
        }),
      });
    });

    // Desktop viewport: Space opens detail modal without scrolling
    await page.setViewportSize({ width: 1280, height: 800 });
    await navigateInAdmin(page, '/audit-logs');

    const desktopRow = page.locator('tbody tr', { hasText: 'Tenant' }).first();
    await expect(desktopRow).toBeVisible();
    await expect(desktopRow).toHaveAttribute('tabindex', '0');
    await expect(desktopRow).not.toHaveAttribute('role', 'button');

    const scrollBefore = await page.evaluate(() => window.scrollY);
    await desktopRow.focus();
    await page.keyboard.press('Space');
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(scrollAfter).toBe(scrollBefore);
    await expect(page.getByText('Audit Log Details')).toBeVisible();

    // Close modal, then switch to mobile viewport
    await page.getByRole('button', { name: 'Close' }).first().click();
    await expect(page.getByText('Audit Log Details')).toBeHidden();

    // Mobile viewport: single role="button" wrapper managed by DataTable
    await page.setViewportSize({ width: 390, height: 844 });

    const mobileCard = page
      .locator('div[role="button"][tabindex="0"]', { hasText: 'Tenant' })
      .first();
    await expect(mobileCard).toBeVisible();

    // Ensure no duplicate nested click-only wrapper with cursor-pointer inside the card
    const nestedClickDivs = await mobileCard.locator('div.cursor-pointer').count();
    expect(nestedClickDivs).toBe(0);

    await mobileCard.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Audit Log Details')).toBeVisible();
  });
});
