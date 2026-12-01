import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
dotenv.config({ path: path.resolve(__dirname, '.env') });

const statePath = path.resolve(__dirname, 'state.json');

/**
 * Playwright Test Configuration
 * Matching ERP.Automation.WEB architecture & formats
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,

  globalSetup: require.resolve('./tests/global-setup'),
  globalTeardown: require.resolve('./tests/global-teardown'),

  forbidOnly: !!process.env.CI,
  timeout: 120_000,
  retries: process.env.AGENT_TEST_RETRIES !== undefined ? Number(process.env.AGENT_TEST_RETRIES) : 2,
  workers: 1,

  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports', open: 'never' }],
    ['junit', { outputFile: 'reports/junit/results.xml' }],
    ['json', { outputFile: 'reports/results.json' }],
    ['allure-playwright', { detail: true, outputFolder: 'allure-results', clean: true }],
  ],

  use: {
    baseURL: process.env.BASE_URL || 'https://qa.example.com/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: (process.env.ENABLE_VIDEO === 'true' || process.env.ENABLE_VIDEO_RECORDING === 'true')
      ? {
          mode: 'retain-on-failure',
          size: { width: 1280, height: 720 },
        }
      : undefined,
    storageState: fs.existsSync(statePath) ? statePath : undefined,
    actionTimeout: 30_000,
  },

  expect: {
    timeout: 15_000,
  },

  projects: [
    {
      name: 'chromium',
      use: {
        viewport: process.env.CI ? { width: 1920, height: 1080 } : null,
        launchOptions: {
          args: process.env.CI ? [] : ['--start-maximized'],
        },
      },
    },
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'] },
    // },
    // {
    //   name: 'webkit',
    //   use: { ...devices['Desktop Safari'] },
    // },
  ],
});
