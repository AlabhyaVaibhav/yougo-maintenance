import { test, expect } from '@playwright/test';

test('inspector creates an intake via manual vehicle search', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'inspector@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  await page.fill('input[placeholder*="registration"]', 'YOUGO-VH-001');
  await page.click('text=Find');
  await expect(page.locator('text=WB-01-AB-1234')).toBeVisible();

  await page.fill('input[name=odometerKm]', '15230');
  await page.click('text=Start Intake');
  await expect(page).toHaveURL(/\/shopfloor\/inspect\//);
});
