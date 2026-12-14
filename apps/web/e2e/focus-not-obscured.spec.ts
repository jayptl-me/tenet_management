import { expect, test, type Page } from '@playwright/test';

const AUTH_STORAGE_KEY = 'pg-auth-storage';
const THEME_STORAGE_KEY = 'tenet-theme';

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

const sampleTenants = Array.from({ length: 25 }, (_, idx) => ({
  _id: `tenant-${idx + 1}`,
  user: {
    _id: `user-${idx + 1}`,
    name: `Resident ${String(idx + 1).padStart(2, '0')}`,
    email: `resident${idx + 1}@example.com`,
    phone: `+9198765432${String(idx).padStart(2, '0')}`,
  },
  room: {
    _id: `room-${idx + 1}`,
    roomNumber: `${101 + idx}`,
    floor: { label: '1st Floor', floorNumber: 1 },
  },
  bedId: 'A',
  isActive: true,
  monthlyRent: 8000,
  depositPaid: 16000,
  moveInDate: '2026-01-01T00:00:00.000Z',
}));

async function seedTheme(page: Page, mode: 'light' | 'dark', preset = 'clay') {
  await page.addInitScript(
    (payload: { key: string; preset: string; mode: string }) => {
      localStorage.setItem(
        payload.key,
        JSON.stringify({ preset: payload.preset, mode: payload.mode }),
      );
      document.documentElement.setAttribute('data-theme', payload.preset);
      document.documentElement.setAttribute('data-mode', payload.mode);
    },
    { key: THEME_STORAGE_KEY, preset, mode },
  );
}

async function setupAdminMocks(page: Page) {
  await page.addInitScript(
    (payload: { key: string; value: string }) => {
      localStorage.setItem(payload.key, payload.value);
    },
    { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
  );

  await page.route('**/api/v1/sse/**', async (route) => {
    await route.abort();
  });

  await page.route('**/api/v1/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [], meta: { total: 0 } }),
    });
  });

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: adminSession.state.user }),
    });
  });

  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          accessToken: 'mock_valid_admin_token',
          refreshToken: 'mock_valid_refresh_token',
        },
      }),
    });
  });

  await page.route('**/api/v1/tenants**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: sampleTenants,
        meta: { total: sampleTenants.length, page: 1, limit: 25, totalPages: 1 },
      }),
    });
  });
}

interface FocusGeometry {
  inHeaderOrNav: boolean;
  tag: string;
  label: string;
  top: number;
  bottom: number;
  headerBottom: number;
}

async function measureActiveFocus(page: Page): Promise<FocusGeometry | null> {
  return page.evaluate(() => {
    const active = document.activeElement;
    const header = document.querySelector('header');
    if (!active || active === document.body || !header) return null;
    const nav = active.closest('nav, aside');
    if (header.contains(active) || Boolean(nav)) {
      return {
        inHeaderOrNav: true,
        tag: active.tagName,
        label: (active.textContent ?? '').trim().slice(0, 40),
        top: 0,
        bottom: 0,
        headerBottom: header.getBoundingClientRect().bottom,
      };
    }
    const rect = active.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    return {
      inHeaderOrNav: false,
      tag: active.tagName,
      label: (
        active.getAttribute('aria-label') ||
        active.getAttribute('name') ||
        active.textContent ||
        ''
      )
        .trim()
        .slice(0, 40),
      top: rect.top,
      bottom: rect.bottom,
      headerBottom: headerRect.bottom,
    };
  });
}

test.describe('WCAG 2.4.11 Focus Not Obscured', () => {
  test('computes theme-aware scroll-padding-top across all six themes', async ({ page }) => {
    await page.route('**/api/v1/app-config**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: {} }),
      });
    });

    await page.goto('/');

    const expectedOffsets: Array<{ preset: string; expected: string }> = [
      { preset: 'clay', expected: '72px' },
      { preset: 'saas', expected: '72px' },
      { preset: 'custom', expected: '72px' },
      { preset: 'soft-ui', expected: '76px' },
      { preset: 'brutalist', expected: '76px' },
      { preset: 'neumorphic', expected: '76px' },
    ];

    for (const { preset, expected } of expectedOffsets) {
      for (const mode of ['light', 'dark'] as const) {
        const computed = await page.evaluate(
          ({ nextPreset, nextMode }) => {
            document.documentElement.setAttribute('data-theme', nextPreset);
            document.documentElement.setAttribute('data-mode', nextMode);
            return window.getComputedStyle(document.documentElement).scrollPaddingTop;
          },
          { nextPreset: preset, nextMode: mode },
        );
        expect(computed, `${preset} (${mode}) scroll-padding-top`).toBe(expected);
      }
    }
  });

  for (const mode of ['light', 'dark'] as const) {
    for (const viewport of [
      { name: '1280x800', width: 1280, height: 800 },
      { name: '600x800', width: 600, height: 800 },
    ]) {
      test(`landing page Shift+Tab and Tab keep focused controls below sticky header (${mode}, ${viewport.name})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await seedTheme(page, mode);
        await page.route('**/api/v1/app-config**', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, data: {} }),
          });
        });

        await page.goto('/');
        await expect(page.locator('header')).toBeVisible();

        const sendButton = page.getByRole('button', { name: /Send Enquiry/i });
        await sendButton.scrollIntoViewIfNeeded();
        await sendButton.focus();

        let checkedReverse = 0;
        for (let step = 0; step < 12; step++) {
          await page.keyboard.press('Shift+Tab');
          const geom = await measureActiveFocus(page);
          if (!geom || geom.inHeaderOrNav) break;
          checkedReverse += 1;
          expect(
            geom.top,
            `Shift+Tab step ${step + 1} (${geom.tag} "${geom.label}") should clear sticky header`,
          ).toBeGreaterThanOrEqual(geom.headerBottom - 1);
        }
        expect(checkedReverse).toBeGreaterThanOrEqual(7);

        let checkedForward = 0;
        for (let step = 0; step < 6; step++) {
          await page.keyboard.press('Tab');
          const geom = await measureActiveFocus(page);
          if (!geom || geom.inHeaderOrNav) continue;
          checkedForward += 1;
          expect(
            geom.top,
            `Tab step ${step + 1} (${geom.tag} "${geom.label}") should clear sticky header`,
          ).toBeGreaterThanOrEqual(geom.headerBottom - 1);
        }
        expect(checkedForward).toBeGreaterThanOrEqual(5);

        // Verify anchor scroll lands below sticky header
        const roomsTop = await page.evaluate(() => {
          const section = document.getElementById('rooms');
          const header = document.querySelector('header');
          if (!section || !header) return null;
          section.scrollIntoView({ behavior: 'instant', block: 'start' });
          return {
            sectionTop: section.getBoundingClientRect().top,
            headerBottom: header.getBoundingClientRect().bottom,
          };
        });
        expect(roomsTop).not.toBeNull();
        expect(roomsTop!.sectionTop).toBeGreaterThanOrEqual(roomsTop!.headerBottom - 1);
      });
    }
  }

  for (const mode of ['light', 'dark'] as const) {
    for (const viewport of [
      { name: '1280x800', width: 1280, height: 800 },
      { name: '600x800', width: 600, height: 800 },
    ]) {
      test(`admin form page keeps Shift+Tab and Tab focused controls below sticky header (${mode}, ${viewport.name})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await seedTheme(page, mode);
        await setupAdminMocks(page);

        await page.goto('/tenants/new');
        const submitButton = page.locator('button[type="submit"]').first();
        await expect(submitButton).toBeVisible();
        await submitButton.scrollIntoViewIfNeeded();
        await submitButton.focus();

        let checkedReverse = 0;
        for (let step = 0; step < 10; step++) {
          await page.keyboard.press('Shift+Tab');
          const geom = await measureActiveFocus(page);
          if (!geom || geom.inHeaderOrNav) break;
          checkedReverse += 1;
          expect(
            geom.top,
            `Admin form Shift+Tab step ${step + 1} (${geom.tag} "${geom.label}") should clear sticky header`,
          ).toBeGreaterThanOrEqual(geom.headerBottom - 1);
        }
        expect(checkedReverse).toBeGreaterThanOrEqual(3);

        for (let step = 0; step < 4; step++) {
          await page.keyboard.press('Tab');
          const geom = await measureActiveFocus(page);
          if (!geom || geom.inHeaderOrNav) continue;
          expect(
            geom.top,
            `Admin form Tab step ${step + 1} (${geom.tag} "${geom.label}") should clear sticky header`,
          ).toBeGreaterThanOrEqual(geom.headerBottom - 1);
        }
      });
    }
  }

  for (const mode of ['light', 'dark'] as const) {
    test(`DataTable route keeps focused row controls below sticky header (${mode}, 1280x800)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seedTheme(page, mode);
      await setupAdminMocks(page);

      await page.goto('/tenants');
      await expect(page.getByRole('cell', { name: 'Resident 25' })).toBeVisible();

      const tableOffsets = await page.evaluate(() => {
        const table = document.querySelector('table');
        const wrapper = table?.parentElement;
        const firstRow = table?.querySelector('tbody tr');
        if (!wrapper || !firstRow) return null;
        return {
          wrapperScrollPaddingTop: window.getComputedStyle(wrapper).scrollPaddingTop,
          rowScrollMarginTop: window.getComputedStyle(firstRow).scrollMarginTop,
        };
      });
      expect(tableOffsets).toEqual({
        wrapperScrollPaddingTop: '44px',
        rowScrollMarginTop: '116px',
      });

      const lastRowAction = page.locator('tbody tr').last().locator('a, button, input').first();
      await lastRowAction.scrollIntoViewIfNeeded();
      await lastRowAction.focus();

      let checkedRows = 0;
      for (let step = 0; step < 15; step++) {
        await page.keyboard.press('Shift+Tab');
        const geom = await measureActiveFocus(page);
        if (!geom || geom.inHeaderOrNav) break;
        checkedRows += 1;
        expect(
          geom.top,
          `DataTable Shift+Tab step ${step + 1} (${geom.tag} "${geom.label}") should clear sticky header`,
        ).toBeGreaterThanOrEqual(geom.headerBottom - 1);
      }
      expect(checkedRows).toBeGreaterThanOrEqual(5);
    });
  }
});
