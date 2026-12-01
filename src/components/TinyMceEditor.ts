import { Page, Locator } from '@playwright/test';

/**
 * Reusable helper class for TinyMCE rich text editor integration.
 * Handles both iframe-based direct entry and window.tinymce JS API for high reliability.
 */
export class TinyMceEditorComponent {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Locates the TinyMCE editor iframe for a given editor element or container.
   */
  getEditorIframe(editorIdOrSelector: string): Locator {
    if (editorIdOrSelector.startsWith('#')) {
      const id = editorIdOrSelector.substring(1);
      return this.page.frameLocator(`iframe#${id}_ifr, iframe[id*="${id}"]`).locator('body#tinymce');
    }
    return this.page.frameLocator(`iframe[id*="${editorIdOrSelector}"]`).locator('body#tinymce');
  }

  /**
   * Sets content of a TinyMCE editor instance with waiting.
   * Employs JS evaluation first for speed and cleanliness, falling back to direct iframe filling.
   */
  async setContent(editorId: string, content: string, timeout = 10000): Promise<void> {
    const cleanId = editorId.replace(/^#/, '');

    // Wait for either the tinymce JS object or the iframe to be ready
    await this.page.waitForFunction(
      (id) => {
        const win = window as any;
        return (win.tinymce && win.tinymce.get(id)) || document.querySelector(`iframe#${id}_ifr`);
      },
      cleanId,
      { timeout }
    );

    const success = await this.page.evaluate(
      ({ id, text }) => {
        const win = window as any;
        if (win.tinymce && win.tinymce.get(id)) {
          win.tinymce.get(id).setContent(text);
          win.tinymce.get(id).fire('change');
          return true;
        }
        return false;
      },
      { id: cleanId, text: content }
    ).catch(() => false);

    if (!success) {
      // Fallback to typing in iframe body
      const iframeBody = this.getEditorIframe(cleanId);
      await iframeBody.waitFor({ state: 'visible', timeout });
      await iframeBody.fill(content);
    }
  }

  /**
   * Instantly sets editor content using the tinymce API without waiting.
   */
  async setContentInstant(editorId: string, content: string): Promise<boolean> {
    const cleanId = editorId.replace(/^#/, '');
    return await this.page.evaluate(
      ({ id, text }) => {
        const win = window as any;
        if (win.tinymce && win.tinymce.get(id)) {
          win.tinymce.get(id).setContent(text);
          win.tinymce.get(id).fire('change');
          return true;
        }
        return false;
      },
      { id: cleanId, text: content }
    ).catch(() => false);
  }

  /**
   * Retrieves the current HTML or text content from TinyMCE.
   */
  async getContent(editorId: string): Promise<string> {
    const cleanId = editorId.replace(/^#/, '');
    const text = await this.page.evaluate((id) => {
      const win = window as any;
      if (win.tinymce && win.tinymce.get(id)) {
        return win.tinymce.get(id).getContent();
      }
      return '';
    }, cleanId).catch(() => '');

    if (text) return text;

    const iframeBody = this.getEditorIframe(cleanId);
    return await iframeBody.innerText().catch(() => '');
  }

  /**
   * Clears the editor content.
   */
  async clear(editorId: string): Promise<void> {
    await this.setContent(editorId, '');
  }
}
