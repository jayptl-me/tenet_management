import { test, expect } from '@playwright/test';

test.describe('Reduced motion and hero pause control', () => {
  test('landing page hero pause toggle meets 44x44px target, is keyboard operable, and pauses/resumes animations', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');

    const toggleButton = page.getByRole('button', { name: /Pause background animation/i });
    await expect(toggleButton).toBeVisible();
    await expect(toggleButton).toHaveAttribute('aria-pressed', 'false');

    // Minimum 44x44px touch target (PRODUCT.md)
    const box = await toggleButton.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);

    // Hero background SVG should have 7 shapes and start playing
    const heroSvg = page.locator('svg[data-hero-bg-state]');
    await expect(heroSvg).toHaveAttribute('data-hero-bg-state', 'playing');
    await expect(heroSvg.locator('circle, rect')).toHaveCount(7);

    // Booking status dot starts pulsing
    const bookingDot = page
      .locator('span', { hasText: 'Now Open for Bookings' })
      .locator('xpath=preceding-sibling::span[1]');
    await expect(bookingDot).toHaveClass(/animate-pulse/);

    // Activate via keyboard (Enter)
    await toggleButton.focus();
    await page.keyboard.press('Enter');

    const playButton = page.getByRole('button', { name: /Play background animation/i });
    await expect(playButton).toHaveAttribute('aria-pressed', 'true');
    await expect(heroSvg).toHaveAttribute('data-hero-bg-state', 'paused');
    await expect(bookingDot).not.toHaveClass(/animate-pulse/);

    // Wait for short settle transition (200ms) then confirm all 7 SVG shapes are static
    await page.waitForTimeout(300);
    const transformsFirst = await heroSvg
      .locator('circle, rect')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
    await page.waitForTimeout(400);
    const transformsSecond = await heroSvg
      .locator('circle, rect')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
    expect(transformsSecond).toEqual(transformsFirst);

    // Resume via keyboard (Space)
    await page.keyboard.press('Space');
    await expect(toggleButton).toHaveAttribute('aria-pressed', 'false');
    await expect(heroSvg).toHaveAttribute('data-hero-bg-state', 'playing');
    await expect(bookingDot).toHaveClass(/animate-pulse/);
  });

  test('landing page freezes background shapes and CSS animations under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const heroSvg = page.locator('svg[data-hero-bg-state]');
    await expect(heroSvg).toHaveAttribute('data-hero-bg-state', 'paused');
    await expect(heroSvg.locator('circle, rect')).toHaveCount(7);

    // Verify all 7 SVG shapes remain completely static over time
    const transformsFirst = await heroSvg
      .locator('circle, rect')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
    await page.waitForTimeout(400);
    const transformsSecond = await heroSvg
      .locator('circle, rect')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
    expect(transformsSecond).toEqual(transformsFirst);

    // Verify booking dot is not pulsing
    const bookingDot = page
      .locator('span', { hasText: 'Now Open for Bookings' })
      .locator('xpath=preceding-sibling::span[1]');
    await expect(bookingDot).not.toHaveClass(/animate-pulse/);
    const dotAnimationName = await bookingDot.evaluate((el) => getComputedStyle(el).animationName);
    expect(dotAnimationName).toBe('none');

    // Verify global CSS animation utility classes are disabled under reduced motion
    const disabledClasses = await page.evaluate(() => {
      const classes = [
        'animate-fade-in-up',
        'animate-shimmer',
        'animate-slide-in-left',
        'animate-slide-in-right',
        'animate-pulse',
      ];
      return classes.map((cls) => {
        const el = document.createElement('div');
        el.className = cls;
        document.body.appendChild(el);
        const name = getComputedStyle(el).animationName;
        el.remove();
        return { cls, name };
      });
    });

    for (const item of disabledClasses) {
      expect(item.name).toBe('none');
    }
  });

  test('admin login route renders cleanly under reduced motion and no-preference', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login');
    await expect(page.locator('h1')).toContainText('Admin Login');

    const reducedTransitionDuration = await page.evaluate(() => {
      const btn = document.querySelector('button[type="submit"]');
      return btn ? getComputedStyle(btn).transitionDuration : '';
    });
    // 0.01ms collapses to <= 0.001s in Chromium computed styles
    expect(parseFloat(reducedTransitionDuration)).toBeLessThanOrEqual(0.001);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await expect(page.locator('h1')).toContainText('Admin Login');
  });
});
