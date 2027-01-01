import { expect, test } from '@playwright/test';
import { gotoAdminPage, mockAdminSession } from './support/auth';

const tenant = {
  _id: 'tenant-1',
  user: { name: 'Audit Tenant', phone: '+910000000063', email: 'audit@example.com' },
  room: { roomNumber: 'R01' },
  monthlyRent: 7000,
  isActive: true,
};

test('controlled Select commits the chosen meal type into the real form payload', async ({
  page,
}) => {
  await mockAdminSession(page);
  await page.route('**/tenants?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [tenant], meta: { total: 1 } }),
    });
  });

  let postedMealType = '';
  await page.route('**/meals', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    postedMealType = String(route.request().postDataJSON()?.mealType ?? '');
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { _id: 'meal-1' } }),
    });
  });

  await gotoAdminPage(page, '/meals/new');
  await page.getByRole('button', { name: /^Resident$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: /^Date$/i }).click();
  await page.getByRole('button', { name: /^Today$/i }).click();
  await page.getByRole('combobox', { name: /^Meal$/i }).click();
  await page.getByRole('option', { name: 'Breakfast', exact: true }).click();
  await page.getByLabel(/^Comment$/i).fill('Controlled select regression');
  await page.getByRole('button', { name: /Save the rating/i }).click();

  await expect.poll(() => postedMealType).toBe('breakfast');
});
