import { chromium } from '@playwright/test';
import * as fs from 'fs';
import { BaseAgent } from './BaseAgent';
import { GeminiClient } from './GeminiClient';
import { ScreenMapping, TaskRequirementContext } from '../types/agent.types';
import { LoginPage } from '../pages/LoginPage';
import { TaskPage } from '../pages/TaskPage';
import { selectTaskAndExtractDescriptionFlow } from '../flows/AI-testcasesFlows';
import { logInfo, logPass } from '../utils/testLogger';

/**
 * Agent responsible for fetching and normalizing Task requirements
 * from the internal Task Portal (or a local requirement override file).
 */
export class TaskRequirementAgent extends BaseAgent {
  constructor(gemini: GeminiClient, projectRoot?: string) {
    super({
      name: 'TaskRequirementAgent',
      role: 'task-reader',
      promptFileName: 'task-reader.agent.md',
      gemini,
      projectRoot,
    });
  }

  /**
   * Fetches requirement details for `taskNo` from either `requirementFileOverride` or the live Task portal,
   * then matches or resolves the target `ScreenMapping` from `screenMap`.
   */
  async readTaskAndResolveScreen(params: {
    taskNo: string;
    screenMap: Record<string, ScreenMapping>;
    screenOverride?: string;
    requirementFileOverride?: string;
    headless?: boolean;
  }): Promise<{ task: TaskRequirementContext; screen: ScreenMapping }> {
    const task = params.requirementFileOverride
      ? this.loadFromRequirementFile(params.taskNo, params.requirementFileOverride, params.screenOverride)
      : await this.scrapeFromInternalPortal(params.taskNo, params.headless ?? true);

    const screen = await this.resolveScreenMapping(task, params.screenMap, params.screenOverride);
    task.screenName = screen.screenName;

    logInfo(`[${this.name}] Extracted ${task.descriptionText.length} chars of requirement for ${task.taskNo}.`);
    logPass(`[${this.name}] Task ${task.taskNo} resolved to screen "${screen.screenName}" -> ${screen.specFile}`);
    return { task, screen };
  }

  private loadFromRequirementFile(taskNo: string, filePath: string, screenOverride?: string): TaskRequirementContext {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Requirement file not found: ${filePath}`);
    }
    const raw = fs.readFileSync(filePath, 'utf-8').trim();
    logInfo(`[${this.name}] Loaded task ${taskNo} requirement from file: ${filePath}`);
    return {
      taskNo,
      screenName: screenOverride || '',
      title: `Task ${taskNo}`,
      projectName: '',
      taskType: '',
      descriptionText: raw,
      descriptionEntries: [raw],
      source: 'file',
    };
  }

  private async scrapeFromInternalPortal(taskNo: string, headless: boolean): Promise<TaskRequirementContext> {
    logInfo(`[${this.name}] Scraping requirement for [${taskNo}] from internal Task app...`);
    const browser = await chromium.launch({ headless });
    const statePath = `${this.projectRoot}/state.json`;
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ...(fs.existsSync(statePath) ? { storageState: statePath } : {}),
    });

    try {
      const page = await context.newPage();
      const loginPage = new LoginPage(page);
      const taskPage = new TaskPage(page);

      await loginPage.goto();
      await loginPage.login();
      await taskPage.navigateToTaskViaMenu();
      await taskPage.isLoaded();

      const details = await selectTaskAndExtractDescriptionFlow(page, {
        taskNo,
        timeout: 20_000,
      });

      const detailData = await taskPage.detail.getTaskDetails();
      const headingText = detailData.title || details.selectedText || taskNo;
      const projectName = detailData.projectName || '';
      const taskType = detailData.taskType || '';

      return {
        taskNo,
        screenName: '',
        title: headingText || details.selectedText || taskNo,
        projectName,
        taskType,
        descriptionText: details.descriptionText,
        descriptionEntries: details.descriptionEntries,
        source: 'internal-app',
      };
    } finally {
      await context.close();
      await browser.close();
    }
  }

  /**
   * Resolves which `ScreenMapping` in `screenMap` applies to this task,
   * using explicit override, deterministic text matching, Gemini disambiguation, or Greenfield auto-generation.
   */
  private async resolveScreenMapping(
    task: TaskRequirementContext,
    screenMap: Record<string, ScreenMapping>,
    screenOverride?: string
  ): Promise<ScreenMapping> {
    if (screenOverride) {
      const direct = this.findMappingCaseInsensitive(screenMap, screenOverride);
      if (direct) return direct;
      return this.buildGreenfieldMapping(screenOverride);
    }

    const keys = Object.keys(screenMap);
    const haystack = `${task.title}\n${task.projectName}\n${task.descriptionText}`.toLowerCase();

    // 1. Direct substring match against screen-map.json keys
    for (const key of keys) {
      if (haystack.includes(key.toLowerCase())) {
        return { ...screenMap[key], screenName: screenMap[key].screenName || key };
      }
    }

    // 2. Ask Gemini to match task text to an existing screen key or infer a concise screen name
    if (keys.length > 0) {
      const prompt = [
        'Match the ERP task below to ONE screen name from AVAILABLE_SCREENS, or return a short new screen name if none fit.',
        'Return ONLY JSON: {"screenName": "<exact key or short new name>"}',
        `AVAILABLE_SCREENS: ${JSON.stringify(keys)}`,
        `TASK_TITLE: ${task.title}`,
        `PROJECT: ${task.projectName}`,
        `DESCRIPTION:\n${task.descriptionText.slice(0, 2000)}`,
      ].join('\n\n');

      const raw = await this.askModel(
        prompt,
        'You map ERP task requirements to screen names. Reply only with valid JSON.',
        0.1
      );
      try {
        const parsed = GeminiClient.parseJsonResponse<{ screenName: string }>(raw, 'ScreenMapping');
        if (parsed.screenName) {
          const matched = this.findMappingCaseInsensitive(screenMap, parsed.screenName);
          if (matched) return matched;
          return this.buildGreenfieldMapping(parsed.screenName);
        }
      } catch (err) {
        logInfo(`[${this.name}] Screen JSON parse fallback triggered: ${(err as Error).message}`);
      }
    }

    const fallbackName = task.title.replace(/^RNTSK-\d+\s*/i, '').trim() || task.taskNo;
    return this.buildGreenfieldMapping(fallbackName);
  }

  private findMappingCaseInsensitive(
    screenMap: Record<string, ScreenMapping>,
    candidate: string
  ): ScreenMapping | undefined {
    const normalized = candidate.trim().toLowerCase();
    for (const [key, value] of Object.entries(screenMap)) {
      if (key.toLowerCase() === normalized || value.screenName?.toLowerCase() === normalized) {
        return { ...value, screenName: value.screenName || key };
      }
    }
    return undefined;
  }

  private buildGreenfieldMapping(screenName: string): ScreenMapping {
    const slug = screenName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'generated-screen';

    return {
      screenName,
      manualTxt: `manual-tests/${slug}.txt`,
      specFile: `tests/regression/${slug}.spec.ts`,
      planFile: `tests/regression/${slug}.plan.md`,
      erpRoute: `#/${slug}`,
    };
  }
}
