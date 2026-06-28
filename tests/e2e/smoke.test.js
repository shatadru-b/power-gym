import { test, expect } from '@playwright/test';

test('login page loads successfully', async ({ page }) => {
  await page.goto('/login');

  // Verify that the login page elements are visible
  await expect(page.locator('input[placeholder="Email address"]')).toBeVisible();
  await expect(page.locator('input[placeholder="Password"]')).toBeVisible();
  await expect(page.locator('button:has-text("Sign In")')).toBeVisible();
  await expect(page.locator('button:has-text("Continue with Google")')).toBeVisible();
});
