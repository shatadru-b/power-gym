import { test, expect } from '@playwright/test';
import { seedMockData, setFirestoreDoc } from './seedHelper.js';
import fs from 'fs';

test.describe.configure({ mode: 'serial' });

// Fetch helper to resolve UID from email dynamically
async function getUidByEmail(email) {
  const uids = JSON.parse(fs.readFileSync('tests/e2e/uids.json', 'utf8'));
  const uid = uids[email];
  if (!uid) throw new Error(`User UID not found for email: ${email}`);
  return uid;
}

test.beforeAll(async () => {
  await seedMockData();
});

test.describe('1. Authentication Flows', () => {
  test('Invalid credentials error handling', async ({ page }) => {
    await page.goto('/login');

    // Attempt sign in with wrong password
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'wrongpassword');
    await page.click('button[type="submit"]');

    // Check error message
    const errorMsg = page.locator('.error-msg');
    await expect(errorMsg).toBeVisible();
    await expect(errorMsg).toHaveText('Invalid email or password');
  });

  test('Password reset form interactions', async ({ page }) => {
    await page.goto('/login');

    // Click Forgot Password
    await page.click('button:has-text("Forgot Password?")');
    await expect(page.locator('.login-subtitle')).toHaveText('Recover Password');

    // Submit without email -> check error
    await page.fill('input[placeholder="Email address"]', '');
    await page.click('button[type="submit"]');
    await expect(page.locator('.error-msg')).toHaveText('Please enter your email address first.');

    // Enter valid email and request reset
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.click('button[type="submit"]');

    // Verify success message
    await expect(page.locator('.success-msg')).toContainText('Password reset email sent!');

    // Go back to login
    await page.click('button:has-text("Back to Sign In")');
    await expect(page.locator('.login-subtitle')).toHaveText('Welcome back');
  });

  test('Successful Sign-In and Redirect for Member', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    // Should redirect to member dashboard i.e. /
    await page.waitForURL('**/');
    await expect(page.locator('.user-name')).toBeVisible();
    await expect(page.locator('.greeting')).toBeVisible();
  });

  test('Successful Sign-In and Redirect for Admin', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'admin@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    // Should redirect to admin dashboard i.e. /admin
    await page.waitForURL('**/admin');
    await expect(page.locator('.admin-header')).toBeVisible();
  });

  test('Successful Sign-In and Redirect for Owner', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'owner@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    // Should redirect to admin dashboard i.e. /admin
    await page.waitForURL('**/admin');
    await expect(page.locator('.admin-header')).toBeVisible();
  });

  test('Successful Sign-In and Redirect for Superuser', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'superuser@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    // Should redirect to superuser dashboard i.e. /superuser
    await page.waitForURL('**/superuser');
    await expect(page.locator('.superuser-header, h1:has-text("Superuser"), div:has-text("Superuser")').first()).toBeVisible();
  });

  test('Logout flow', async ({ page }) => {
    // Log in first as member
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/');

    // Navigate to profile page
    await page.goto('/profile');

    // Click Sign Out
    await page.click('button.signout-btn');
    await page.waitForURL('**/login');
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });
});

test.describe('2. Profile Management', () => {
  test('Member updates allowed profile fields', async ({ page }) => {
    // Log in as member
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/');

    // Navigate to Profile
    await page.goto('/profile');

    // Click Edit Profile
    await page.click('button:has-text("Edit Profile")');

    // Fill new profile fields
    await page.fill('input[placeholder="Name"]', 'Updated Test Member');
    await page.fill('input[placeholder="Phone Number"]', '555-555-5555');
    await page.fill('input[placeholder="Emergency Contact"]', 'Jane Doe 555-1234');
    await page.click('button:has-text("Save Changes")');

    // Verify modifications save and display correctly
    await expect(page.locator('.profile-name')).toHaveText('Updated Test Member');
    await expect(page.locator('.profile-row:has-text("Phone") .row-value')).toHaveText('555-555-5555');
    await expect(page.locator('.profile-row:has-text("Emergency Contact") .row-value')).toHaveText('Jane Doe 555-1234');

    // Verify after reload
    await page.reload();
    await expect(page.locator('.profile-name')).toHaveText('Updated Test Member');
    await expect(page.locator('.profile-row:has-text("Phone") .row-value')).toHaveText('555-555-5555');
    await expect(page.locator('.profile-row:has-text("Emergency Contact") .row-value')).toHaveText('Jane Doe 555-1234');
  });

  test('Admin profile updates on member details', async ({ page }) => {
    // Resolve member UID first
    const memberUid = await getUidByEmail('member@test.com');

    // Log in as admin
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'admin@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/admin');

    // Navigate directly to member detail page
    await page.goto(`/admin/members/${memberUid}`);

    // Click Edit
    await page.click('button.edit-toggle-btn');

    // Update Membership Tier and Status
    await page.selectOption('select[name="membershipTier"]', 'premium');
    await page.selectOption('select[name="membershipStatus"]', 'paused');
    await page.click('button:has-text("Save Changes")');

    // Verify saved changes
    await expect(page.locator('.detail-badges .pill-badge').nth(0)).toHaveText('premium');
    await expect(page.locator('.detail-badges .pill-badge').nth(1)).toHaveText('paused');

    // Restore member to active and basic for subsequent tests
    await page.click('button.edit-toggle-btn');
    await page.selectOption('select[name="membershipTier"]', 'basic');
    await page.selectOption('select[name="membershipStatus"]', 'active');
    await page.click('button:has-text("Save Changes")');
  });
});

test.describe('3. Class Bookings', () => {
  test('Member views, books, and cancels a class', async ({ page }) => {
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

    // Log in as member
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/');

    // Navigate to Classes Schedule
    await page.goto('/classes');

    // Select tomorrow's date to find the class
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayNumStr = String(tomorrow.getDate());
    await page.click(`.date-pill:has(.day-num:text-is("${dayNumStr}"))`);

    // Locate the seeded CrossFit class card
    const classCard = page.locator('.class-card:has-text("CrossFit Power E2E")');
    await expect(classCard).toBeVisible();

    // Verify class details
    await expect(classCard.locator('.spots-left')).toHaveText('20 spots left');

    // Click Book Now
    await classCard.locator('button.book-btn').click();

    // Verify Booked ✓ state and spots left decreased
    await expect(classCard.locator('button.booked-btn')).toHaveText('Booked ✓');
    await expect(classCard.locator('.spots-left')).toHaveText('19 spots left');

    // Go to dashboard to view the bookings (upcoming class card)
    await page.goto('/');
    const upcomingCard = page.locator('.upcoming-card');
    await expect(upcomingCard).toBeVisible();
    await expect(upcomingCard.locator('h4')).toHaveText('CrossFit Power E2E');

    // Navigate back to Classes Schedule to cancel the booking
    await page.goto('/classes');
    await page.click(`.date-pill:has(.day-num:text-is("${dayNumStr}"))`);

    // Cancel the booking
    await classCard.locator('.cancel-text').click();

    // Verify it reverts back to Book Now and spots left restored
    await expect(classCard.locator('button.book-btn')).toBeVisible();
    await expect(classCard.locator('.spots-left')).toHaveText('20 spots left');

    // Go back to dashboard to verify the upcoming class card is gone
    await page.goto('/');
    await expect(page.locator('.no-upcoming')).toBeVisible();
  });
});

test.describe('4. Route Guards & Suspension Triggers', () => {
  test('Banned member trap', async ({ page }) => {
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'banned@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    // Verify banned screen blocking page
    await expect(page.locator('.banned-screen')).toBeVisible();
    await expect(page.locator('.banned-title')).toHaveText('Account Banned');

    // Attempt to navigate to profile, should still show banned screen
    await page.goto('/profile');
    await expect(page.locator('.banned-screen')).toBeVisible();

    // Logout
    await page.click('.banned-logout-btn');
    await page.waitForURL('**/login');
  });

  test('Gym suspension warning banner', async ({ page }) => {
    // Dynamically set power_gym_default status to grace_period
    await setFirestoreDoc('gyms/power_gym_default', { status: 'grace_period' });

    // Log in as admin
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'admin@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/admin');

    // Check warning banner is visible
    const warningBanner = page.locator('div:has-text("Your subscription is past due. Please update billing to avoid service disruption.")').last();
    await expect(warningBanner).toBeVisible();

    // Log in as member, verify banner is NOT visible (only admin/owner see grace warning)
    await page.goto('/profile');
    await page.click('button.signout-btn');
    await page.waitForURL('**/login');

    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/');

    const warningBannerMember = page.locator('text=Your subscription is past due. Please update billing to avoid service disruption.');
    await expect(warningBannerMember).not.toBeVisible();

    // Clean up: restore gym status to active
    await setFirestoreDoc('gyms/power_gym_default', { status: 'active' });
  });

  test('Full blocking screen (GymSuspendedScreen)', async ({ page }) => {
    // Set status to suspended
    await setFirestoreDoc('gyms/power_gym_default', { status: 'suspended' });

    // 1. Log in as member -> verify Gym Offline block
    await page.goto('/login');
    await page.fill('input[placeholder="Email address"]', 'member@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    await expect(page.locator('.gym-suspended-screen')).toBeVisible();
    await expect(page.locator('.gym-suspended-title')).toHaveText('Gym Offline');

    // Sign out from blocking screen
    await page.click('.gym-suspended-logout-btn');
    await page.waitForURL('**/login');

    // 2. Log in as admin -> verify Subscription Expired block
    await page.fill('input[placeholder="Email address"]', 'admin@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');

    await expect(page.locator('.gym-suspended-screen')).toBeVisible();
    await expect(page.locator('.gym-suspended-title')).toHaveText('Subscription Expired');

    // Sign out
    await page.click('.gym-suspended-logout-btn');
    await page.waitForURL('**/login');

    // 3. Log in as superuser -> verify NOT blocked (superusers can access)
    await page.fill('input[placeholder="Email address"]', 'superuser@test.com');
    await page.fill('input[placeholder="Password"]', 'password123');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/superuser');
    await expect(page.locator('.gym-suspended-screen')).not.toBeVisible();

    // Clean up: restore gym status to active
    await setFirestoreDoc('gyms/power_gym_default', { status: 'active' });
  });
});
