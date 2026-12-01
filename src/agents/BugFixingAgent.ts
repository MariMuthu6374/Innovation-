import * as fs from 'fs';
import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { GeminiClient } from './GeminiClient';
import { PlaywrightRunnerHelper } from './PlaywrightRunnerHelper';
import {
  BugFixClassification,
  BugFixResult,
  LiveScreenSnapshot,
  ReviewVerdict,
  ScreenMapping,
  TaskRequirementContext,
  TestExecutionResult,
} from '../types/agent.types';
import { logFail, logInfo, logPass } from '../utils/testLogger';

interface BugFixLlmResponse {
  classification: BugFixClassification;
  rootCause: string;
  summary: string;
  recommendedAction: string;
  updatedSpecCode?: string;
}

/**
 * Bug Fixing Agent (Architecture Fallback Loop):
 * Invoked when:
 *   1. Testing Agent fails EVEN AFTER all Playwright retries are exhausted, OR
 *   2. Review Agent fails (missing requirement coverage, TypeScript error, or code-safety rule violation).
 *
 * Analyzes failure logs / review findings, identifies root cause, implements test fixes (without weakening assertions),
 * and re-verifies with `tsc --noEmit` + Playwright execution. Flags genuine ERP defects clearly.
 */
export class BugFixingAgent extends BaseAgent {
  private readonly runner: PlaywrightRunnerHelper;

  constructor(gemini: GeminiClient, runner: PlaywrightRunnerHelper, projectRoot?: string) {
    super({
      name: 'BugFixingAgent',
      role: 'bug-fixing',
      promptFileName: 'bug-fixing.agent.md',
      gemini,
      projectRoot,
    });
    this.runner = runner;
  }

  /**
   * Investigates test execution failures or Review Agent rejections and attempts validated test healing.
   */
  async analyzeAndFix(params: {
    task: TaskRequirementContext;
    screen: ScreenMapping;
    testResult: TestExecutionResult;
    liveSnapshot?: LiveScreenSnapshot;
    reviewVerdict?: ReviewVerdict;
    retries: number;
  }): Promise<{ fixResult: BugFixResult; updatedTestResult?: TestExecutionResult }> {
    const specPath = path.resolve(this.projectRoot, params.testResult.specFile);
    const planPath = path.resolve(this.projectRoot, params.testResult.planFile);

    const specCode = fs.existsSync(specPath) ? fs.readFileSync(specPath, 'utf-8') : '';
    const planMd = fs.existsSync(planPath) ? fs.readFileSync(planPath, 'utf-8') : '';
    const typeCheck = this.runner.runTypeCheck();

    const errorContextSnippet = this.loadErrorContextFromFailures(params.testResult);
    const triggerReason = params.reviewVerdict && !params.reviewVerdict.passed
      ? `REVIEW AGENT REJECTION:\n${JSON.stringify(params.reviewVerdict, null, 2)}`
      : `TEST FAILURES AFTER ${params.testResult.retriesConfigured} RETRIES:\n${JSON.stringify(params.testResult.failures, null, 2)}`;

    const prompt = [
      `Analyze the failure below for screen "${params.screen.screenName}" (Task ${params.task.taskNo}).`,
      '',
      'DECISION RULES:',
      '- Classify as "LOCATOR_OR_TIMING_HEALED" ONLY if the failure is caused by a shifted selector, missing wait, or page navigation.',
      '- Classify as "SPEC_OR_ASSERTION_FIXED" ONLY if fixing TypeScript compile errors or adding missing test coverage requested by Review Agent.',
      '- Classify as "REAL_APP_BUG" if a valid business assertion failed (e.g., expected validation message did not appear, wrong calculation, HTTP 500, missing field in live UI that was required by the Task). NEVER weaken or delete assertions to make a broken app pass!',
      '- If you provide "updatedSpecCode", it MUST be complete, valid TypeScript with NO empty catch blocks.',
      '',
      'Reply strictly as valid JSON matching:',
      '{',
      '  "classification": "LOCATOR_OR_TIMING_HEALED | SPEC_OR_ASSERTION_FIXED | REAL_APP_BUG | UNRESOLVED",',
      '  "rootCause": "concise root cause",',
      '  "summary": "what was found or changed",',
      '  "recommendedAction": "next step for QA/dev",',
      '  "updatedSpecCode": "full updated TypeScript file ONLY if fixing test/spec, otherwise omit"',
      '}',
      '',
      triggerReason,
      '',
      `TYPE CHECK (tsc --noEmit): passed=${typeCheck.passed}\n${typeCheck.output.slice(0, 2000)}`,
      '',
      errorContextSnippet ? `PLAYWRIGHT ERROR CONTEXT:\n${errorContextSnippet}` : '',
      '',
      params.liveSnapshot
        ? `LIVE ARIA SNAPSHOT (${params.liveSnapshot.url}):\n${params.liveSnapshot.ariaSnapshot.slice(0, 10_000)}`
        : 'No live ARIA snapshot available.',
      '',
      `TASK REQUIREMENT:\n${params.task.descriptionText}`,
      '',
      `TEST PLAN:\n${planMd.slice(0, 4000)}`,
      '',
      `CURRENT SPEC CODE (${params.testResult.specFile}):\n${specCode}`,
    ].join('\n');

    logInfo(`[${this.name}] Analyzing root cause...`);
    const raw = await this.askModel(
      prompt,
      'You are an Expert Playwright Bug Fixing & Triage Agent. Diagnose root causes accurately and never mask genuine application bugs.',
      0.1
    );

    const parsed = GeminiClient.parseJsonResponse<BugFixLlmResponse>(raw, 'BugFixingAgent');

    if (parsed.classification === 'REAL_APP_BUG' || !parsed.updatedSpecCode) {
      logFail(`[${this.name}] ${parsed.classification}: ${parsed.rootCause}`);
      return {
        fixResult: {
          classification: parsed.classification,
          rootCause: parsed.rootCause,
          summary: parsed.summary,
          modifiedFiles: [],
          reVerifiedPassed: false,
          recommendedAction: parsed.recommendedAction,
        },
      };
    }

    const fixedCode = GeminiClient.stripCodeFences(parsed.updatedSpecCode);
    fs.writeFileSync(specPath, fixedCode, 'utf-8');
    logInfo(`[${this.name}] Applied fix to ${params.testResult.specFile}. Validating with tsc + Playwright...`);

    const postTypeCheck = this.runner.runTypeCheck();
    if (!postTypeCheck.passed) {
      logFail(`[${this.name}] TypeScript check failed after proposed fix:\n${postTypeCheck.output}`);
      return {
        fixResult: {
          classification: 'UNRESOLVED',
          rootCause: `Proposed fix introduced TypeScript error: ${postTypeCheck.output.slice(0, 400)}`,
          summary: parsed.summary,
          modifiedFiles: [params.testResult.specFile],
          reVerifiedPassed: false,
          recommendedAction: parsed.recommendedAction,
        },
      };
    }

    const updatedTestResult = this.runner.runPlaywrightSpec(
      params.testResult.specFile,
      params.testResult.planFile,
      params.retries
    );

    if (updatedTestResult.passed) {
      logPass(`[${this.name}] Fix validated — tests now PASS!`);
    } else {
      logFail(`[${this.name}] Re-verification still failed after applying fix.`);
    }

    return {
      fixResult: {
        classification: parsed.classification,
        rootCause: parsed.rootCause,
        summary: parsed.summary,
        modifiedFiles: [params.testResult.specFile],
        reVerifiedPassed: updatedTestResult.passed,
        recommendedAction: parsed.recommendedAction,
      },
      updatedTestResult,
    };
  }

  private loadErrorContextFromFailures(testResult: TestExecutionResult): string {
    for (const f of testResult.failures) {
      if (f.screenshotPath) {
        const dir = path.dirname(f.screenshotPath);
        const errCtx = path.join(dir, 'error-context.md');
        if (fs.existsSync(errCtx)) {
          return fs.readFileSync(errCtx, 'utf-8').slice(0, 4000);
        }
      }
    }
    return testResult.rawOutput.slice(-2500);
  }
}
