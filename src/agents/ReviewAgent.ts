import * as fs from 'fs';
import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { GeminiClient } from './GeminiClient';
import { PlaywrightRunnerHelper } from './PlaywrightRunnerHelper';
import {
  ReviewVerdict,
  ScreenMapping,
  TaskRequirementContext,
  TestExecutionResult,
} from '../types/agent.types';
import { logFail, logInfo, logPass } from '../utils/testLogger';

interface ReviewLlmResponse {
  passed: boolean;
  requirementCoverageScore: number;
  coveredScenarios: string[];
  missingScenarios: string[];
  codeQualityIssues: string[];
  unintendedChanges: string[];
  summary: string;
}

/**
 * Review Agent (Architecture Gate after Testing Agent passes):
 * 1. Verifies requirement coverage (both manual `.txt` regression + new Task requirement)
 * 2. Reviews code quality & safety (`tsc --noEmit`, no unhandled empty catch blocks, no weakened assertions)
 * 3. Checks for unintended changes via git diff summary
 * 4. Confirms build & test pass evidence before handing off to Human Code Approval
 */
export class ReviewAgent extends BaseAgent {
  private readonly runner: PlaywrightRunnerHelper;

  constructor(gemini: GeminiClient, runner: PlaywrightRunnerHelper, projectRoot?: string) {
    super({
      name: 'ReviewAgent',
      role: 'review',
      promptFileName: 'review.agent.md',
      gemini,
      projectRoot,
    });
    this.runner = runner;
  }

  async reviewChanges(params: {
    task: TaskRequirementContext;
    screen: ScreenMapping;
    testResult: TestExecutionResult;
  }): Promise<ReviewVerdict> {
    logInfo(`[${this.name}] Reviewing coverage, code quality, unintended changes, and test evidence...`);

    const typeCheck = this.runner.runTypeCheck();
    const gitSummary = this.runner.getGitDiffSummary();

    const specPath = path.resolve(this.projectRoot, params.testResult.specFile);
    const planPath = path.resolve(this.projectRoot, params.testResult.planFile);
    const manualPath = path.resolve(this.projectRoot, params.screen.manualTxt);

    const specCode = fs.existsSync(specPath) ? fs.readFileSync(specPath, 'utf-8') : '';
    const planMd = fs.existsSync(planPath) ? fs.readFileSync(planPath, 'utf-8') : '';
    const manualTxt = fs.existsSync(manualPath) ? fs.readFileSync(manualPath, 'utf-8') : 'None provided.';

    const prompt = [
      `Review the automated tests generated/updated for Task ${params.task.taskNo} on screen "${params.screen.screenName}".`,
      '',
      'AUDIT CHECKLIST (reject with passed=false if any major check fails):',
      '1. Requirement Coverage: Are ALL points of NEW TASK REQUIREMENT and existing MANUAL TEST CASES covered in the spec?',
      '2. Code Quality & Safety: Are TypeScript types valid (`tsc --noEmit` must pass), zero empty catch blocks, no hardcoded secrets, meaningful `expect(...)` assertions?',
      '3. Unintended Changes: Did the change stay scoped to the target screen files without unrelated edits?',
      '4. Test Evidence: Did the Playwright run pass cleanly?',
      '',
      'Reply strictly as valid JSON:',
      '{',
      '  "passed": true,',
      '  "requirementCoverageScore": 95,',
      '  "coveredScenarios": ["..."],',
      '  "missingScenarios": [],',
      '  "codeQualityIssues": [],',
      '  "unintendedChanges": [],',
      '  "summary": "1-2 sentence verdict"',
      '}',
      '',
      `BUILD / TYPECHECK EVIDENCE (npx tsc --noEmit): passed=${typeCheck.passed}\n${typeCheck.output.slice(0, 1500)}`,
      '',
      `TEST EXECUTION EVIDENCE: passed=${params.testResult.passed}, total=${params.testResult.totalTests}, passedCount=${params.testResult.passedCount}, failedCount=${params.testResult.failedCount}, flakyRetriesUsed=${params.testResult.flakyPassedOnRetryCount}`,
      '',
      gitSummary,
      '',
      `NEW TASK REQUIREMENT:\n${params.task.descriptionText}`,
      '',
      `EXISTING MANUAL TEST CASES (${params.screen.manualTxt}):\n${manualTxt.slice(0, 4000)}`,
      '',
      `TEST PLAN (${params.testResult.planFile}):\n${planMd.slice(0, 4000)}`,
      '',
      `SPEC CODE (${params.testResult.specFile}):\n${specCode}`,
    ].join('\n');

    const raw = await this.askModel(
      prompt,
      'You are a Strict Principal QA Code Reviewer. Reject specs with missing requirement assertions, empty catch blocks, or compile failures.',
      0.1
    );

    const parsed = GeminiClient.parseJsonResponse<ReviewLlmResponse>(raw, 'ReviewAgent');

    // Enforce deterministic hard gates in addition to LLM audit
    const hardIssues = [...(parsed.codeQualityIssues || [])];
    if (!typeCheck.passed) {
      hardIssues.push(`TypeScript compilation failed: ${typeCheck.output.slice(0, 300)}`);
    }
    if (!params.testResult.passed) {
      hardIssues.push('Playwright test execution did not pass.');
    }

    const finalPassed = Boolean(parsed.passed) && typeCheck.passed && params.testResult.passed;

    if (finalPassed) {
      logPass(`[${this.name}] REVIEW PASSED (coverage=${parsed.requirementCoverageScore}%) — Ready for Human Code Approval.`);
    } else {
      logFail(`[${this.name}] REVIEW FAILED: ${parsed.summary}`);
    }

    return {
      passed: finalPassed,
      requirementCoverageScore: parsed.requirementCoverageScore ?? 0,
      coveredScenarios: parsed.coveredScenarios || [],
      missingScenarios: parsed.missingScenarios || [],
      codeQualityIssues: hardIssues,
      unintendedChanges: parsed.unintendedChanges || [],
      typeCheckPassed: typeCheck.passed,
      summary: parsed.summary,
    };
  }
}
