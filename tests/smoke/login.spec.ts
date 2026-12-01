import { test, expect } from '@playwright/test';
import { LoginPage } from '../../src/pages/LoginPage';
import { TaskPage } from '../../src/pages/TaskPage';

test.describe('Authentication & Development Task Navigation', () => {
  // Use blank storageState so this test exercises the full login UI flow
  test.use({ storageState: { cookies: [], origins: [] } });

  test('should successfully log in and access Development Task page', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const taskPage = new TaskPage(page);

    console.log('1. Navigating to Login Page...');
    await loginPage.goto();

    console.log('2. Entering credentials and logging in...');
    // This test uses blank storageState, so the login form will always be shown
    await loginPage.forceLogin();

    console.log('3. Navigating to Development Task page via Development dropdown...');
    await taskPage.navigateToTaskViaMenu();

    console.log('4. Verifying Task board loaded...');
    await taskPage.isLoaded();

    // Verify task page URL and take evidence screenshot
    expect(page.url()).toContain('#/Development/Task');
    await page.screenshot({ path: 'screenshots/development_task_page.png', fullPage: true });
    console.log('✅ Successfully reached Development Task board!');
  });
});
