import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The pickers own the two things a person cannot retype their way out of: the day a record is
 * filed against and the time an officer was at the gate. `motion-classes.test.ts` and
 * `no-native-time-inputs.test.ts` only read source text, so a control that committed nothing —
 * or a dropdown whose panel never animated, which is exactly what happened at `4c498299` — still
 * passed a green suite. These tests open the real controls in a real browser and assert what the
 * form actually received.
 *
 * Every API call is stubbed, the same seam `controlled-select.spec.ts` uses, so the suite needs
 * no database and no API process.
 */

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

const tenant = {
  _id: 'tenant-1',
  user: { name: 'Audit Tenant', phone: '+919000000001', email: 'audit@example.com' },
  room: { roomNumber: 'R01' },
  monthlyRent: 7000,
  isActive: true,
};

async function openAdminApp(page: Page, path: string): Promise<void> {
  await page.addInitScript(
    (payload: { key: string; value: string }) => {
      localStorage.setItem(payload.key, payload.value);
    },
    { key: AUTH_STORAGE_KEY, value: JSON.stringify(adminSession) },
  );
  // The admin layout confirms the stored identity against `auth/me` before it renders the page.
  // Without this stub the guard logs the session out and every test lands on the login screen
  // (which is what `controlled-select.spec.ts` does today, and why it times out at 4c498299).
  await page.route('**/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: adminSession.state.user }),
    });
  });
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
  await page.route('**/tenants**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [tenant], meta: { total: 1 } }),
    });
  });
  await page.goto(path);
}

/** What the browser is actually doing to a panel right now, read from the live document. */
async function motionOf(locator: Locator): Promise<{
  animationName: string;
  dataState: string | null;
  className: string;
}> {
  return locator.evaluate((el) => {
    const style = window.getComputedStyle(el);
    return {
      animationName: style.animationName,
      dataState: el.getAttribute('data-state'),
      className: el.className,
    };
  });
}

test('the date picker commits a real YYYY-MM-DD day, never an empty value', async ({ page }) => {
  await openAdminApp(page, '/meals/new');

  await page.getByRole('button', { name: /^Date$/i }).click();
  const calendar = page.getByRole('dialog');
  await expect(calendar).toBeVisible();

  // The panel opens on the current month when the form holds no value, so the day asserted here
  // is the one the browser's own clock puts on screen.
  const expected = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-14`;
  });

  await calendar.getByRole('button', { name: '14', exact: true }).click();

  const hidden = page.locator('input[type="hidden"][name="date"]');
  await expect(hidden).toHaveValue(expected);
  // The value the form posts is the stored shape, not the display shape and not `undefined`.
  expect(await hidden.inputValue()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // The trigger shows the day that was picked, so the operator can see the record's date.
  await expect(page.getByRole('button', { name: /^Date$/i })).not.toHaveText(/Select date/i);
});

test('the time field commits 09:30 as a string after both segments are typed', async ({ page }) => {
  await openAdminApp(page, '/attendance/new');

  const hours = page.getByLabel('Check-in Time, hours');
  const minutes = page.getByLabel('Check-in Time, minutes');
  await expect(hours).toBeVisible();

  await hours.fill('09');
  await minutes.fill('30');

  const hidden = page.locator('input[type="hidden"][name="checkIn"]');
  await expect(hidden).toHaveValue('09:30');
  await expect(hours).toHaveValue('09');
  await expect(minutes).toHaveValue('30');
  // Never `undefined`, never a Date, never a clamped guess.
  expect(await hidden.inputValue()).toBe('09:30');
});

test('the Select panel actually runs its open animation', async ({ page }) => {
  await openAdminApp(page, '/meals/new');

  await page.getByRole('combobox', { name: /^Meal$/i }).click();
  const panel = page.locator('.motion-pop');
  await expect(panel).toBeVisible();

  const motion = await motionOf(panel);
  // `globals.css` only animates `.motion-pop[data-state='open']`, so the attribute is the cause
  // and the keyframes are the effect. Assert both: the second one alone passed a source-text
  // check while the panel sat still (audit finding 7).
  expect(motion.dataState).toBe('open');
  expect(motion.className).toContain('motion-pop');
  expect(motion.animationName).not.toBe('none');
  expect(motion.animationName).toContain('motion-pop-in');
});

test('the date picker panel actually runs its open animation', async ({ page }) => {
  await openAdminApp(page, '/meals/new');

  await page.getByRole('button', { name: /^Date$/i }).click();
  const panel = page.locator('.motion-pop');
  await expect(panel).toBeVisible();

  const motion = await motionOf(panel);
  expect(motion.dataState).toBe('open');
  expect(motion.animationName).not.toBe('none');
  expect(motion.animationName).toContain('motion-pop-in');
});

test('Escape closes the date picker and hands focus back to its trigger', async ({ page }) => {
  await openAdminApp(page, '/meals/new');

  const trigger = page.getByRole('button', { name: /^Date$/i });
  await trigger.click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

/**
 * This panel used to be the gap: `motion-pop` sat on a plain `<div>` with no `data-state`, so
 * `.motion-pop[data-state='open']` never matched and the panel opened and closed without motion
 * (audit finding 7). The fix is in this same batch — `SearchableSelect.tsx` now carries
 * `data-state={isClosing ? 'closed' : 'open'}` on that div — so the test asserts the motion for
 * real instead of expecting the defect. The old `test.fail()` marker is gone with it: a marker
 * that expects a failure would have turned this very gate red the moment the fix arrived.
 *
 * It asserts the exact rule name, not just "something animates", because an entrance animation
 * that is not the one `globals.css` defines for `.motion-pop[data-state='open']` is a different
 * defect wearing a passing test.
 */
test('the searchable dropdown panel runs its open animation', async ({ page }) => {
  await openAdminApp(page, '/meals/new');

  await page.getByRole('button', { name: /^Resident$/i }).click();
  const panel = page.locator('.motion-pop');
  await expect(panel).toBeVisible();
  console.log('searchable panel motion:', JSON.stringify(await motionOf(panel)));

  const motion = await motionOf(panel);
  expect(motion.dataState).toBe('open');
  expect(motion.animationName).not.toBe('none');
  expect(motion.animationName).toBe('motion-pop-in');
});
