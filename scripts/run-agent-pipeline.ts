import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import {
  GeminiClient,
  PlaywrightRunnerHelper,
  TaskRequirementAgent,
  TestingAgent,
  ReviewAgent,
  BugFixingAgent,
} from '../src/agents';
import {
  AgentPipelineOptions,
  AgentPipelineReport,
  BugFixResult,
  LiveScreenSnapshot,
  ReviewVerdict,
  ScreenMapping,
  TestExecutionResult,
} from '../src/types/agent.types';
import { logFail, logInfo, logPass } from '../src/utils/testLogger';

function parseCliArgs(argv: string[]): AgentPipelineOptions {
  const getArgValue = (prefix: string): string | undefined => {
    const eqMatch = argv.find(a => a.startsWith(prefix));
    if (eqMatch) return eqMatch.slice(prefix.length);
    const flagName = prefix.replace(/=$/, '');
    const idx = argv.indexOf(flagName);
    if (idx !== -1 && argv[idx + 1] && !argv[idx + 1].startsWith('--')) {
      return argv[idx + 1];
    }
    return undefined;
  };

  // Support --task=X, PowerShell npm fallback (npm_config_task), positional arg, or TASK_NO env var
  const positionalTask = argv.find(a => /^[A-Z]{2,}-\d+$/i.test(a));
  const taskNo =
    getArgValue('--task=') ||
    process.env.npm_config_task ||
    positionalTask ||
    process.env.TASK_NO ||
    '';

  if (!taskNo) {
    throw new Error(
      'Missing --task argument. Example: npx tsx scripts/run-agent-pipeline.ts --task=RNTSK-172 (or in PowerShell: npm run ai-test --% --task=RNTSK-172)'
    );
  }

  return {
    taskNo: taskNo.trim(),
    screenOverride: getArgValue('--screen=') || process.env.npm_config_screen,
    requirementFileOverride: getArgValue('--req-file=') || process.env.npm_config_req_file,
    retries: Number(getArgValue('--retries=') ?? process.env.npm_config_retries ?? process.env.AGENT_TEST_RETRIES ?? '2'),
    maxFixLoops: Number(getArgValue('--max-fix=') ?? process.env.npm_config_max_fix ?? '2'),
    maxReviewFixLoops: Number(getArgValue('--max-review-fix=') ?? process.env.npm_config_max_review_fix ?? '1'),
    skipTaskScrape: argv.includes('--skip-scrape'),
    skipLiveInspect: argv.includes('--skip-inspect'),
    dryRun: argv.includes('--dry-run') || process.env.npm_config_dry_run === 'true',
    headless: !(argv.includes('--headed') || process.env.npm_config_headed === 'true'),
  };
}

function loadScreenMap(projectRoot: string): Record<string, ScreenMapping> {
  const mapPath = path.join(projectRoot, 'screen-map.json');
  if (!fs.existsSync(mapPath)) {
    return {};
  }
  return JSON.parse(fs.readFileSync(mapPath, 'utf-8')) as Record<string, ScreenMapping>;
}

function writeApprovalSummaryMarkdown(report: AgentPipelineReport, filePath: string): void {
  const verdictBadge =
    report.status === 'READY_FOR_HUMAN_APPROVAL' ? 'APPROVED BY REVIEW AGENT' : report.status;

  const lines: string[] = [
    `# Agent Pipeline Summary — ${report.task.taskNo} (${report.screen.screenName})`,
    '',
    `- **Run ID:** \`${report.runId}\``,
    `- **Pipeline Status:** **${verdictBadge}**`,
    `- **Task:** ${report.task.taskNo} — ${report.task.title}`,
    `- **Screen:** ${report.screen.screenName} (\`${report.screen.erpRoute}\`)`,
    `- **Generated Plan:** \`${report.artifacts.planFile}\``,
    `- **Generated/Updated Spec:** \`${report.artifacts.specFile}\``,
    '',
    '## 1. Testing Agent Result',
    `- **Passed:** ${report.testExecution.passed}`,
    `- **Counts:** ${report.testExecution.passedCount}/${report.testExecution.totalTests} passed (${report.testExecution.failedCount} failed, flaky passed on retry: ${report.testExecution.flakyPassedOnRetryCount}, retries configured: ${report.testExecution.retriesConfigured})`,
    `- **Duration:** ${(report.testExecution.durationMs / 1000).toFixed(1)}s`,
    '',
    '## 2. Bug Fixing Agent Attempts',
    report.bugFixAttempts.length === 0
      ? '- None required (passed cleanly).'
      : report.bugFixAttempts
          .map(
            (b, i) =>
              `- **Attempt ${i + 1} [${b.classification}]**: ${b.summary} | Root cause: ${b.rootCause} | Re-verified passed: ${b.reVerifiedPassed}`
          )
          .join('\n'),
    '',
    '## 3. Review Agent Verdict',
    report.reviewVerdict
      ? [
          `- **Passed:** ${report.reviewVerdict.passed}`,
          `- **Requirement Coverage Score:** ${report.reviewVerdict.requirementCoverageScore}%`,
          `- **TypeScript Build (\`tsc --noEmit\`):** ${report.reviewVerdict.typeCheckPassed ? 'PASS' : 'FAIL'}`,
          `- **Summary:** ${report.reviewVerdict.summary}`,
          report.reviewVerdict.missingScenarios.length
            ? `- **Missing Scenarios:** ${report.reviewVerdict.missingScenarios.join('; ')}`
            : '- **Missing Scenarios:** None',
          report.reviewVerdict.codeQualityIssues.length
            ? `- **Code Quality Issues:** ${report.reviewVerdict.codeQualityIssues.join('; ')}`
            : '- **Code Quality Issues:** None',
        ].join('\n')
      : '- Review skipped because test suite failed.',
    '',
    '## 4. Human Code Approval Checklist',
    '- [ ] Review generated diff in `' + report.artifacts.specFile + '`',
    '- [ ] Confirm `' + report.artifacts.planFile + '` covers all regression + delta cases',
    '- [ ] Approve & merge or request changes',
    '',
  ];

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
}

async function runPipeline(): Promise<void> {
  const projectRoot = path.resolve(__dirname, '..');
  const options = parseCliArgs(process.argv.slice(2));
  const startedAt = new Date().toISOString();
  const safeTask = options.taskNo.replace(/[^a-zA-Z0-9_-]/g, '_');
  const runId = `${safeTask}-${Date.now()}`;

  logInfo('============================================================');
  logInfo(`Starting Custom Agent Pipeline | Task=${options.taskNo} | RunId=${runId}`);
  logInfo('============================================================');

  const gemini = new GeminiClient();
  const runner = new PlaywrightRunnerHelper(projectRoot);
  const taskAgent = new TaskRequirementAgent(gemini, projectRoot);
  const testingAgent = new TestingAgent(gemini, runner, projectRoot);
  const bugFixingAgent = new BugFixingAgent(gemini, runner, projectRoot);
  const reviewAgent = new ReviewAgent(gemini, runner, projectRoot);

  const screenMap = loadScreenMap(projectRoot);

  // ── 1. Read Task Requirement & Resolve Screen ────────────────────────────
  const { task, screen } = await taskAgent.readTaskAndResolveScreen({
    taskNo: options.taskNo,
    screenMap,
    screenOverride: options.screenOverride,
    requirementFileOverride: options.requirementFileOverride,
    headless: options.headless,
  });

  // ── 2. Capture Live ERP Screen Snapshot ──────────────────────────────────
  let liveSnapshot: LiveScreenSnapshot | undefined;
  if (!options.skipLiveInspect && !options.dryRun) {
    try {
      liveSnapshot = await runner.captureLiveScreenSnapshot(screen, { headless: options.headless });
    } catch (err) {
      logFail(`[Pipeline] Live UI capture failed (continuing with manual/POM context): ${(err as Error).message}`);
    }
  }

  // ── 3. Testing Agent: Plan -> Generate -> Execute (with retries) ─────────
  const generated = await testingAgent.planAndGenerateTests({
    task,
    screen,
    liveSnapshot,
    dryRun: options.dryRun,
  });

  if (options.dryRun) {
    const previewPlanFile = `agent-runs/${runId}-preview.plan.md`;
    const previewSpecFile = `agent-runs/${runId}-preview.spec.ts`;
    fs.mkdirSync(path.join(projectRoot, 'agent-runs'), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, previewPlanFile), generated.planMarkdown, 'utf-8');
    fs.writeFileSync(path.join(projectRoot, previewSpecFile), generated.specCode, 'utf-8');

    console.log('\n--- Generated Test Plan Preview ---');
    console.log(generated.planMarkdown);
    console.log('-----------------------------------\n');

    logPass(`[Pipeline] Dry-run completed for ${task.taskNo}.`);
    logInfo(`[Pipeline] Preview Plan written to: ${previewPlanFile}`);
    logInfo(`[Pipeline] Preview Spec written to: ${previewSpecFile}`);
    logInfo(`[Pipeline] To write real files (${generated.specFile}) and run Playwright + ReviewAgent + BugFixingAgent, run WITHOUT --dry-run.`);
    return;
  }

  let testResult: TestExecutionResult = testingAgent.executeTests(
    generated.specFile,
    generated.planFile,
    options.retries
  );

  // ── 4. Bug Fixing Agent Loop (if Tests Failed after Retries) ─────────────
  const bugFixAttempts: BugFixResult[] = [];
  for (let attempt = 1; !testResult.passed && attempt <= options.maxFixLoops; attempt++) {
    logInfo(`[Pipeline] Tests failed -> invoking BugFixingAgent (attempt ${attempt}/${options.maxFixLoops})...`);
    const { fixResult, updatedTestResult } = await bugFixingAgent.analyzeAndFix({
      task,
      screen,
      testResult,
      liveSnapshot,
      retries: options.retries,
    });
    bugFixAttempts.push(fixResult);

    if (fixResult.classification === 'REAL_APP_BUG') {
      break;
    }
    if (updatedTestResult) {
      testResult = updatedTestResult;
    }
  }

  // ── 5. Review Agent Gate + Review-Fix Loop ───────────────────────────────
  let reviewVerdict: ReviewVerdict | undefined;
  if (testResult.passed) {
    reviewVerdict = await reviewAgent.reviewChanges({ task, screen, testResult });

    for (let rLoop = 1; !reviewVerdict.passed && rLoop <= options.maxReviewFixLoops; rLoop++) {
      logInfo(`[Pipeline] Review rejected -> invoking BugFixingAgent for review issues (${rLoop}/${options.maxReviewFixLoops})...`);
      const { fixResult, updatedTestResult } = await bugFixingAgent.analyzeAndFix({
        task,
        screen,
        testResult,
        liveSnapshot,
        reviewVerdict,
        retries: options.retries,
      });
      bugFixAttempts.push(fixResult);
      if (updatedTestResult) {
        testResult = updatedTestResult;
      }
      if (testResult.passed) {
        reviewVerdict = await reviewAgent.reviewChanges({ task, screen, testResult });
      } else {
        break;
      }
    }
  }

  // ── 6. Determine Final Status & Save Human Code Approval Artifacts ───────
  let status: AgentPipelineReport['status'];
  if (!testResult.passed) {
    const sawRealBug = bugFixAttempts.some(b => b.classification === 'REAL_APP_BUG');
    status = sawRealBug ? 'FAILED_REAL_APP_BUG' : 'FAILED_UNRESOLVED';
  } else if (reviewVerdict?.passed) {
    status = 'READY_FOR_HUMAN_APPROVAL';
  } else {
    status = 'FAILED_REVIEW';
  }

  const reportJsonFile = `agent-runs/${runId}-report.json`;
  const approvalSummaryMdFile = `agent-runs/${runId}-approval.md`;

  const report: AgentPipelineReport = {
    runId,
    task,
    screen,
    status,
    testExecution: testResult,
    bugFixAttempts,
    reviewVerdict,
    llmMetrics: gemini.getMetrics(),
    artifacts: {
      planFile: generated.planFile,
      specFile: generated.specFile,
      reportJsonFile,
      approvalSummaryMdFile,
    },
    startedAt,
    completedAt: new Date().toISOString(),
  };

  fs.mkdirSync(path.join(projectRoot, 'agent-runs'), { recursive: true });
  fs.writeFileSync(path.join(projectRoot, reportJsonFile), JSON.stringify(report, null, 2), 'utf-8');
  writeApprovalSummaryMarkdown(report, path.join(projectRoot, approvalSummaryMdFile));

  logInfo('============================================================');
  if (status === 'READY_FOR_HUMAN_APPROVAL') {
    logPass(`PIPELINE COMPLETE: ${status}`);
    logPass(`Human Approval Summary: ${approvalSummaryMdFile}`);
  } else {
    logFail(`PIPELINE FINISHED WITH STATUS: ${status}`);
    logFail(`See report: ${approvalSummaryMdFile}`);
    process.exitCode = 1;
  }
}

runPipeline().catch(err => {
  logFail(`Pipeline fatal error: ${(err as Error).stack || (err as Error).message}`);
  process.exit(1);
});
