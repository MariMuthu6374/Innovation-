import { Page, expect } from '@playwright/test';
import { AITestcasesPage } from '../pages/AI-testcases.page';

/**
 * Input configuration for selecting a task and extracting description
 */
export interface TaskSelectionFlowInput {
  taskNo: string;
  expectedKeywords?: string[];
  timeout?: number;
}

/**
 * Result returned by the task description extraction flow
 */
export interface TaskDetailsFlowResult {
  taskNo: string;
  selectedText: string;
  descriptionText: string;
  descriptionHtml: string;
  descriptionEntries: string[];
  containsExpectedKeywords?: boolean;
}

/**
 * Flow: Search, select a task from the Task No dropdown, wait for details,
 * and extract description fields.
 */
export async function selectTaskAndExtractDescriptionFlow(
  page: Page,
  input: TaskSelectionFlowInput
): Promise<TaskDetailsFlowResult> {
  const { taskNo, expectedKeywords, timeout = 15000 } = input;
  const testcasesPage = new AITestcasesPage(page);

  console.log(`📋 [Flow: selectTaskAndExtractDescription] Starting task selection for [${taskNo}]...`);

  // 1. Select the task from the ui-select Task No dropdown
  await testcasesPage.selectTask(taskNo, timeout);
  console.log(`✅ [Flow: selectTaskAndExtractDescription] Selected [${taskNo}] in dropdown.`);

  // 2. Wait for Description fields to load
  await testcasesPage.waitForDescriptionLoaded(timeout);
  console.log(`✅ [Flow: selectTaskAndExtractDescription] Description fields loaded.`);

  // 3. Extract text, HTML, and individual entries
  const selectedText = await testcasesPage.getSelectedTaskText();
  const descriptionText = await testcasesPage.getTaskDescriptionTextInstant();
  const descriptionHtml = await testcasesPage.getTaskDescriptionHtml(timeout);
  const descriptionEntries = await testcasesPage.getAllDescriptionEntries(timeout);

  // 4. Validate expected keywords if supplied
  let containsExpectedKeywords: boolean | undefined = undefined;
  if (expectedKeywords && expectedKeywords.length > 0) {
    const missingKeywords = expectedKeywords.filter(
      kw => !descriptionText.toLowerCase().includes(kw.toLowerCase())
    );
    if (missingKeywords.length > 0) {
      console.warn(`⚠️ [Flow: selectTaskAndExtractDescription] Description missing expected keywords: [${missingKeywords.join(', ')}]`);
      containsExpectedKeywords = false;
    } else {
      console.log(`✅ [Flow: selectTaskAndExtractDescription] All expected keywords found in description.`);
      containsExpectedKeywords = true;
    }
  }

  return {
    taskNo,
    selectedText,
    descriptionText,
    descriptionHtml,
    descriptionEntries,
    containsExpectedKeywords,
  };
}

/**
 * Flow: Quick search verification flow without opening description
 */
export async function searchTaskInDropdownFlow(
  page: Page,
  taskNo: string,
  timeout = 5000
): Promise<boolean> {
  const testcasesPage = new AITestcasesPage(page);
  console.log(`🔍 [Flow: searchTaskInDropdown] Searching for [${taskNo}]...`);
  await testcasesPage.searchTask(taskNo, timeout);

  const matchingChoice = testcasesPage.taskDropdownContainer
    .locator('.ui-select-choices-row, [role="option"]')
    .filter({ hasText: new RegExp(taskNo, 'i') })
    .first();

  const isFound = await matchingChoice.isVisible({ timeout }).catch(() => false);
  console.log(`🔍 [Flow: searchTaskInDropdown] Task [${taskNo}] visible in choices: ${isFound}`);
  return isFound;
}

/**
 * Flow: Complete end-to-end assertion flow for verifying task description
 */
export async function assertTaskDescriptionFlow(
  page: Page,
  taskNo: string,
  expectedSnippet: string,
  timeout = 15000
): Promise<void> {
  const result = await selectTaskAndExtractDescriptionFlow(page, {
    taskNo,
    expectedKeywords: [expectedSnippet],
    timeout,
  });

  expect(result.descriptionText).toContain(expectedSnippet);
  console.log(`✅ [Flow: assertTaskDescription] Verified that task [${taskNo}] contains "${expectedSnippet}" in description.`);
}

export default {
  selectTaskAndExtractDescriptionFlow,
  searchTaskInDropdownFlow,
  assertTaskDescriptionFlow,
};

