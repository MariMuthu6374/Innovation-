import { Page, Locator } from '@playwright/test';

/**
 * Represents a single option in the ui-select Task No dropdown.
 */
export interface TaskDropdownOption {
  taskNo: string;
  element: Locator;
}

/**
 * Page object for Task Selection and Description UI on the Development Task board.
 * Targets:
 * - Angular ui-select Task Dropdown (TaskSearch.TaskList)
 * - Task Details Description fields (taskDescription with ng-bind-html="x.TaskDesc")
 */
export class AITestcasesPage {
  readonly page: Page;

  // ── Task Dropdown Locators ───────────────────────────────────────────────
  readonly taskDropdownContainer: Locator;
  readonly taskDropdownToggle: Locator;
  readonly taskDropdownPlaceholder: Locator;
  readonly taskDropdownSelectedMatch: Locator;
  readonly taskDropdownSearchInput: Locator;
  readonly taskDropdownChoicesList: Locator;
  readonly taskDropdownChoiceRows: Locator;

  // ── Description Fields Locators ──────────────────────────────────────────
  readonly taskDetailsPanel: Locator;
  readonly taskHeading: Locator;
  readonly descriptionLabel: Locator;
  readonly descriptionContainers: Locator;
  readonly descriptionHtmlElements: Locator;

  constructor(page: Page) {
    this.page = page;

    // 1. Task Dropdown Elements (Angular ui-select-bootstrap)
    // Root container: .custom-task-dropdown or div[ng-model="TaskSearch.TaskList"]
    this.taskDropdownContainer = page.locator('.custom-task-dropdown, div[ng-model="TaskSearch.TaskList"]');

    // Toggle: the outer container itself is clickable via JS dispatch (toggle span is inside ng-hide div)
    this.taskDropdownToggle = this.taskDropdownContainer.locator('.ui-select-match .ui-select-toggle').first();

    // Placeholder text: span.ui-select-placeholder ("Task No")
    this.taskDropdownPlaceholder = this.taskDropdownContainer.locator('.ui-select-placeholder');

    // Selected value container: .ui-select-match
    this.taskDropdownSelectedMatch = this.taskDropdownContainer.locator('.ui-select-match');

    // Search input (visible when dropdown is open): input.ui-select-search (inside the container)
    this.taskDropdownSearchInput = this.taskDropdownContainer.locator('input.ui-select-search');

    // Choices dropdown popup list inside the container (custom-task-dropdown)
    this.taskDropdownChoicesList = this.taskDropdownContainer.locator('.ui-select-choices, .dropdown-menu, [role="listbox"]').first();

    // Individual choice rows inside choices list (rendered as div or li with .ui-select-choices-row or role="option")
    this.taskDropdownChoiceRows = this.taskDropdownContainer.locator('.ui-select-choices-row, [role="option"]');

    // 2. Task Details & Description Elements
    // Outer scrollable panel
    this.taskDetailsPanel = page.locator('div[ba-panel][ba-panel-class="with-scroll"], div.panel.with-scroll');

    // Task title/number heading displayed at the top of details (e.g. RNTSK-5756 ERP Mobile App...)
    this.taskHeading = page.locator('h3, h4, .panel-title, div:has-text("RNTSK-")').filter({ hasText: /RNTSK-\d+/ }).first();

    // Description Label
    this.descriptionLabel = page.locator('label.ng-scope, label').filter({ hasText: /^Description$/ }).first();

    // Description container items: ng-repeat="x in taskDescription track by $index"
    this.descriptionContainers = page.locator('div.form-group[ng-repeat*="taskDescription"]');

    // Description HTML content: div[ng-bind-html="x.TaskDesc"]
    this.descriptionHtmlElements = page.locator('div[ng-bind-html="x.TaskDesc"], div.ng-binding[ng-bind-html*="TaskDesc"]');
  }

  // ── Navigation & Screen Readiness ────────────────────────────────────────
  async gotoTaskPage(): Promise<void> {
    const devMenu = this.page
      .locator('a.al-sidebar-list-link:has-text("Development"), li:has-text("Development") a.al-sidebar-list-link')
      .first();
    const isDevVisible = await devMenu.isVisible().catch(() => false);

    if (isDevVisible) {
      await this.navigateToTaskViaMenu();
      return;
    }

    await this.page.goto('https://fragua.co.in/internal/qa/app/index.html#/Development/Task', {
      waitUntil: 'domcontentloaded',
    });
  }

  /**
   * Navigates via the top navbar by hovering Development and clicking Task.
   */
  async navigateToTaskViaMenu(timeout = 15000): Promise<void> {
    const devMenu = this.page
      .locator('a.al-sidebar-list-link:has-text("Development"), li:has-text("Development") a.al-sidebar-list-link')
      .first();
    const taskLink = this.page
      .locator('a[href="#/Development/Task"], a[href*="Development/Task"], #navSub a:has-text("Task")')
      .first();

    await devMenu.waitFor({ state: 'visible', timeout });
    await devMenu.hover();
    await devMenu.click().catch(() => {});

    await taskLink.waitFor({ state: 'visible', timeout });
    await taskLink.click({ force: true });
    await this.page.waitForURL(/#\/Development\/Task/, { timeout });
  }

  // ── Separate Instant vs Waiting Methods for Dropdown State ───────────────

  /**
   * Instant check: returns true if the task dropdown is currently open (no waiting).
   */
  async isDropdownOpenInstant(): Promise<boolean> {
    const classAttr = await this.taskDropdownContainer.getAttribute('class').catch(() => '');
    if (classAttr && classAttr.includes('open')) return true;
    return await this.taskDropdownSearchInput.isVisible().catch(() => false);
  }

  /**
   * Waits for the task dropdown to open and the search input to be interactable.
   */
  async waitForDropdownOpen(timeout = 5000): Promise<void> {
    await this.taskDropdownSearchInput.waitFor({ state: 'visible', timeout });
  }

  /**
   * Opens the task dropdown if not already open.
   * Uses JS dispatchEvent('click') to reliably trigger AngularJS ng-click on the toggle
   * span which sits inside a ng-hide div (overflow:hidden, display issues prevent normal click).
   */
  async openTaskDropdown(timeout = 5000): Promise<void> {
    if (await this.isDropdownOpenInstant()) {
      return;
    }
    // Use JavaScript click dispatch — bypasses Playwright's actionability checks
    // AngularJS listens to native DOM events; dispatchEvent fires them correctly
    await this.taskDropdownContainer.evaluate((el: HTMLElement) => {
      const toggle =
        el.querySelector<HTMLElement>('.ui-select-toggle') ||
        el.querySelector<HTMLElement>('[aria-label="Select box activate"]');
      if (toggle) {
        toggle.click();
      } else {
        el.click();
      }
    });
    await this.waitForDropdownOpen(timeout);
  }

  /**
   * Instant search input entry — uses fill + dispatchEvent('input') so AngularJS
   * $select.search updates and the customTaskFilter filters the choices list.
   * Assumes dropdown is already open and search input is visible.
   */
  async searchTaskInstant(taskNo: string): Promise<void> {
    await this.taskDropdownSearchInput.fill(taskNo);
    // Dispatch 'input' event so AngularJS ng-model ($select.search) picks up the new value
    await this.taskDropdownSearchInput.dispatchEvent('input');
  }

  /**
   * Searches for a task: ensures dropdown is open, fills the search input,
   * and fires input event so AngularJS customTaskFilter re-runs the choices filter.
   */
  async searchTask(taskNo: string, timeout = 5000): Promise<void> {
    await this.openTaskDropdown(timeout);
    await this.taskDropdownSearchInput.waitFor({ state: 'visible', timeout });
    await this.taskDropdownSearchInput.fill(taskNo);
    // Fire 'input' event — AngularJS $select.search watcher filters AllTaskNo list
    await this.taskDropdownSearchInput.dispatchEvent('input');
    // Small pause for AngularJS digest cycle to re-render filtered choices
    await this.page.waitForTimeout(300);
  }

  /**
   * Instant selection: clicks the matching option in the dropdown without re-opening.
   * Targets .ui-select-choices-row or .ui-select-choices-row-inner as per AngularJS ui-select markup.
   */
  async selectChoiceInstant(taskNo: string): Promise<void> {
    const choice = this.taskDropdownContainer
      .locator('.ui-select-choices-row, [role="option"]')
      .filter({ hasText: new RegExp(taskNo.trim(), 'i') })
      .first();
    const inner = choice.locator('.ui-select-choices-row-inner, a, span').first();
    if (await inner.isVisible().catch(() => false)) {
      await inner.click({ force: true });
    } else {
      await choice.click({ force: true });
    }
  }

  /**
   * Full task selection:
   * 1. Opens the dropdown via JS dispatch (AngularJS ng-click compatible)
   * 2. Fills search input + fires input event (AngularJS customTaskFilter re-runs)
   * 3. Waits for matching choice row (.ui-select-choices-row) to appear
   * 4. Clicks the choice or presses Enter to trigger openTask(TaskSearch.TaskList)
   */
  async selectTask(taskNo: string, timeout = 10000): Promise<void> {
    await this.searchTask(taskNo, timeout);

    const matchingChoice = this.taskDropdownContainer
      .locator('.ui-select-choices-row, [role="option"]')
      .filter({ hasText: new RegExp(taskNo.trim(), 'i') })
      .first();

    await matchingChoice.waitFor({ state: 'visible', timeout });

    const inner = matchingChoice.locator('.ui-select-choices-row-inner, a, span').first();
    if (await inner.isVisible().catch(() => false)) {
      await inner.click({ force: true });
    } else {
      await matchingChoice.click({ force: true });
    }

    // In AngularJS ui-select bootstrap, if dropdown is still open after click, press Enter on the search input
    await this.page.waitForTimeout(300);
    if (await this.isDropdownOpenInstant()) {
      await this.taskDropdownSearchInput.press('Enter').catch(() => {});
    }
  }

  /**
   * Reads currently selected task text displayed in the dropdown toggle/match.
   */
  async getSelectedTaskText(): Promise<string> {
    const text = await this.taskDropdownSelectedMatch.innerText().catch(() => '');
    return text.trim();
  }

  // ── Separate Instant vs Waiting Methods for Description Fields ───────────

  /**
   * Instant check: returns true if the Description section is currently displayed.
   */
  async isDescriptionVisibleInstant(): Promise<boolean> {
    return await this.descriptionLabel.isVisible().catch(() => false);
  }

  /**
   * Waits for the task description container and label to be visible.
   */
  async waitForDescriptionLoaded(timeout = 15000): Promise<void> {
    await this.descriptionLabel.waitFor({ state: 'visible', timeout });
    await this.descriptionHtmlElements.first().waitFor({ state: 'visible', timeout });
  }

  /**
   * Instant read of description text (does not wait if not yet loaded).
   */
  async getTaskDescriptionTextInstant(): Promise<string> {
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
   * Reads task description text after ensuring it is loaded.
   */
  async getTaskDescriptionText(timeout = 15000): Promise<string> {
    await this.waitForDescriptionLoaded(timeout);
    return await this.getTaskDescriptionTextInstant();
  }

  /**
   * Reads raw task description HTML from `ng-bind-html="x.TaskDesc"`.
   */
  async getTaskDescriptionHtml(timeout = 15000): Promise<string> {
    await this.waitForDescriptionLoaded(timeout);
    const count = await this.descriptionHtmlElements.count();
    if (count === 0) return '';
    const htmls: string[] = [];
    for (let i = 0; i < count; i++) {
      const h = await this.descriptionHtmlElements.nth(i).innerHTML();
      if (h.trim()) htmls.push(h.trim());
    }
    return htmls.join('\n<hr/>\n');
  }

  /**
   * Returns all description entries as an array (for multi-entry descriptions).
   */
  async getAllDescriptionEntries(timeout = 15000): Promise<string[]> {
    await this.waitForDescriptionLoaded(timeout);
    const count = await this.descriptionHtmlElements.count();
    const result: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await this.descriptionHtmlElements.nth(i).innerText();
      result.push(text.trim());
    }
    return result;
  }
}

export default AITestcasesPage;

