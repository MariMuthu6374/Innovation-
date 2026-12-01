import { Page, Locator, expect } from '@playwright/test';
import { UiSelectComponent } from '../components/UiSelect';
import { TinyMceEditorComponent } from '../components/TinyMceEditor';
import { TaskFormData, TaskDescriptionEntry } from '../types/task.types';

/**
 * Page object representing the New/Edit Task Form screen (NewTaskPage).
 * Covers title, TinyMCE description, estimation, project, task type, reporter,
 * caused by, assigned to, task status, editable task number, and save/back actions.
 */
export class TaskFormPage {
  readonly page: Page;
  readonly uiSelect: UiSelectComponent;
  readonly tinyMce: TinyMceEditorComponent;

  // Root container & actions
  readonly container: Locator;
  readonly backButton: Locator;
  readonly editCancelButton: Locator;
  readonly saveButton: Locator;

  // Form inputs
  readonly titleInput: Locator;
  readonly estimationInputs: Locator;
  readonly addDescriptionButton: Locator;
  readonly totalEstimationDisplay: Locator;

  // Task Number inputs (if editable task no setting is enabled)
  readonly prefixInput: Locator;
  readonly taskNoInput: Locator;
  readonly suffixInput: Locator;

  // ui-select dropdown containers
  readonly projectDropdown: Locator;
  readonly taskTypeDropdown: Locator;
  readonly reporterDropdown: Locator;
  readonly causedByDropdown: Locator;
  readonly assignedToDropdown: Locator;
  readonly taskStatusDropdown: Locator;

  constructor(page: Page) {
    this.page = page;
    this.uiSelect = new UiSelectComponent(page);
    this.tinyMce = new TinyMceEditorComponent(page);

    this.container = page.locator('div[ng-if="NewTaskPage"]');
    this.backButton = page.locator('button[ng-click="BackTo()"], button:has-text("Back")').first();
    this.editCancelButton = page.locator('button[ng-click="changeCancel()"]').first();
    this.saveButton = page.locator('button[ng-click="NewTaskAdd()"]').first();

    this.titleInput = page.locator('input[ng-model="Task.Title"], input[placeholder*="Title"]').first();
    this.estimationInputs = page.locator('input[placeholder*="Estimate time in Hrs"]');
    this.addDescriptionButton = page.locator('button[ng-click^="AddDescription"]');
    this.totalEstimationDisplay = page.locator('div:has(> label:has-text("Total Estimation Time")) span.h5');

    this.prefixInput = page.locator('input[ng-model="Task.Prefix"], input[placeholder="prefix"]').first();
    this.taskNoInput = page.locator('input[ng-model="Task.TaskNo"], input[placeholder="Task No"]').first();
    this.suffixInput = page.locator('input[ng-model="Task.Suffix"], input[placeholder="Suffix"]').first();

    this.projectDropdown = page.locator('ui-select[ng-model="ProjectListForNew.selected"]');
    this.taskTypeDropdown = page.locator('ui-select[ng-model="TaskTypeList.selected"]');
    this.reporterDropdown = page.locator('ui-select[ng-model="UserList.ReporterUser"]');
    this.causedByDropdown = page.locator('ui-select[ng-model="UserList.CausedByUser"]');
    this.assignedToDropdown = page.locator('ui-select[ng-model="AssignList.Assigned"]');
    this.taskStatusDropdown = page.locator('ui-select[ng-model="TaskStatusList.selected"]');
  }

  // ── Screen State Methods ──────────────────────────────────────────────────

  /**
   * Instantly checks if the Task form container is visible.
   */
  async isVisibleInstant(): Promise<boolean> {
    return await this.container.isVisible().catch(() => false);
  }

  /**
   * Waits for the Task Form to be loaded and visible.
   */
  async waitForLoaded(timeout = 15000): Promise<void> {
    await this.container.waitFor({ state: 'visible', timeout });
    await this.titleInput.waitFor({ state: 'visible', timeout });
  }

  // ── Form Input Methods ────────────────────────────────────────────────────

  /**
   * Fills the Task Title input.
   */
  async fillTitle(title: string, timeout = 5000): Promise<void> {
    await this.titleInput.waitFor({ state: 'visible', timeout });
    await this.titleInput.fill(title);
  }

  /**
   * Instantly fills the Task Title without waiting.
   */
  async fillTitleInstant(title: string): Promise<void> {
    await this.titleInput.fill(title);
  }

  /**
   * Selects Project in the ui-select dropdown.
   */
  async selectProject(projectName: string, timeout = 8000): Promise<void> {
    await this.uiSelect.selectOption(this.projectDropdown, projectName, timeout);
  }

  /**
   * Selects Task Type in the ui-select dropdown.
   */
  async selectTaskType(taskTypeName: string, timeout = 8000): Promise<void> {
    await this.uiSelect.selectOption(this.taskTypeDropdown, taskTypeName, timeout);
  }

  /**
   * Selects Assigned To user in the ui-select dropdown.
   */
  async selectAssignedTo(userName: string, timeout = 8000): Promise<void> {
    await this.uiSelect.selectOption(this.assignedToDropdown, userName, timeout);
  }

  /**
   * Selects Task Status in the ui-select dropdown.
   */
  async selectTaskStatus(statusName: string, timeout = 8000): Promise<void> {
    await this.uiSelect.selectOption(this.taskStatusDropdown, statusName, timeout);
  }

  /**
   * Selects Reporter user in the ui-select dropdown (optional).
   */
  async selectReporter(userName: string, timeout = 8000): Promise<void> {
    await this.uiSelect.selectOption(this.reporterDropdown, userName, timeout);
  }

  /**
   * Selects Caused By user in the ui-select dropdown (optional).
   */
  async selectCausedBy(userName: string, timeout = 8000): Promise<void> {
    await this.uiSelect.selectOption(this.causedByDropdown, userName, timeout);
  }

  /**
   * Fills the TinyMCE Description editor and optional estimation time.
   */
  async fillDescription(content: string, estimation?: string | number, editorId = 'tinymceModel', timeout = 10000): Promise<void> {
    await this.tinyMce.setContent(editorId, content, timeout);

    if (estimation !== undefined && estimation !== null) {
      const estInput = this.estimationInputs.first();
      if (await estInput.isVisible().catch(() => false)) {
        await estInput.fill(String(estimation));
      }
    }
  }

  /**
   * Adds an additional description entry using the "Add Description" button (for non-bug tasks).
   */
  async addDescriptionEntry(content: string, estimation?: string | number, timeout = 5000): Promise<void> {
    await this.addDescriptionButton.waitFor({ state: 'visible', timeout });
    await this.addDescriptionButton.click();

    // Use the latest estimation input and latest tinymce editor
    const count = await this.estimationInputs.count();
    if (estimation !== undefined && count > 0) {
      await this.estimationInputs.nth(count - 1).fill(String(estimation));
    }
  }

  /**
   * Fills custom prefix, task number, and suffix if task number editing is enabled.
   */
  async fillTaskNumber(taskNo: string, prefix?: string, suffix?: string): Promise<void> {
    if (await this.taskNoInput.isVisible().catch(() => false)) {
      if (prefix !== undefined && (await this.prefixInput.isVisible().catch(() => false))) {
        await this.prefixInput.fill(prefix);
      }
      await this.taskNoInput.fill(taskNo);
      if (suffix !== undefined && (await this.suffixInput.isVisible().catch(() => false))) {
        await this.suffixInput.fill(suffix);
      }
    }
  }

  /**
   * Comprehensive high-level method to fill all fields of the Task form in sequence.
   */
  async fillForm(data: TaskFormData, timeout = 10000): Promise<void> {
    await this.waitForLoaded(timeout);

    // 1. Title
    await this.fillTitle(data.title);

    // 2. Project
    await this.selectProject(data.project, timeout);

    // 3. Task Type (must be selected before description is editable in the UI)
    await this.selectTaskType(data.taskType, timeout);

    // 4. Description & Estimation
    if (typeof data.description === 'string') {
      await this.fillDescription(data.description, data.estimation, 'tinymceModel', timeout);
    } else if (Array.isArray(data.description)) {
      for (let i = 0; i < data.description.length; i++) {
        const item = data.description[i];
        if (i === 0) {
          await this.fillDescription(item.taskDesc, item.estimation, 'tinymceModel', timeout);
        } else {
          await this.addDescriptionEntry(item.taskDesc, item.estimation, timeout);
        }
      }
    }

    // 5. Assigned To
    await this.selectAssignedTo(data.assignedTo, timeout);

    // 6. Task Status
    await this.selectTaskStatus(data.taskStatus, timeout);

    // 7. Optional fields: Reporter & Caused By
    if (data.reporter) {
      await this.selectReporter(data.reporter, timeout);
    }
    if (data.causedBy) {
      await this.selectCausedBy(data.causedBy, timeout);
    }

    // 8. Optional Task No fields
    if (data.taskNo) {
      await this.fillTaskNumber(data.taskNo, data.prefix, data.suffix);
    }
  }

  // ── Form Actions ──────────────────────────────────────────────────────────

  /**
   * Instantly checks if the Save button is enabled.
   */
  async isSaveEnabledInstant(): Promise<boolean> {
    return await this.saveButton.isEnabled().catch(() => false);
  }

  /**
   * Clicks Save/Update button to submit the form.
   */
  async save(timeout = 10000): Promise<void> {
    await this.saveButton.waitFor({ state: 'visible', timeout });
    await expect(this.saveButton).toBeEnabled({ timeout });
    await this.saveButton.click();
  }

  /**
   * Instantly clicks the Save button without waiting for enabled state.
   */
  async saveInstant(): Promise<void> {
    await this.saveButton.click();
  }

  /**
   * Clicks the Back button to return to the Kanban list.
   */
  async clickBack(): Promise<void> {
    await this.backButton.click();
  }
}
