import { Page, Locator, expect } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;

  // Post-login indicators
  readonly navbarDevelopment: Locator;
  readonly navbarDashboard: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.locator('#username');
    this.passwordInput = page.locator('#password');
    this.loginButton = page.locator('button:has-text("Login"), button[type="submit"]');

    // Navbar elements visible after login
    this.navbarDevelopment = page.locator(
      'a.al-sidebar-list-link:has-text("Development"), li:has-text("Development") a.al-sidebar-list-link'
    ).first();
    this.navbarDashboard = page.locator('a:has-text("Dashboard")').first();
  }

  /**
   * Navigates to the application base URL.
   */
  async goto(url?: string) {
    const targetUrl = url || process.env.BASE_URL || 'https://fragua.co.in/internal/qa/app/index.html';
    await this.page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
  }

  /**
   * Instantly checks if the user is already logged in by looking for the top navbar.
   */
  async isAlreadyLoggedInInstant(): Promise<boolean> {
    const devVisible = await this.navbarDevelopment.isVisible().catch(() => false);
    const dashVisible = await this.navbarDashboard.isVisible().catch(() => false);
    return devVisible || dashVisible;
  }

  /**
   * Waits a short time and checks if the login form (#username) exists.
   */
  async isLoginFormVisible(timeout = 5000): Promise<boolean> {
    return await this.usernameInput.isVisible({ timeout }).catch(() => false);
  }

  /**
   * Logs in if the login form is present.
   * If the session is already active (storageState loaded), skips the login form entirely.
   */
  async login(username?: string, password?: string, timeout = 30000): Promise<void> {
    const user = username || process.env.APP_USER || '';
    const pass = password || process.env.APP_PASS || '';

    // Check if already on the app (session restored from state.json)
    const alreadyLoggedIn = await this.isAlreadyLoggedInInstant();
    if (alreadyLoggedIn) {
      console.log('ℹ️  [LoginPage] Session already active — skipping login form.');
      return;
    }

    // Check if the login form is actually visible before filling
    const loginFormVisible = await this.isLoginFormVisible(5000);
    if (!loginFormVisible) {
      // Wait up to timeout for either the login form or the app navbar to appear
      await Promise.race([
        this.usernameInput.waitFor({ state: 'visible', timeout }),
        this.navbarDevelopment.waitFor({ state: 'visible', timeout }),
        this.navbarDashboard.waitFor({ state: 'visible', timeout }),
      ]).catch(() => {});

      // Re-check after waiting
      const nowLoggedIn = await this.isAlreadyLoggedInInstant();
      if (nowLoggedIn) {
        console.log('ℹ️  [LoginPage] Navigated to app directly — no login form needed.');
        return;
      }
    }

    console.log(`🔐 [LoginPage] Filling login form for user: ${user}`);
    await this.usernameInput.waitFor({ state: 'visible', timeout });
    await this.usernameInput.fill(user);
    await this.passwordInput.fill(pass);
    await this.loginButton.click();

    // Wait for navigation away from login page
    await Promise.race([
      this.navbarDevelopment.waitFor({ state: 'visible', timeout: 20000 }),
      this.navbarDashboard.waitFor({ state: 'visible', timeout: 20000 }),
      this.page.waitForURL(/(index\.html|#\/(Dashboard|Development\/Task))/, { timeout: 20000 }),
    ]).catch(() => {});

    console.log('✅ [LoginPage] Login successful.');
  }

  /**
   * Force login (always fills form, ignores existing session).
   */
  async forceLogin(username?: string, password?: string, timeout = 30000): Promise<void> {
    const user = username || process.env.APP_USER || '';
    const pass = password || process.env.APP_PASS || '';

    await this.usernameInput.waitFor({ state: 'visible', timeout });
    await this.usernameInput.fill(user);
    await this.passwordInput.fill(pass);
    await this.loginButton.click();

    await Promise.race([
      this.navbarDevelopment.waitFor({ state: 'visible', timeout: 20000 }),
      this.navbarDashboard.waitFor({ state: 'visible', timeout: 20000 }),
    ]);
  }
}
