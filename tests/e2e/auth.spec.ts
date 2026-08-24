import { test, expect } from '@playwright/test';

test('workshop manager logs in and lands on inspections dashboard', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'manager@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/dashboard\/inspections/);
});

test('technician logs in and lands on their task list', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'tech@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/my-tasks/);
});

test('inspector logs in and lands on the scan screen', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'inspector@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);
});

test('technician is redirected away from the scan screen (inspector-only)', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'tech@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await page.goto('/shopfloor/scan');
  await expect(page).toHaveURL(/\/shopfloor\/my-tasks/);
});

test('unauthenticated user is redirected to login', async ({ page }) => {
  await page.goto('/dashboard/inspections');
  await expect(page).toHaveURL(/\/login/);
});
