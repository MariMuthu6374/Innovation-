import { Page, Locator, expect } from '@playwright/test';
import { TaskListPage } from './TaskListPage';
import { TaskFormPage } from './TaskFormPage';
import { TaskDetailPage } from './TaskDetailPage';

export * from './TaskListPage';
export * from './TaskFormPage';
export * from './TaskDetailPage';
export * from '../types/task.types';

/**
 * Unified Task Page Object for the Development Tasks module.
 * Provides direct access to list (Kanban), form (New/Edit), and detail/preview sub-pages.
 * Supports top navbar navigation via the "Development" -> "Task" dropdown.
 */
export class TaskPage {
  readonly page: Page;

  // Sub-page objects
  readonly list: TaskListPage;
  readonly form: TaskFormPage;
  readonly detail: TaskDetailPage;

  // Top navigation bar elements (based on BlurAdmin sidebar/navbar markup)
  readonly developmentMenu: Locator;
  readonly taskMenuItem: Locator;

  // Common root locators
  readonly pageHeading: Locator;
  readonly refreshButton: Locator;
  readonly newTaskButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.list = new TaskListPage(page);
    this.form = new TaskFormPage(page);
    this.detail = new TaskDetailPage(page);

    // Top navbar "Development" link (scoped to visible element to avoid hidden responsive duplicates):
    // <a class="al-sidebar-list-link" ng-mouseenter="hoverItem($event, item)">...<span>Development</span></a>
    this.developmentMenu = page
      .locator('a.al-sidebar-list-link:has-text("Development") >> visible=true')
      .first();

    // Submenu "Task" link:
    // <ul class="submenu" id="navSub">...<a href="#/Development/Task"> Task </a>
    this.taskMenuItem = page
      .locator('a[href="#/Development/Task"], a[href*="Development/Task"], #navSub a:has-text("Task")')
      .locator('visible=true')
      .first();

    this.pageHeading = page.locator('#TaskTop, div[ng-if="AllTaskPage"]').first();
    this.refreshButton = this.list.refreshButton;
    this.newTaskButton = this.list.newTaskButton;
  }

  // ── Top Navigation Bar: Development Dropdown & Task Selection ────────────

  /**
   * Instantly checks if the Development dropdown menu is visible in the top navbar.
   */
  async isDevelopmentMenuVisibleInstant(): Promise<boolean> {
    return await this.developmentMenu.isVisible().catch(() => false);
  }

  /**
   * Instantly checks if the Task menu item in the dropdown is currently visible.
   */
  async isTaskMenuItemVisibleInstant(): Promise<boolean> {
    return await this.taskMenuItem.isVisible().catch(() => false);
  }

  /**
   * Hovers and clicks the Development menu in the navigation bar with waiting.
   * Triggers AngularJS ng-mouseenter="hoverItem($event, item)".
   */
  async clickDevelopmentMenu(timeout = 5000): Promise<void> {
    await this.developmentMenu.waitFor({ state: 'visible', timeout });
    await this.developmentMenu.hover();
    await this.developmentMenu.click().catch(() => {});
  }

  /**
   * Instantly clicks the Development menu in the top navigation bar without waiting.
   */
  async clickDevelopmentMenuInstant(): Promise<void> {
    await this.developmentMenu.hover().catch(() => {});
    await this.developmentMenu.click();
  }

  /**
   * Clicks the Task menu item inside the Development submenu (#navSub) with waiting.
   */
  async clickTaskMenuItem(timeout = 5000): Promise<void> {
    await this.taskMenuItem.waitFor({ state: 'visible', timeout });
    await this.taskMenuItem.click({ force: true });
  }

  /**
   * Instantly clicks the Task menu item inside the Development dropdown.
   */
  async clickTaskMenuItemInstant(): Promise<void> {
    await this.taskMenuItem.click({ force: true });
  }

  /**
   * Full UI navigation:
   * 1. Hovers over "Development" link (triggers AngularJS ng-mouseenter="hoverItem($event, item)").
   * 2. Waits for submenu (#navSub) and clicks the "Task" link (href="#/Development/Task").
   * 3. Confirms navigation to #/Development/Task and verifies Task board is loaded.
   */
  async navigateToTaskViaMenu(timeout = 15000): Promise<void> {
    console.log('📌 [TaskPage] Moving to "Development" menu in navigation bar...');

    // If BlurAdmin collapsed the top menu (e.g. narrow headless viewport), expand toggle or navigate to Task route
    const isMenuVisible = await this.developmentMenu.isVisible().catch(() => false);
    if (!isMenuVisible) {
      const toggle = this.page.locator('a.collapse-menu-link:visible, .collapse-menu-link:visible').first();
      if (await toggle.isVisible().catch(() => false)) {
        await toggle.click().catch(() => {});
      }
      const becameVisible = await this.developmentMenu.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);
      if (!becameVisible) {
        await this.page.goto('https://fragua.co.in/internal/qa/app/index.html#/Development/Task', {
          waitUntil: 'domcontentloaded',
        });
        await this.isLoaded(timeout);
        console.log('✅ [TaskPage] Navigated directly to Development Task page (collapsed menu fallback).');
        return;
      }
    }

    await this.developmentMenu.waitFor({ state: 'visible', timeout });

    // Trigger hover (mouseenter) to open #navSub
    await this.developmentMenu.hover();
    await this.developmentMenu.click().catch(() => {});

    console.log('📌 [TaskPage] Waiting for and clicking "Task" link (href="#/Development/Task")...');
    const isTaskVisible = await this.taskMenuItem.isVisible().catch(() => false);
    if (!isTaskVisible) {
      await this.page.waitForTimeout(200);
      await this.developmentMenu.hover();
    }

    await this.taskMenuItem.waitFor({ state: 'visible', timeout: 5000 }).catch(async () => {
      await this.developmentMenu.hover();
    });

    await this.taskMenuItem.click({ force: true });

    // Wait for URL to reflect #/Development/Task
    await this.page.waitForURL(/#\/Development\/Task/, { timeout }).catch(async () => {
      await this.taskMenuItem.click({ force: true }).catch(() => {});
      await this.page.waitForURL(/#\/Development\/Task/, { timeout: 5000 });
    });

    await this.isLoaded(timeout);
    console.log('✅ [TaskPage] Successfully navigated to Development Task page.');
  }

  /**
   * Instant UI navigation: Hovers Development then clicks Task.
   */
  async navigateToTaskViaMenuInstant(): Promise<void> {
    await this.clickDevelopmentMenuInstant();
    await this.clickTaskMenuItemInstant();
  }

  // ── Navigation & Readiness ────────────────────────────────────────────────

  /**
   * Navigates to the Development Task module.
   * If already logged in and the Development menu is visible on screen, navigates via the menu.
   * Otherwise navigates directly to the target URL.
   */
  async goto(options?: { forceDirectUrl?: boolean; timeout?: number }) {
    const timeout = options?.timeout || 15000;

    if (!options?.forceDirectUrl) {
      const isDevMenuVisible = await this.isDevelopmentMenuVisibleInstant();
      if (isDevMenuVisible) {
        await this.navigateToTaskViaMenu(timeout);
        return;
      }
    }

    await this.page.goto('https://fragua.co.in/internal/qa/app/index.html#/Development/Task', {
      waitUntil: 'domcontentloaded',
    });
  }

  /**
   * Verifies that the Task board is fully loaded.
   * Checks for #TaskTop panel (page root) AND AllTaskPage Kanban container.
   */
  async isLoaded(timeout = 15000) {
    // #TaskTop is the outer panel; AllTaskPage guards the Kanban board content
    await expect(this.page.locator('#TaskTop, div[ng-if="AllTaskPage"]').first())
      .toBeVisible({ timeout });
  }

  /**
   * Opens the task creation form and waits for it to be ready.
   */
  async openNewTaskForm(timeout = 10000) {
    await this.list.clickNewTask(timeout);
    await this.form.waitForLoaded(timeout);
  }
}
