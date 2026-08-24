import { test, expect } from '@playwright/test';

test('technician advances an assigned task from pending to in_progress', async ({ page }) => {
  await page.goto('/login');
  await page.fill('input[name=email]', 'tech@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  await page.goto('/shopfloor/my-tasks');
  await page.click('ul li a >> nth=0');
  await expect(page.locator('text=Status: pending')).toBeVisible();

  await page.click('text=Mark as in progress');
  await expect(page).toHaveURL(/\/shopfloor\/my-tasks$/);
});
