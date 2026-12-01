import { Page, Locator, expect } from '@playwright/test';
import { TinyMceEditorComponent } from '../components/TinyMceEditor';
import { TaskDetailData, TaskCommentItem, WorkLogInput, WorkLogItem } from '../types/task.types';

/**
 * Page object representing the Task Detail & Preview screen (getTaskPage).
 * Covers title, metadata, descriptions, comments, attachments, work log, and modal triggers.
 */
export class TaskDetailPage {
  readonly page: Page;
  readonly tinyMce: TinyMceEditorComponent;

  // Root container & top navigation
  readonly container: Locator;
  readonly backButton: Locator;
  readonly editButton: Locator;
  readonly statusTag: Locator;
  readonly updateButton: Locator;

  // Header & Metadata
  readonly taskHeading: Locator;
  readonly createdByText: Locator;
  readonly createdDateText: Locator;
  readonly modifiedByText: Locator;
  readonly modifiedDateText: Locator;

  readonly projectNameValue: Locator;
  readonly assignedToValue: Locator;
  readonly reporterValue: Locator;
  readonly causedByValue: Locator;
  readonly totalEstimationValue: Locator;
  readonly taskTypeValue: Locator;

  // Description section
  readonly descriptionContainers: Locator;
  readonly descriptionHtmlElements: Locator;

  // Comments section
  readonly commentBox: Locator;
  readonly addCommentButton: Locator;
  readonly clearCommentButton: Locator;
  readonly commentListItems: Locator;

  // Attachments section
  readonly fileInput: Locator;
  readonly uploadButton: Locator;
  readonly clearAttachmentButton: Locator;
  readonly attachmentRows: Locator;

  // Popups / Modals
  readonly impactAnalysisButton: Locator;
  readonly testCasesButton: Locator;

  // Work Log section
  readonly workLogToggle: Locator;
  readonly workLogForm: Locator;
  readonly workLogDateInput: Locator;
  readonly workLogStartTimeContainer: Locator;
  readonly workLogEndTimeContainer: Locator;
  readonly addWorkLogButton: Locator;
  readonly cancelWorkLogButton: Locator;
  readonly workLogRows: Locator;

  constructor(page: Page) {
    this.page = page;
    this.tinyMce = new TinyMceEditorComponent(page);

    this.container = page.locator('div[ng-if="getTaskPage"]');
    this.backButton = page.locator('button[ng-click="GoBack()"], button:has-text("Back")').first();
    this.editButton = page.locator('button[ng-click="editTask()"]').first();
    this.statusTag = page.locator('.tag').first();
    this.updateButton = page.locator('button:has-text("Update")').first();

    this.taskHeading = page.locator('span.h3').first();
    this.createdByText = page.locator('span:has-text("Created By")').first();
    this.createdDateText = page.locator('span:has-text("Created Date")').first();
    this.modifiedByText = page.locator('span:has-text("Modified By")').first();
    this.modifiedDateText = page.locator('span:has-text("Modified Date")').first();

    this.projectNameValue = page.locator('div:has(> label:has-text("Project Name")) + div span.h5').first();
    this.assignedToValue = page.locator('div:has(> label:has-text("Assigned To")) + div span.h5').first();
    this.reporterValue = page.locator('div:has(> label:has-text("Reporter")) + div span.h5').first();
    this.causedByValue = page.locator('div:has(> label:has-text("Caused By")) + div span.h5').first();
    this.totalEstimationValue = page.locator('div:has(> label:has-text("Estimation Time")) + div span.h5').first();
    this.taskTypeValue = page.locator('div:has(> label:has-text("Task Type")) + div span.h5').first();

    this.descriptionContainers = page.locator('div.form-group[ng-repeat*="taskDescription"]');
    this.descriptionHtmlElements = page.locator('div[ng-bind-html="x.TaskDesc"]');

    this.commentBox = page.locator('#commentBox');
    this.addCommentButton = page.locator('button[ng-click=" addcomment()"], button[ng-click*="addcomment"]').first();
    this.clearCommentButton = page.locator('button[ng-click=" clearComment()"], button[ng-click*="clearComment"]').first();
    this.commentListItems = page.locator('ul li[ng-repeat*="TaskCommentList"]');

    this.fileInput = page.locator('#fileInput');
    this.uploadButton = page.locator('button[ng-click="insertTaskAttachment()"]').first();
    this.clearAttachmentButton = page.locator('button[ng-click="clearFileInput()"]').first();
    this.attachmentRows = page.locator('#attachment-table tbody tr');

    this.impactAnalysisButton = page.locator('p[ng-click="OpenImpactAnalysisPopUp()"]').first();
    this.testCasesButton = page.locator('p[ng-click="OpenTestCasePopUp()"]').first();

    this.workLogToggle = page.locator('p[data-target="#show"]').first();
    this.workLogForm = page.locator('form#show');
    this.workLogDateInput = page.locator('input[ng-model="WorkLog.SDate"]');
    this.workLogStartTimeContainer = page.locator('div[uib-timepicker][ng-model="WorkLog.STime"]');
    this.workLogEndTimeContainer = page.locator('div[uib-timepicker][ng-model="WorkLog.ETime"]');
    this.addWorkLogButton = page.locator('button[ng-click="addWorkLog()"]').first();
    this.cancelWorkLogButton = page.locator('button[ng-click="clearWorkLog()"]').first();
    this.workLogRows = page.locator('table:has(th:has-text("Worked User")) tbody tr');
  }

  // ── Screen State Methods ──────────────────────────────────────────────────

  /**
   * Instantly checks if the Task Detail preview is currently visible.
   */
  async isVisibleInstant(): Promise<boolean> {
    return await this.container.isVisible().catch(() => false);
  }

  /**
   * Waits for the Task Detail view to be fully loaded.
   */
  async waitForLoaded(timeout = 15000): Promise<void> {
    await this.container.waitFor({ state: 'visible', timeout });
    await this.taskHeading.waitFor({ state: 'visible', timeout });
  }

  // ── Header & Navigation ───────────────────────────────────────────────────

  /**
   * Clicks the Back button to navigate back to the Kanban board.
   */
  async clickBack(): Promise<void> {
    await this.backButton.click();
  }

  /**
   * Clicks Edit button to switch to edit mode.
   */
  async clickEdit(): Promise<void> {
    await this.editButton.click();
  }

  /**
   * Reads current status badge tag text (e.g. 'Backlog', 'Dev', 'QA').
   */
  async getStatusTagText(): Promise<string> {
    const text = await this.statusTag.innerText().catch(() => '');
    return text.trim();
  }

  // ── Details & Metadata ────────────────────────────────────────────────────

  /**
   * Reads Task Heading title and number.
   */
  async getHeadingText(): Promise<string> {
    const text = await this.taskHeading.innerText().catch(() => '');
    return text.trim();
  }

  private async readOptionalText(locator: Locator, timeout = 1500): Promise<string> {
    const visible = await locator.isVisible().catch(() => false);
    if (!visible) return '';
    return (await locator.innerText({ timeout }).catch(() => '')).trim();
  }

  /**
   * Reads all metadata fields into a structured TaskDetailData object.
   */
  async getTaskDetails(): Promise<TaskDetailData> {
    const heading = await this.getHeadingText();
    const status = await this.getStatusTagText();
    const createdBy = (await this.readOptionalText(this.createdByText)).replace(/^Created By\s*:\s*/i, '').trim();
    const createdDate = (await this.readOptionalText(this.createdDateText)).replace(/^Created Date\s*:\s*/i, '').trim();
    const modifiedBy = (await this.readOptionalText(this.modifiedByText)).replace(/^Modified By\s*:\s*/i, '').trim();
    const modifiedDate = (await this.readOptionalText(this.modifiedDateText)).replace(/^Modified Date\s*:\s*/i, '').trim();

    const projectName = await this.readOptionalText(this.projectNameValue);
    const assignedTo = await this.readOptionalText(this.assignedToValue);
    const reporter = await this.readOptionalText(this.reporterValue);
    const causedBy = await this.readOptionalText(this.causedByValue);
    const totalEstimation = await this.readOptionalText(this.totalEstimationValue);
    const taskType = await this.readOptionalText(this.taskTypeValue);
    const descriptions = await this.getAllDescriptionEntries();

    return {
      taskNo: heading,
      title: heading,
      status,
      createdBy,
      createdDate,
      modifiedBy,
      modifiedDate,
      projectName,
      assignedTo,
      reporter,
      causedBy,
      totalEstimation,
      taskType,
      descriptions,
    };
  }

  // ── Description ───────────────────────────────────────────────────────────

  /**
   * Instantly reads all task description text content.
   */
  async getDescriptionTextInstant(): Promise<string> {
    const count = await this.descriptionHtmlElements.count();
    if (count === 0) return '';
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const t = await this.descriptionHtmlElements.nth(i).innerText();
      if (t.trim()) texts.push(t.trim());
    }
    return texts.join('\n\n');
  }

  /**
   * Waits for description elements and returns combined description text.
   */
  async getDescriptionText(timeout = 10000): Promise<string> {
    await this.descriptionHtmlElements.first().waitFor({ state: 'visible', timeout });
    return await this.getDescriptionTextInstant();
  }

  /**
   * Returns an array of all individual description entries.
   */
  async getAllDescriptionEntries(timeout = 10000): Promise<string[]> {
    await this.descriptionHtmlElements.first().waitFor({ state: 'visible', timeout });
    const count = await this.descriptionHtmlElements.count();
    const entries: string[] = [];
    for (let i = 0; i < count; i++) {
      const t = await this.descriptionHtmlElements.nth(i).innerText();
      if (t.trim()) entries.push(t.trim());
    }
    return entries;
  }

  // ── Comments ──────────────────────────────────────────────────────────────

  /**
   * Adds a new comment using the TinyMCE comment box.
   */
  async addComment(commentText: string, timeout = 10000): Promise<void> {
    await this.commentBox.waitFor({ state: 'visible', timeout });
    // TinyMCE inside #commentBox
    const commentEditorId = 'tinymceModel';
    await this.tinyMce.setContent(commentEditorId, commentText, timeout);

    await this.addCommentButton.waitFor({ state: 'visible', timeout });
    await expect(this.addCommentButton).toBeEnabled({ timeout });
    await this.addCommentButton.click();
  }

  /**
   * Reads all existing comments list items.
   */
  async getComments(): Promise<TaskCommentItem[]> {
    const count = await this.commentListItems.count();
    const comments: TaskCommentItem[] = [];
    for (let i = 0; i < count; i++) {
      const item = this.commentListItems.nth(i);
      const author = (await item.locator('h2').innerText().catch(() => '')).trim();
      const date = (await item.locator('h5').innerText().catch(() => '')).trim();
      const content = (await item.locator('.card-content').innerText().catch(() => '')).trim();
      comments.push({ author, date, content });
    }
    return comments;
  }

  // ── Attachments ───────────────────────────────────────────────────────────

  /**
   * Uploads an attachment file.
   */
  async uploadAttachment(filePath: string, timeout = 10000): Promise<void> {
    await this.fileInput.waitFor({ state: 'attached', timeout });
    await this.fileInput.setInputFiles(filePath);
    await this.uploadButton.waitFor({ state: 'visible', timeout });
    await this.uploadButton.click();
  }

  /**
   * Reads names of uploaded attachment files from the attachment table.
   */
  async getAttachmentNames(): Promise<string[]> {
    const count = await this.attachmentRows.count();
    const names: string[] = [];
    for (let i = 0; i < count; i++) {
      const link = this.attachmentRows.nth(i).locator('.file-link');
      const name = (await link.innerText().catch(() => '')).trim();
      if (name) names.push(name);
    }
    return names;
  }

  // ── Modal Triggers (Impact Analysis & Test Cases) ─────────────────────────

  /**
   * Opens the Impact Analysis popup.
   */
  async openImpactAnalysisPopup(): Promise<void> {
    await this.impactAnalysisButton.click();
  }

  /**
   * Opens the Test Cases popup.
   */
  async openTestCasesPopup(): Promise<void> {
    await this.testCasesButton.click();
  }

  // ── Work Log ──────────────────────────────────────────────────────────────

  /**
   * Expands the Work Log form if not already visible.
   */
  async expandWorkLog(timeout = 5000): Promise<void> {
    const isVisible = await this.workLogForm.isVisible().catch(() => false);
    if (!isVisible) {
      await this.workLogToggle.click();
      await this.workLogForm.waitFor({ state: 'visible', timeout });
    }
  }

  /**
   * Adds a new Work Log entry.
   */
  async addWorkLog(data: WorkLogInput, timeout = 10000): Promise<void> {
    await this.expandWorkLog(timeout);
    await this.workLogDateInput.fill(data.workingDate);

    // If timepicker inputs are present, fill hours/minutes
    if (data.startTimeHour !== undefined) {
      const startHour = this.workLogStartTimeContainer.locator('input.uib-hours, input[ng-model="hours"]').first();
      if (await startHour.isVisible().catch(() => false)) {
        await startHour.fill(String(data.startTimeHour));
      }
    }
    if (data.startTimeMinute !== undefined) {
      const startMinute = this.workLogStartTimeContainer.locator('input.uib-minutes, input[ng-model="minutes"]').first();
      if (await startMinute.isVisible().catch(() => false)) {
        await startMinute.fill(String(data.startTimeMinute));
      }
    }

    if (data.endTimeHour !== undefined) {
      const endHour = this.workLogEndTimeContainer.locator('input.uib-hours, input[ng-model="hours"]').first();
      if (await endHour.isVisible().catch(() => false)) {
        await endHour.fill(String(data.endTimeHour));
      }
    }
    if (data.endTimeMinute !== undefined) {
      const endMinute = this.workLogEndTimeContainer.locator('input.uib-minutes, input[ng-model="minutes"]').first();
      if (await endMinute.isVisible().catch(() => false)) {
        await endMinute.fill(String(data.endTimeMinute));
      }
    }

    await this.addWorkLogButton.waitFor({ state: 'visible', timeout });
    await expect(this.addWorkLogButton).toBeEnabled({ timeout });
    await this.addWorkLogButton.click();
  }

  /**
   * Reads existing Work Log entries from the table.
   */
  async getWorkLogEntries(): Promise<WorkLogItem[]> {
    const count = await this.workLogRows.count();
    const entries: WorkLogItem[] = [];
    for (let i = 0; i < count; i++) {
      const row = this.workLogRows.nth(i);
      const cells = row.locator('td');
      if ((await cells.count()) >= 4) {
        const workedUser = (await cells.nth(1).innerText().catch(() => '')).trim();
        const date = (await cells.nth(2).innerText().catch(() => '')).trim();
        const totalHours = (await cells.nth(3).innerText().catch(() => '')).trim();
        entries.push({ workedUser, date, totalHours });
      }
    }
    return entries;
  }
}
