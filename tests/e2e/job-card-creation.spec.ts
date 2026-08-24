import { test, expect } from '@playwright/test';

test('workshop manager creates a job card with an assigned task', async ({ page }) => {
  // Set up: job card creation starts from an existing inspection, and nothing
  // earlier in the suite submits a completed one — create it here first, as
  // the inspector.
  await page.goto('/login');
  await page.fill('input[name=email]', 'inspector@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  await page.fill('input[placeholder*="registration"]', 'YOUGO-VH-001');
  await page.click('text=Find');
  await page.fill('input[name=odometerKm]', '10000');
  await page.click('text=Start Intake');
  await expect(page).toHaveURL(/\/shopfloor\/inspect\//);
  await page.click('text=Submit Inspection');
  await expect(page).toHaveURL(/\/shopfloor\/scan/);

  // Now act as the workshop manager and turn that inspection into a job card.
  await page.goto('/login');
  await page.fill('input[name=email]', 'manager@yougo.test');
  await page.fill('input[name=password]', 'password123');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/dashboard\/inspections/);

  await page.click('ul li a >> nth=0');
  await page.fill('input[name=taskDescription] >> nth=0', 'Replace brake pads');
  await page.selectOption('select[name=taskAssignee] >> nth=0', { label: 'Technician' });
  await page.click('text=Create Job Card');

  await expect(page).toHaveURL(/\/dashboard\/job-cards\//);
  await expect(page.locator('text=Replace brake pads')).toBeVisible();
});
