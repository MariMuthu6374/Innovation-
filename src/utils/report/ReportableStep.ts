import { test, Page } from '@playwright/test';
import { printStepBanner, printSuccessBanner, printFailureBanner } from './consoleHelper';

interface StepReport {
    addStep: (stepName: string, status: 'PASS' | 'FAIL', message: string, screenshotPath?: string) => void;
}

/**
 * Wraps a block of test code with Playwright's `test.step`, automatically catches errors,
 * captures a screenshot upon failure, logs the step to the provided report object,
 * and re-throws the error to ensure the test fails.
 */
export async function executeReportableStep(
    page: Page,
    stepName: string,
    passMessage: string,
    report: StepReport,
    action: () => Promise<void>
) {
    await test.step(stepName, async () => {
        printStepBanner(stepName);
        try {
            await action();
            printSuccessBanner(passMessage);
            report.addStep(stepName, 'PASS', passMessage);
        } catch (err: any) {
            const timestamp = Date.now();
            const safeStepName = stepName.replace(/[^a-z0-9]/gi, '_').toLowerCase();
            const screenshotPath = `reports/failures/bug-${safeStepName}-${timestamp}.png`;
            
            await page.screenshot({ path: screenshotPath }).catch(() => {
                console.error(`Failed to capture screenshot for step: ${stepName}`);
            });
            
            printFailureBanner(`Failed: ${err.message || 'Unexpected crash'}`);
            report.addStep(stepName, 'FAIL', err.message || 'Unexpected crash', screenshotPath);
            throw err;
        }
    });
}

