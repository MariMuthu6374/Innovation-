import { Page, Locator, expect } from '@playwright/test';
import { UiSelectComponent } from '../components/UiSelect';
import { TaskItem, TaskFilterOptions } from '../types/task.types';

/**
 * Page object representing the Tasks List & Kanban Board (AllTaskPage).
 * Covers Kanban columns, task cards, quick filters, user avatars, search dropdown, and pagination.
 */
export class TaskListPage {
  readonly page: Page;
  readonly uiSelect: UiSelectComponent;

  // Root and header
  readonly container: Locator;
  readonly refreshButton: Locator;
  readonly newTaskButton: Locator;
  readonly settingsIcon: Locator;
  readonly taskLogIcon: Locator;

  // User avatar filter list
  readonly userAvatarList: Locator;

  // Project and Task Type dropdown filters
  readonly projectFilterToggle: Locator;
  readonly projectFilterMenu: Locator;
  readonly projectFilterItems: Locator;

  readonly taskTypeFilterToggle: Locator;
  readonly taskTypeFilterMenu: Locator;
  readonly taskTypeFilterItems: Locator;

  // Task No Search dropdown (ui-select)
  readonly taskNoDropdownContainer: Locator;

  // Kanban view
  readonly kanbanView: Locator;
  readonly taskColumns: Locator;
  readonly taskCards: Locator;
  readonly loadMoreButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.uiSelect = new UiSelectComponent(page);

    this.container = page.locator('div[ng-if="AllTaskPage"]');
    this.refreshButton = page.locator('button[ng-click="refresh()"], button:has-text("Refresh")').first();
    this.newTaskButton = page.locator('button[ng-click="NewTask()"], button:has-text("New")').first();
    this.settingsIcon = page.locator('i.fa-gear[ng-click="openSettings()"], i[title="Settings"]').first();
    this.taskLogIcon = page.locator('i.fa-history[ng-click="openRightMenu()"], i[title="Task Log"]').first();

    this.userAvatarList = page.locator('ul li#profile');

    this.projectFilterToggle = page.locator('div[data-target="#projectFilter"]');
    this.projectFilterMenu = page.locator('#projectFilter');
    this.projectFilterItems = page.locator('#projectFilter ul li');

    this.taskTypeFilterToggle = page.locator('div[data-target="#taskTypeFilter"]');
    this.taskTypeFilterMenu = page.locator('#taskTypeFilter');
    this.taskTypeFilterItems = page.locator('#taskTypeFilter ul li');

    this.taskNoDropdownContainer = page.locator('ui-select.custom-task-dropdown, div[ng-model="TaskSearch.TaskList"]');

    this.kanbanView = page.locator('#kanbanView');
    this.taskColumns = page.locator('.parentTaskPanel .taskPanel');
    this.taskCards = page.locator('.taskItem.taskContextMenuTask');
    this.loadMoreButton = page.locator('button.load-more-button');
  }

  // ── Screen State Methods ──────────────────────────────────────────────────

  /**
   * Instantly checks if the AllTaskPage Kanban list container is currently visible.
   */
  async isVisibleInstant(): Promise<boolean> {
    return await this.container.isVisible().catch(() => false);
  }

  /**
   * Waits for the Kanban list page to be loaded and visible.
   */
  async waitForLoaded(timeout = 15000): Promise<void> {
    await this.container.waitFor({ state: 'visible', timeout });
    await this.kanbanView.waitFor({ state: 'visible', timeout });
  }

  // ── Header Actions ────────────────────────────────────────────────────────

  /**
   * Clicks the Refresh button to reload tasks.
   */
  async clickRefresh(): Promise<void> {
    await this.refreshButton.click();
  }

  /**
   * Clicks the "+ New" button to open the Task creation form.
   */
  async clickNewTask(timeout = 10000): Promise<void> {
    await this.newTaskButton.waitFor({ state: 'visible', timeout });
    await this.newTaskButton.click();
  }

  /**
   * Instantly clicks the "+ New" button without waiting.
   */
  async clickNewTaskInstant(): Promise<void> {
    await this.newTaskButton.click();
  }

  /**
   * Opens the right Settings drawer.
   */
  async openSettings(): Promise<void> {
    await this.settingsIcon.click();
  }

  /**
   * Opens the right Task Log history drawer.
   */
  async openTaskLog(): Promise<void> {
    await this.taskLogIcon.click();
  }

  // ── User Avatar Filters ───────────────────────────────────────────────────

  /**
   * Selects a user filter by user name or tooltip text.
   */
  async filterByUser(userName: string, timeout = 5000): Promise<void> {
    const userItem = this.userAvatarList.filter({ hasText: userName }).first();
    await userItem.waitFor({ state: 'visible', timeout });
    await userItem.click();
  }

  /**
   * Instantly clicks user avatar filter without waiting.
   */
  async filterByUserInstant(userName: string): Promise<void> {
    const userItem = this.userAvatarList.filter({ hasText: userName }).first();
    await userItem.click();
  }

  // ── Project Dropdown Filter ───────────────────────────────────────────────

  /**
   * Filters the Kanban board by project name.
   */
  async filterByProject(projectName: string, timeout = 5000): Promise<void> {
    const isMenuOpen = await this.projectFilterMenu.isVisible().catch(() => false);
    if (!isMenuOpen) {
      await this.projectFilterToggle.click();
      await this.projectFilterMenu.waitFor({ state: 'visible', timeout });
    }

    const item = this.projectFilterItems.filter({ hasText: new RegExp(projectName.trim(), 'i') }).first();
    await item.waitFor({ state: 'visible', timeout });
    await item.click();
  }

  /**
   * Reads currently displayed project filter title text.
   */
  async getSelectedProjectFilterText(): Promise<string> {
    const text = await this.projectFilterToggle.innerText().catch(() => '');
    return text.trim();
  }

  // ── Task Type Dropdown Filter ─────────────────────────────────────────────

  /**
   * Filters the Kanban board by Task Type.
   */
  async filterByTaskType(taskTypeName: string, timeout = 5000): Promise<void> {
    const isMenuOpen = await this.taskTypeFilterMenu.isVisible().catch(() => false);
    if (!isMenuOpen) {
      await this.taskTypeFilterToggle.click();
      await this.taskTypeFilterMenu.waitFor({ state: 'visible', timeout });
    }

    const item = this.taskTypeFilterItems.filter({ hasText: new RegExp(taskTypeName.trim(), 'i') }).first();
    await item.waitFor({ state: 'visible', timeout });
    await item.click();
  }

  /**
   * Reads currently displayed task type filter title text.
   */
  async getSelectedTaskTypeFilterText(): Promise<string> {
    const text = await this.taskTypeFilterToggle.innerText().catch(() => '');
    return text.trim();
  }

  // ── Task No Search & Select Dropdown ──────────────────────────────────────

  /**
   * Searches and selects a task using the Task No dropdown, which triggers openTask().
   */
  async selectTaskFromDropdown(taskNo: string, timeout = 10000): Promise<void> {
    await this.uiSelect.selectOption(this.taskNoDropdownContainer, taskNo, timeout);
  }

  /**
   * Instantly types search query in the Task No dropdown search field.
   */
  async searchTaskInDropdownInstant(taskNo: string): Promise<void> {
    await this.uiSelect.typeSearchInstant(this.taskNoDropdownContainer, taskNo);
  }

  /**
   * Reads the currently selected task number in the dropdown match.
   */
  async getSelectedTaskInDropdown(): Promise<string> {
    return await this.uiSelect.getSelectedText(this.taskNoDropdownContainer);
  }

  // ── Kanban Columns & Cards ────────────────────────────────────────────────

  /**
   * Locates a column in the Kanban board by status name (e.g. 'Backlog', 'Dev', 'QA').
   */
  getColumnByStatus(statusName: string): Locator {
    return this.taskColumns.filter({ has: this.page.locator(`.TaskHeader:has-text("${statusName}")`) }).first();
  }

  /**
   * Gets the total task count text displayed in a status column header.
   */
  async getColumnHeaderCount(statusName: string): Promise<number> {
    const header = this.getColumnByStatus(statusName).locator('.TaskHeader');
    const text = await header.innerText().catch(() => '');
    const match = text.match(/\((\d+)\)/);
    return match ? parseInt(match[1], 10) : 0;
  }

  /**
   * Finds a task card on the board by task number (e.g. 'RNTSK-172').
   */
  getTaskCard(taskNo: string): Locator {
    return this.page.locator(`.taskItem.taskContextMenuTask[data-taskno="${taskNo}"], .taskItem.taskContextMenuTask:has(.TaskNo:has-text("${taskNo}"))`).first();
  }

  /**
   * Clicks a task card on the Kanban board to open its details preview.
   */
  async openTaskByCard(taskNo: string, timeout = 10000): Promise<void> {
    const card = this.getTaskCard(taskNo);
    await card.waitFor({ state: 'visible', timeout });
    await card.click();
  }

  /**
   * Instantly clicks a task card on the Kanban board.
   */
  async openTaskByCardInstant(taskNo: string): Promise<void> {
    const card = this.getTaskCard(taskNo);
    await card.click();
  }

  /**
   * Extracts card data (task number, title, assigned to, estimation) from a visible card.
   */
  async getCardData(taskNo: string): Promise<TaskItem | null> {
    const card = this.getTaskCard(taskNo);
    if (!(await card.isVisible().catch(() => false))) {
      return null;
    }

    const title = (await card.locator('.TaskTitle').innerText().catch(() => '')).trim();
    const assignedTo = (await card.locator('.AssignedTo').innerText().catch(() => '')).trim();
    const estimation = (await card.locator('.UserNameTitle span').innerText().catch(() => '')).trim();

    return {
      taskNo,
      title,
      assignedTo,
      estimation,
    };
  }

  // ── Pagination / Load More ────────────────────────────────────────────────

  /**
   * Instantly checks if the "Load More" button is displayed.
   */
  async isLoadMoreVisibleInstant(): Promise<boolean> {
    return await this.loadMoreButton.isVisible().catch(() => false);
  }

  /**
   * Clicks "Load More" to fetch the next batch of tasks.
   */
  async clickLoadMore(timeout = 5000): Promise<void> {
    await this.loadMoreButton.waitFor({ state: 'visible', timeout });
    await this.loadMoreButton.click();
  }
}
