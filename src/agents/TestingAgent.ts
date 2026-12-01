import * as fs from 'fs';
import * as path from 'path';
import { BaseAgent } from './BaseAgent';
import { GeminiClient } from './GeminiClient';
import { PlaywrightRunnerHelper } from './PlaywrightRunnerHelper';
import {
  LiveScreenSnapshot,
  ScreenMapping,
  TaskRequirementContext,
  TestExecutionResult,
} from '../types/agent.types';
import { logInfo, logPass } from '../utils/testLogger';

/**
 * Testing Agent (Architecture Step 2):
 * 1. Reads manual `.txt` test cases + existing `.spec.ts` (or runs in Greenfield mode if none exists)
 * 2. Plans combined regression + new requirement scenarios into `.plan.md`
 * 3. Generates runnable Playwright TypeScript tests into `.spec.ts` using live UI snapshot
 * 4. Runs tests via Playwright with configured automatic retries
 */
export class TestingAgent extends BaseAgent {
  private readonly runner: PlaywrightRunnerHelper;

  constructor(gemini: GeminiClient, runner: PlaywrightRunnerHelper, projectRoot?: string) {
    super({
      name: 'TestingAgent',
      role: 'testing',
      promptFileName: 'testing.agent.md',
      gemini,
      projectRoot,
    });
    this.runner = runner;
  }

  /**
   * Generates/updates the Markdown test plan (`.plan.md`) and Playwright TypeScript spec (`.spec.ts`).
   */
  async planAndGenerateTests(params: {
    task: TaskRequirementContext;
    screen: ScreenMapping;
    liveSnapshot?: LiveScreenSnapshot;
    dryRun?: boolean;
  }): Promise<{
    planFile: string;
    specFile: string;
    planMarkdown: string;
    specCode: string;
    manualTxtUsed: boolean;
    existingSpecUsed: boolean;
  }> {
    const manualTxtPath = path.resolve(this.projectRoot, params.screen.manualTxt);
    const specFileRel = params.screen.specFile;
    const specPath = path.resolve(this.projectRoot, specFileRel);
    const planFileRel = params.screen.planFile || specFileRel.replace(/\.spec\.ts$/, '.plan.md');
    const planPath = path.resolve(this.projectRoot, planFileRel);

    const manualTxtContent = fs.existsSync(manualTxtPath)
      ? fs.readFileSync(manualTxtPath, 'utf-8').trim()
      : '';
    const existingSpecContent = fs.existsSync(specPath)
      ? fs.readFileSync(specPath, 'utf-8').trim()
      : '';

    const uiSnapshotText = params.liveSnapshot
      ? `URL: ${params.liveSnapshot.url}\nARIA SNAPSHOT:\n${params.liveSnapshot.ariaSnapshot.slice(0, 8_000)}`
      : 'Live UI inspection was skipped (--skip-inspect). Rely on existing POMs/manual steps.';

    // ── Stage 1: Plan Combined Regression + Delta Test Cases ───────────────
    logInfo(`[${this.name}] Stage 1/2: Planning test cases into ${planFileRel}...`);
    const planPrompt = [
      `Create or update a complete structured Markdown Test Plan for ERP Screen: "${params.screen.screenName}".`,
      `MODE: ${existingSpecContent ? 'UPDATE EXISTING SUITE + DELTA REQUIREMENT' : 'GREENFIELD (Convert Manual .txt + New Requirement into Automated Plan)'}`,
      '',
      'REQUIREMENTS:',
      '1. Preserve ALL existing manual (.txt) and automated (.spec.ts) regression scenarios so existing behavior stays verified.',
      '2. Add Positive, Negative, Mandatory-Field, and Boundary validation scenarios for the New Task Requirement.',
      '3. Label each scenario with an ID (REG-01..., NEW-01...), Preconditions, Steps, and Expected Result.',
      '',
      `TASK NO: ${params.task.taskNo} | TITLE: ${params.task.title}`,
      `NEW TASK REQUIREMENT:\n${params.task.descriptionText}`,
      '',
      `EXISTING MANUAL TEST CASES (${params.screen.manualTxt}):\n${manualTxtContent || 'None provided.'}`,
      '',
      `EXISTING PLAYWRIGHT SPEC (${specFileRel}):\n${existingSpecContent || 'None (first automation run for this screen).'}`,
      '',
      `LIVE ERP SCREEN UI:\n${uiSnapshotText}`,
    ].join('\n');

    const testPlanMd = await this.askModel(
      planPrompt,
      'You are a Senior Enterprise ERP QA Architect. Output a clear, actionable Markdown test plan preserving all existing coverage plus new delta tests.',
      0.2
    );

    if (!params.dryRun) {
      fs.mkdirSync(path.dirname(planPath), { recursive: true });
      fs.writeFileSync(planPath, testPlanMd, 'utf-8');
      logPass(`[${this.name}] Test plan saved to ${planFileRel}`);
    }

    // ── Stage 2: Generate Playwright TypeScript Spec ───────────────────────
    logInfo(`[${this.name}] Stage 2/2: Generating Playwright TypeScript spec into ${specFileRel}...`);
    const specDepth = specFileRel.split(/[\\/]/).length - 1;
    const relToSrc = '../'.repeat(Math.max(1, specDepth)) + 'src';
    const baseUrl = process.env.ERP_APP_URL || process.env.BASE_URL || 'https://fragua.co.in/internal/qa/app/index.html';
    const targetUrl = params.screen.erpRoute.startsWith('http')
      ? params.screen.erpRoute
      : `${baseUrl.replace(/\/+$/, '')}/${params.screen.erpRoute.replace(/^\/+/, '')}`;

    const codePrompt = [
      `Convert the Test Plan below into runnable Playwright TypeScript code at "${specFileRel}".`,
      '',
      'STRICT TYPESCRIPT & PROJECT RULES:',
      `- Import { test, expect } from '@playwright/test'.`,
      `- Reuse LoginPage from '${relToSrc}/pages/LoginPage' (session is restored from state.json, call \`await loginPage.goto('${targetUrl}'); await loginPage.login();\`).`,
      '- NEVER use unhandled empty catch blocks (`catch {}` or `.catch(() => {})` hiding test errors). Let failures fail tests properly.',
      '- Use explicit TypeScript types where needed and resilient Playwright locators matching the live ARIA snapshot.',
      '- Include BOTH all existing regression test cases AND all new requirement test cases.',
      '- Do NOT hardcode secrets or API keys; read credentials from environment if needed.',
      '- Output ONLY raw TypeScript code. No markdown fences or prose.',
      '',
      `TARGET SCREEN URL: ${targetUrl}`,
      params.screen.apiEndpoints?.length ? `RELATED API ENDPOINTS: ${params.screen.apiEndpoints.join(', ')}` : '',
      '',
      `APPROVED TEST PLAN:\n${testPlanMd}`,
      '',
      `LIVE ERP SCREEN UI:\n${uiSnapshotText}`,
      '',
      existingSpecContent ? `EXISTING SPEC TO PRESERVE/EXTEND:\n${existingSpecContent}` : '',
    ].join('\n');

    const rawCode = await this.askModel(
      codePrompt,
      'You are a Principal Playwright TypeScript Engineer. Output ONLY clean, strict, compilable TypeScript test code.',
      0.15
    );
    const cleanTsCode = GeminiClient.stripCodeFences(rawCode);

    if (!params.dryRun) {
      fs.mkdirSync(path.dirname(specPath), { recursive: true });
      fs.writeFileSync(specPath, cleanTsCode, 'utf-8');
      logPass(`[${this.name}] Playwright spec saved to ${specFileRel}`);
    }

    return {
      planFile: planFileRel,
      specFile: specFileRel,
      planMarkdown: testPlanMd,
      specCode: cleanTsCode,
      manualTxtUsed: manualTxtContent.length > 0,
      existingSpecUsed: existingSpecContent.length > 0,
    };
  }

  /**
   * Executes the Playwright spec with automatic retries (`retries`).
   */
  executeTests(specFile: string, planFile: string, retries: number): TestExecutionResult {
    return this.runner.runPlaywrightSpec(specFile, planFile, retries);
  }
}
