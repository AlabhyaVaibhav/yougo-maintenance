import { test, expect } from '@playwright/test';

test('full flow: scan → inspect → job card → assign → complete → close', async ({ browser }) => {
  const inspectorPage = await (await browser.newContext()).newPage();
  await inspectorPage.goto('/login');
  await inspectorPage.fill('input[name=email]', 'inspector@yougo.test');
  await inspectorPage.fill('input[name=password]', 'password123');
  await inspectorPage.click('button[type=submit]');

  await inspectorPage.fill('input[placeholder*="registration"]', 'YOUGO-VH-002');
  await inspectorPage.click('text=Find');
  await inspectorPage.fill('input[name=odometerKm]', '42000');
  await inspectorPage.click('text=Start Intake');
  await expect(inspectorPage).toHaveURL(/\/shopfloor\/inspect\//);

  await inspectorPage.fill('textarea[name=notes]', 'Minor brake noise reported by driver.');
  await inspectorPage.click('text=Submit Inspection');
  await expect(inspectorPage).toHaveURL(/\/shopfloor\/scan/);

  const managerPage = await (await browser.newContext()).newPage();
  await managerPage.goto('/login');
  await managerPage.fill('input[name=email]', 'manager@yougo.test');
  await managerPage.fill('input[name=password]', 'password123');
  await managerPage.click('button[type=submit]');

  await managerPage.click('ul li a >> nth=0');
  await managerPage.fill('input[name=taskDescription] >> nth=0', 'Inspect and replace brake pads');
  await managerPage.selectOption('select[name=taskAssignee] >> nth=0', { label: 'Technician' });
  await managerPage.click('text=Create Job Card');
  await expect(managerPage).toHaveURL(/\/dashboard\/job-cards\//);

  await managerPage.fill('input[name=partsCost]', '450');
  await managerPage.fill('input[name=laborCost]', '150');
  await managerPage.click('text=Save');
  await expect(managerPage.locator('text=Total: ₹600')).toBeVisible();

  const techPage = await (await browser.newContext()).newPage();
  await techPage.goto('/login');
  await techPage.fill('input[name=email]', 'tech@yougo.test');
  await techPage.fill('input[name=password]', 'password123');
  await techPage.click('button[type=submit]');

  await techPage.goto('/shopfloor/my-tasks');
  await techPage.click('ul li a >> nth=0');
  await techPage.click('text=Mark as in progress');
  await techPage.goto('/shopfloor/my-tasks');
  await techPage.click('ul li a >> nth=0');
  await techPage.click('text=Mark as done');

  await managerPage.reload();
  await expect(managerPage.locator('text=Close Job Card')).toBeVisible();
  await managerPage.click('text=Close Job Card');
  await expect(managerPage.locator('text=closed')).toBeVisible();
});
