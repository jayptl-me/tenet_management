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

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (payload: { key: string; value: string }) => {
      localStorage.setItem(payload.key, payload.value);
    },
    { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
  );
  await page.route('**://localhost:8000/api/v1/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
    });
  });
  await page.route('**://localhost:8000/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: adminSession.state.user }),
    });
  });
});

test('the last visible sidebar row is whole and unfaded at rest', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/audit-logs');

  const scrollport = page.locator('nav div.overflow-y-auto').first();
  await expect(scrollport).toBeVisible();
  await scrollport.getByRole('button', { name: 'Facilities' }).click();
  await expect(scrollport.getByRole('link', { name: 'Washing Machines' })).toBeVisible();

  const geometry = await scrollport.evaluate((port) => {
    const rows = Array.from(port.querySelectorAll('a'));
    const portRect = port.getBoundingClientRect();
    const visibleRows = rows
      .map((row) => ({ row, rect: row.getBoundingClientRect() }))
      .filter(({ rect }) => rect.bottom > portRect.top && rect.top < portRect.bottom);
    const last = visibleRows[visibleRows.length - 1];
    if (!last) return null;
    return {
      label: last.row.textContent?.trim() ?? '',
      opacity: window.getComputedStyle(last.row).opacity,
      rowBottom: last.rect.bottom,
      viewportBottom: portRect.bottom,
      bottomOverflow: last.rect.bottom - portRect.bottom,
    };
  });

  expect(geometry).not.toBeNull();
  expect(geometry!.opacity).toBe('1');
  expect(geometry!.bottomOverflow).toBeLessThanOrEqual(0.5);
});
