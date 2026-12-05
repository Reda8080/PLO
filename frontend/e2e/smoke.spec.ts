import { expect, test } from '@playwright/test';

test('app loads and dashboard shows counts', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Dashboard/ })).toBeVisible();
  await expect(page.getByTestId('kpi-counts')).toBeVisible();
  await expect(page.getByTestId('kpi-card').first()).toBeVisible();
});
