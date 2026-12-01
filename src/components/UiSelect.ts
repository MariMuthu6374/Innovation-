import { Page, Locator } from '@playwright/test';

/**
 * Reusable helper class for AngularJS UI-Select components across all pages.
 * Supports both instant inspection and waiting/retrying methods for high performance and reliability.
 */
export class UiSelectComponent {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Instantly checks if the ui-select dropdown container is currently open.
   */
  async isOpenInstant(container: Locator): Promise<boolean> {
    const classAttr = await container.getAttribute('class').catch(() => '');
    if (classAttr && (classAttr.includes('open') || classAttr.includes('select2-dropdown-open'))) {
      return true;
    }
    const searchInput = container.locator('input.ui-select-search, input[type="search"]');
    return await searchInput.isVisible().catch(() => false);
  }

  /**
   * Opens the dropdown and waits for the search input to be interactable.
   * Uses JS evaluate click to reliably trigger AngularJS ng-click on the toggle
   * (the toggle span sits inside a ng-hide div with overflow:hidden).
   */
  async open(container: Locator, timeout = 5000): Promise<void> {
    const isOpen = await this.isOpenInstant(container);
    if (!isOpen) {
      // JS click dispatch bypasses Playwright actionability checks and fires native DOM events
      await container.evaluate((el: HTMLElement) => {
        const toggle =
          el.querySelector<HTMLElement>('.ui-select-toggle') ||
          el.querySelector<HTMLElement>('[aria-label="Select box activate"]');
        if (toggle) {
          toggle.click();
        } else {
          el.click();
        }
      });
    }
    // Scope search input to container — prevents matching another open dropdown
    const searchInput = container.locator('input.ui-select-search').first();
    await searchInput.waitFor({ state: 'visible', timeout });
  }

  /**
   * Closes the dropdown if it is currently open.
   */
  async close(container: Locator): Promise<void> {
    const isOpen = await this.isOpenInstant(container);
    if (isOpen) {
      await this.page.keyboard.press('Escape');
    }
  }

  /**
   * Instantly types search text into the currently open ui-select search input.
   * Uses pressSequentially (not fill) so AngularJS ng-model watchers fire correctly.
   */
  async typeSearchInstant(container: Locator, text: string): Promise<void> {
    const searchInput = container.locator('input.ui-select-search').first();
    await searchInput.click();
    await searchInput.evaluate((el: HTMLInputElement) => { el.value = ''; });
    await searchInput.pressSequentially(text, { delay: 80 });
  }

  /**
   * Selects an option by visible text with waiting for dropdown open, filter rendering, and choice click.
   * Scoped inside the container, matching .ui-select-choices-row or role="option" (div or li).
   */
  async selectOption(container: Locator, optionText: string, timeout = 8000): Promise<void> {
    await this.open(container, timeout);
    await this.typeSearchInstant(container, optionText);

    // Locate matching choice — scoped inside container (.ui-select-choices-row or role="option")
    const choiceRow = container
      .locator('.ui-select-choices-row, [role="option"]')
      .filter({ hasText: new RegExp(optionText.trim(), 'i') })
      .first();

    await choiceRow.waitFor({ state: 'visible', timeout });

    const inner = choiceRow.locator('.ui-select-choices-row-inner, a, span').first();
    if (await inner.isVisible().catch(() => false)) {
      await inner.click({ force: true });
    } else {
      await choiceRow.click({ force: true });
    }

    await this.page.waitForTimeout(300);
    const searchInput = container.locator('input.ui-select-search').first();
    if (await this.isOpenInstant(container)) {
      await searchInput.press('Enter').catch(() => {});
    }
  }

  /**
   * Instantly clicks a matching choice if already visible without waiting for search.
   * Scoped inside the container (.ui-select-choices-row or role="option").
   */
  async selectOptionInstant(container: Locator, optionText: string): Promise<void> {
    const choiceRow = container
      .locator('.ui-select-choices-row, [role="option"]')
      .filter({ hasText: new RegExp(optionText.trim(), 'i') })
      .first();
    const inner = choiceRow.locator('.ui-select-choices-row-inner, a, span').first();
    if (await inner.isVisible().catch(() => false)) {
      await inner.click({ force: true });
    } else {
      await choiceRow.click({ force: true });
    }
  }

  /**
   * Reads currently selected text displayed in the ui-select match label.
   */
  async getSelectedText(container: Locator): Promise<string> {
    const match = container.locator('.ui-select-match, .select2-chosen').first();
    const isVis = await match.isVisible().catch(() => false);
    if (!isVis) return '';
    const text = await match.innerText().catch(() => '');
    return text.trim();
  }

  /**
   * Clears the selected value if a clear button exists.
   */
  async clear(container: Locator): Promise<void> {
    const clearBtn = container.locator('.glyphicon-remove, [ng-click*="clear"]').first();
    if (await clearBtn.isVisible().catch(() => false)) {
      await clearBtn.click();
    }
  }
}
