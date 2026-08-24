import { test, expect } from '@playwright/test';

test('workshop manager logs in and lands on inspections dashboard', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'manager@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/dashboard\/inspections/);
});

test('technician logs in and lands on shopfloor', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'tech@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);
});

test('unauthenticated user is redirected to login', async ({ page }) => {
  await page.goto('/dashboard/inspections');
  await expect(page).toHaveURL(/\/login/);
});
