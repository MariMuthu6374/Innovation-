import { chromium, FullConfig } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

async function globalSetup(config: FullConfig) {
  console.log('\n🚀 [Global Setup] Initializing test execution environment...');

  // 1. Clean up old report files from previous runs
  const failuresDir = path.resolve(__dirname, '../src/reports/failures');
  if (fs.existsSync(failuresDir)) {
    const allFiles = fs.readdirSync(failuresDir)
      .map(f => ({ name: f, fullPath: path.join(failuresDir, f), mtime: fs.statSync(path.join(failuresDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);

    // Keep only the 2 most recent HTML/PDF files
    const htmlFiles = allFiles.filter(f => f.name.endsWith('.html'));
    htmlFiles.slice(2).forEach(f => { try { fs.unlinkSync(f.fullPath); } catch (e) { } });

    const pdfFiles = allFiles.filter(f => f.name.endsWith('.pdf'));
    pdfFiles.slice(2).forEach(f => { try { fs.unlinkSync(f.fullPath); } catch (e) { } });

    // Clean loose PNG files
    allFiles.filter(f => f.name.endsWith('.png')).forEach(f => { try { fs.unlinkSync(f.fullPath); } catch (e) { } });
  }

  // 2. Clean up old allure-results folder
  const allureResultsDir = path.resolve(__dirname, '../allure-results');
  if (fs.existsSync(allureResultsDir)) {
    try {
      fs.rmSync(allureResultsDir, { recursive: true, force: true });
      console.log('🧹 Cleaned up old allure-results/ folder');
    } catch (e) {
      console.warn('⚠️ Failed to clean allure-results/');
    }
  }

  // 3. Optional Authentication / Session Initialization
  const baseURL = process.env.BASE_URL;
  const user = process.env.APP_USER;
  const pass = process.env.APP_PASS;

  if (user && pass && baseURL && baseURL !== 'https://qa.example.com/') {
    console.log(`🔐 [Global Setup] Authenticating user (${user})...`);
    const browser = await chromium.launch();
    const context = await browser.newContext({ baseURL });
    context.setDefaultTimeout(60_000);
    context.setDefaultNavigationTimeout(60_000);

    try {
      const page = await context.newPage();
      await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
      await page.fill('#username', user);
      await page.fill('#password', pass);
      await page.click('button:has-text("Login"), button[type="submit"]');
      await page.waitForURL(/#\/(Dashboard|Development\/Task)/, { timeout: 20000 });
      await context.storageState({ path: 'state.json' });
      console.log('✅ Session state saved to state.json');
    } catch (error) {
      console.warn('⚠️ Global login skipped or failed:', (error as Error).message);
    } finally {
      await browser.close();
    }
  } else {
    console.log('ℹ️ [Global Setup] Skipping auto-login (update .env with APP_USER and APP_PASS to enable).');
  }

  console.log('✅ [Global Setup] Setup completed.\n');
}

export default globalSetup;

