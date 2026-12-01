import { test, expect } from '@playwright/test';
import { LoginPage } from '../../src/pages/LoginPage';
import { TaskPage } from '../../src/pages/TaskPage';
import { AITestcasesPage } from '../../src/pages/AI-testcases.page';
import { selectTaskAndExtractDescriptionFlow } from '../../src/flows/AI-testcasesFlows';

test.describe('Task Dropdown & Description Verification Flow', () => {
  test('should select task from Task No dropdown and verify description content', async ({ page }) => {
    const loginPage = new LoginPage(page);
    const taskPage = new TaskPage(page);

    // 1. Navigate to the app — session is restored from state.json (global setup)
    //    login() will detect the existing session and skip the login form automatically
    await loginPage.goto();
    await loginPage.login();

    // 2. Navigate to Task board via Development dropdown menu
    await taskPage.navigateToTaskViaMenu();
    await taskPage.isLoaded();

    // 3. Execute Task Selection and Description Extraction Flow
    const taskToSelect = process.env.TASK_NO || 'RNTSK-172';
    console.log(`🚀 Executing flow for task [${taskToSelect}]...`);

    const result = await selectTaskAndExtractDescriptionFlow(page, {
      taskNo: taskToSelect,
      timeout: 15000,
    });

    console.log('--- Extracted Task Description ---');
    console.log(result.descriptionText);
    console.log('----------------------------------');

    // 4. Verify extracted description is non-empty
    expect(result.descriptionText.length).toBeGreaterThan(0);
    await page.screenshot({ path: `screenshots/task_${taskToSelect}_description.png`, fullPage: true });
  });
});
