import { chromium } from '@playwright/test';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import {
  LiveScreenSnapshot,
  ScreenMapping,
  TestExecutionResult,
  TestFailureDetail,
} from '../types/agent.types';
import { LoginPage } from '../pages/LoginPage';
import { logInfo, logPass, logFail } from '../utils/testLogger';

interface PlaywrightJsonSuite {
  title?: string;
  file?: string;
  specs?: PlaywrightJsonSpec[];
  suites?: PlaywrightJsonSuite[];
}

interface PlaywrightJsonSpec {
  title: string;
  file: string;
  line?: number;
  tests?: Array<{
    status?: string;
    results?: Array<{
      status?: string;
      error?: { message?: string; stack?: string };
      attachments?: Array<{ name?: string; path?: string }>;
    }>;
  }>;
}

/**
 * Shared Playwright, TypeScript compiler, and live DOM snapshot utilities
 * used across TestingAgent, ReviewAgent, and BugFixingAgent (prevents code duplication).
 */
export class PlaywrightRunnerHelper {
  readonly projectRoot: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || path.resolve(__dirname, '../..');
  }

  /**
   * Captures the live accessibility snapshot (ARIA tree) of a target ERP screen.
   */
  async captureLiveScreenSnapshot(
    screen: ScreenMapping,
    options: { headless: boolean }
  ): Promise<LiveScreenSnapshot> {
    const baseUrl = (process.env.ERP_APP_URL || process.env.BASE_URL || '').replace(/\/+$/, '');
    if (!baseUrl) {
      throw new Error('BASE_URL or ERP_APP_URL must be configured in .env for live screen inspection.');
    }

    const targetUrl = screen.erpRoute.startsWith('http')
      ? screen.erpRoute
      : `${baseUrl}/${screen.erpRoute.replace(/^\/+/, '')}`;

    logInfo(`[PlaywrightHelper] Inspecting live ERP screen: ${targetUrl}`);
    const browser = await chromium.launch({ headless: options.headless });
    const statePath = path.join(this.projectRoot, 'state.json');
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ...(fs.existsSync(statePath) ? { storageState: statePath } : {}),
    });

    try {
      const page = await context.newPage();
      const loginPage = new LoginPage(page);
      await loginPage.goto(targetUrl);
      await loginPage.login();

      // Re-navigate to target route in case login redirected to Dashboard
      if (!page.url().includes(screen.erpRoute.replace(/^#/, ''))) {
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
      }
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});

      let formTriggerClicked: string | undefined;
      if (screen.openFormSelector) {
        const trigger = page.locator(screen.openFormSelector).first();
        if (await trigger.isVisible({ timeout: 5000 }).catch(() => false)) {
          await trigger.click();
          await page.waitForTimeout(800);
          formTriggerClicked = screen.openFormSelector;
        }
      }

      const ariaSnapshot = await page.locator('body').ariaSnapshot();
      logPass(`[PlaywrightHelper] Captured ARIA snapshot (${ariaSnapshot.length} chars) from ${page.url()}`);

      return {
        url: page.url(),
        ariaSnapshot,
        capturedAt: new Date().toISOString(),
        formTriggerClicked,
      };
    } finally {
      await context.close();
      await browser.close();
    }
  }

  /**
   * Executes a single Playwright spec file with the requested retry count
   * and parses `reports/results.json` into structured counts and failure details.
   */
  runPlaywrightSpec(specFile: string, planFile: string, retries: number): TestExecutionResult {
    const absoluteSpec = path.isAbsolute(specFile)
      ? specFile
      : path.join(this.projectRoot, specFile);
    const relativeSpec = path.relative(this.projectRoot, absoluteSpec).replace(/\\/g, '/');

    logInfo(`[PlaywrightHelper] Executing "${relativeSpec}" with retries=${retries}...`);
    const start = Date.now();
    const isWin = process.platform === 'win32';

    const proc = spawnSync(
      isWin ? 'npx.cmd' : 'npx',
      ['playwright', 'test', relativeSpec, `--retries=${retries}`],
      {
        cwd: this.projectRoot,
        encoding: 'utf-8',
        env: { ...process.env, AGENT_TEST_RETRIES: String(retries) },
        shell: isWin,
      }
    );

    const durationMs = Date.now() - start;
    const rawOutput = `${proc.stdout || ''}\n${proc.stderr || ''}`.trim();
    const passed = proc.status === 0;

    const jsonReportPath = path.join(this.projectRoot, 'reports', 'results.json');
    const parsed = this.parseJsonReport(jsonReportPath);

    if (passed) {
      logPass(
        `[PlaywrightHelper] Suite PASSED (${parsed.passedCount}/${parsed.totalTests}, flaky-passed-on-retry=${parsed.flakyPassedOnRetryCount}) in ${(durationMs / 1000).toFixed(1)}s`
      );
    } else {
      logFail(
        `[PlaywrightHelper] Suite FAILED after retries=${retries} (${parsed.failedCount} failed, ${parsed.passedCount} passed)`
      );
    }

    return {
      passed,
      specFile: relativeSpec,
      planFile,
      totalTests: parsed.totalTests,
      passedCount: parsed.passedCount,
      failedCount: parsed.failedCount,
      flakyPassedOnRetryCount: parsed.flakyPassedOnRetryCount,
      retriesConfigured: retries,
      durationMs,
      failures: parsed.failures.length > 0 || passed
        ? parsed.failures
        : [
            {
              testTitle: relativeSpec,
              file: relativeSpec,
              errorMessage: rawOutput.slice(-2000) || `Playwright exited with status ${proc.status}`,
            },
          ],
      rawOutput,
    };
  }

  /**
   * Runs `npx tsc --noEmit` to confirm zero TypeScript compilation errors.
   */
  runTypeCheck(): { passed: boolean; output: string } {
    const isWin = process.platform === 'win32';
    const proc = spawnSync(isWin ? 'npx.cmd' : 'npx', ['tsc', '--noEmit'], {
      cwd: this.projectRoot,
      encoding: 'utf-8',
      shell: isWin,
    });
    const output = `${proc.stdout || ''}\n${proc.stderr || ''}`.trim();
    return { passed: proc.status === 0, output };
  }

  /**
   * Collects recent git diff / status summary if workspace is a Git repository.
   */
  getGitDiffSummary(): string {
    const proc = spawnSync('git', ['status', '--short'], {
      cwd: this.projectRoot,
      encoding: 'utf-8',
    });
    if (proc.status !== 0) {
      return 'Not a Git repository (skipped git diff check).';
    }
    const diffProc = spawnSync('git', ['diff', '--stat'], {
      cwd: this.projectRoot,
      encoding: 'utf-8',
    });
    return `GIT STATUS:\n${proc.stdout.trim() || '(clean)'}\n\nGIT DIFF STAT:\n${diffProc.stdout.trim() || '(no unstaged changes)'}`;
  }

  private parseJsonReport(reportPath: string): {
    totalTests: number;
    passedCount: number;
    failedCount: number;
    flakyPassedOnRetryCount: number;
    failures: TestFailureDetail[];
  } {
    if (!fs.existsSync(reportPath)) {
      return { totalTests: 0, passedCount: 0, failedCount: 0, flakyPassedOnRetryCount: 0, failures: [] };
    }

    try {
      const data = JSON.parse(fs.readFileSync(reportPath, 'utf-8')) as { suites?: PlaywrightJsonSuite[] };
      let totalTests = 0;
      let passedCount = 0;
      let failedCount = 0;
      let flakyPassedOnRetryCount = 0;
      const failures: TestFailureDetail[] = [];

      const visitSuite = (suite: PlaywrightJsonSuite) => {
        for (const spec of suite.specs || []) {
          for (const t of spec.tests || []) {
            totalTests += 1;
            const results = t.results || [];
            const last = results[results.length - 1];
            if (t.status === 'expected' || last?.status === 'passed') {
              passedCount += 1;
            } else if (t.status === 'flaky') {
              passedCount += 1;
              flakyPassedOnRetryCount += 1;
            } else {
              failedCount += 1;
              const trace = last?.attachments?.find(a => a.name === 'trace')?.path;
              const screenshot = last?.attachments?.find(a => a.name === 'screenshot')?.path;
              failures.push({
                testTitle: spec.title,
                file: spec.file,
                line: spec.line,
                errorMessage: last?.error?.message || `Status: ${t.status || 'failed'}`,
                stack: last?.error?.stack,
                tracePath: trace,
                screenshotPath: screenshot,
              });
            }
          }
        }
        for (const child of suite.suites || []) {
          visitSuite(child);
        }
      };

      for (const s of data.suites || []) {
        visitSuite(s);
      }
      return { totalTests, passedCount, failedCount, flakyPassedOnRetryCount, failures };
    } catch (err) {
      logFail(`[PlaywrightHelper] Could not parse results JSON: ${(err as Error).message}`);
      return { totalTests: 0, passedCount: 0, failedCount: 0, flakyPassedOnRetryCount: 0, failures: [] };
    }
  }
}
