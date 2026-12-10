import { test, expect, type Page, type Locator } from '@playwright/test';

async function loginAsMockAdmin(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/auth/login')) {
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
      return;
    }

    if (url.includes('/auth/me')) {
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
      return;
    }

    if (url.includes('/app-config/public') || url.includes('/config/public')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            pgName: 'Apex PG',
            features: {
              noticeBoardEnabled: true,
              guardianPortalEnabled: true,
              visitorManagementEnabled: true,
              messFeedbackEnabled: true,
              laundryEnabled: true,
              attendanceEnabled: true,
            },
          },
        }),
      });
      return;
    }

    if (url.includes('/dashboard') || url.includes('/analytics')) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, message: 'Mocked offline' }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    });
  });

  await page.goto('/login');
  await page.fill('input#email', 'admin@sunrisepg.in');
  await page.fill('input#password', 'Admin@1234');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL('**/dashboard', { timeout: 10000 });
}

async function expectVisibleOutline(locator: Locator) {
  await expect
    .poll(async () => {
      return locator.evaluate((el) => {
        const cs = window.getComputedStyle(el);
        return {
          outlineStyle: cs.outlineStyle,
          outlineWidth: parseFloat(cs.outlineWidth),
        };
      });
    })
    .toEqual(
      expect.objectContaining({
        outlineStyle: expect.not.stringMatching(/^none$/),
        outlineWidth: expect.any(Number),
      }),
    );

  const width = await locator.evaluate((el) => parseFloat(window.getComputedStyle(el).outlineWidth));
  expect(width).toBeGreaterThanOrEqual(2);
}

async function expectTargetAndHitArea(locator: Locator, minVisual = 24, minHit = 44) {
  await expect
    .poll(async () => {
      const metrics = await locator.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const after = window.getComputedStyle(el, '::after');
        const hasAfter = after.content !== 'none' && after.content !== '';
        const afterWidth = hasAfter ? parseFloat(after.width) || 0 : 0;
        const afterHeight = hasAfter ? parseFloat(after.height) || 0 : 0;
        return {
          width: rect.width,
          height: rect.height,
          hitWidth: Math.max(rect.width, afterWidth),
          hitHeight: Math.max(rect.height, afterHeight),
        };
      });
      return (
        metrics.width >= minVisual &&
        metrics.height >= minVisual &&
        metrics.hitWidth >= minHit &&
        metrics.hitHeight >= minHit
      );
    })
    .toBe(true);
}

test.describe('Accessibility: Button icon target sizes and forced-colors focus outlines', () => {
  test('Login page: Input password toggle meets target size and Button/Input show outline in forced-colors', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/login');

    const emailInput = page.locator('input#email');
    await expect(emailInput).toBeVisible();
    await emailInput.focus();
    await expectVisibleOutline(emailInput);

    const passwordToggle = page.getByRole('button', { name: /Show password|Hide password/i });
    await expect(passwordToggle).toBeVisible();
    await expectTargetAndHitArea(passwordToggle, 24, 44);

    const submitButton = page.locator('button[type="submit"]');
    await submitButton.focus();
    await expectVisibleOutline(submitButton);
  });

  test('Admin shell: Sidebar, QuickCreate, Toast, and Textarea meet target sizes and focus outline rules in forced-colors', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAsMockAdmin(page);

    // Sidebar search input focus outline
    const sidebarSearch = page.getByPlaceholder('Search pages...');
    await expect(sidebarSearch).toBeVisible();
    await sidebarSearch.focus();
    await expectVisibleOutline(sidebarSearch);

    // Sidebar pin button: target size + keyboard focus reveal via Tab
    const pinButton = page.locator('nav button[aria-label*="Pin "]').first();
    await expect(pinButton).toBeAttached();
    await expectTargetAndHitArea(pinButton, 24, 44);
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      if (await pinButton.evaluate((el) => el === document.activeElement)) {
        break;
      }
    }
    await expect(pinButton).toBeFocused();
    await expect
      .poll(async () => pinButton.evaluate((el) => parseFloat(window.getComputedStyle(el).opacity)))
      .toBeGreaterThanOrEqual(0.99);
    await expectVisibleOutline(pinButton);

    // QuickCreate dialog: search input outline + close button target size + navigate to /complaints/new
    const quickCreateFab = page.getByRole('button', { name: /Quick Create/i });
    await expect(quickCreateFab).toBeVisible();
    await quickCreateFab.click();

    const quickCreateSearch = page.getByRole('textbox', { name: 'Quick create search' });
    await expect(quickCreateSearch).toBeVisible();
    await quickCreateSearch.focus();
    await expectVisibleOutline(quickCreateSearch);

    const quickCreateClose = page
      .getByRole('dialog', { name: 'Quick Create' })
      .getByRole('button', { name: 'Close' });
    await expect(quickCreateClose).toBeVisible();
    await expectTargetAndHitArea(quickCreateClose, 44, 44);
    await page.keyboard.press('Tab');
    await expect(quickCreateClose).toBeFocused();
    await expectVisibleOutline(quickCreateClose);

    // Navigate via QuickCreate to New Complaint to test Textarea
    await quickCreateSearch.fill('Complaint');
    const newComplaintBtn = page.getByRole('button', { name: 'New Complaint' });
    await newComplaintBtn.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/complaints/new', { timeout: 10000 });

    const textarea = page.locator('textarea').first();
    await expect(textarea).toBeVisible();
    await textarea.focus();
    await expectVisibleOutline(textarea);

    // Toast dismiss button: 44x44 target size + outline
    await page.evaluate(() => {
      window.dispatchEvent(
        new CustomEvent('pg-toast', {
          detail: { type: 'info', message: 'Accessibility verification toast' },
        }),
      );
    });
    const dismissButton = page.getByRole('button', { name: 'Dismiss notification' });
    await expect(dismissButton).toBeVisible();
    await expectTargetAndHitArea(dismissButton, 44, 44);
    await dismissButton.focus();
    await expectVisibleOutline(dismissButton);
  });
});
