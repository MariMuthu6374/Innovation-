/**
 * Role identifiers matching the user's custom Agent architecture:
 * Build -> Testing Agent -> Review Agent -> Human Code Approval
 *                    \-> Bug Fixing Agent <-/
 */
export type AgentRole = 'task-reader' | 'testing' | 'review' | 'bug-fixing';

/**
 * Per-screen configuration loaded from screen-map.json or inferred from screen name.
 */
export interface ScreenMapping {
  /** Human-readable screen name (matches Task Project/Screen or CLI --screen) */
  screenName: string;
  /** Path to developer-written manual test cases (.txt) */
  manualTxt: string;
  /** Path to Playwright spec file (.spec.ts) — auto-created if missing */
  specFile: string;
  /** Path to structured Markdown test plan (.plan.md) */
  planFile?: string;
  /** Target URL or route relative to ERP_APP_URL / BASE_URL */
  erpRoute: string;
  /** Optional button/selector to click before capturing live UI (e.g. "+ New", modal trigger) */
  openFormSelector?: string;
  /** Optional API endpoints related to this screen for API/DB awareness */
  apiEndpoints?: string[];
}

/**
 * Requirement context extracted from the internal Task application (or override file).
 */
export interface TaskRequirementContext {
  taskNo: string;
  screenName: string;
  title: string;
  projectName: string;
  taskType: string;
  descriptionText: string;
  descriptionEntries: string[];
  source: 'internal-app' | 'file' | 'cli';
}

/**
 * Captured state of the live ERP screen used by Testing & Bug Fixing agents.
 */
export interface LiveScreenSnapshot {
  url: string;
  ariaSnapshot: string;
  capturedAt: string;
  formTriggerClicked?: string;
}

/**
 * Structured failure record parsed from Playwright JSON / stderr output.
 */
export interface TestFailureDetail {
  testTitle: string;
  file: string;
  line?: number;
  errorMessage: string;
  stack?: string;
  tracePath?: string;
  screenshotPath?: string;
}

/**
 * Output of the Testing Agent's execution step (including Playwright retries).
 */
export interface TestExecutionResult {
  passed: boolean;
  specFile: string;
  planFile: string;
  totalTests: number;
  passedCount: number;
  failedCount: number;
  flakyPassedOnRetryCount: number;
  retriesConfigured: number;
  durationMs: number;
  failures: TestFailureDetail[];
  rawOutput: string;
}

/**
 * Output of the Review Agent verifying requirement coverage, code safety, and evidence.
 */
export interface ReviewVerdict {
  passed: boolean;
  requirementCoverageScore: number;
  coveredScenarios: string[];
  missingScenarios: string[];
  codeQualityIssues: string[];
  unintendedChanges: string[];
  typeCheckPassed: boolean;
  summary: string;
}

/**
 * Classification returned by Bug Fixing Agent when analyzing failures.
 */
export type BugFixClassification =
  | 'LOCATOR_OR_TIMING_HEALED'
  | 'SPEC_OR_ASSERTION_FIXED'
  | 'REAL_APP_BUG'
  | 'UNRESOLVED';

/**
 * Output of the Bug Fixing Agent after analyzing and attempting to validate a fix.
 */
export interface BugFixResult {
  classification: BugFixClassification;
  rootCause: string;
  summary: string;
  modifiedFiles: string[];
  reVerifiedPassed: boolean;
  recommendedAction: string;
}

/**
 * Telemetry metadata recorded for every LLM call across agents.
 */
export interface LlmCallMetric {
  agentName: string;
  role: AgentRole;
  modelUsed: string;
  durationMs: number;
  promptChars: number;
  responseChars: number;
  timestamp: string;
}

/**
 * Runtime options for the full agent pipeline orchestrator.
 */
export interface AgentPipelineOptions {
  taskNo: string;
  screenOverride?: string;
  requirementFileOverride?: string;
  retries: number;
  maxFixLoops: number;
  maxReviewFixLoops: number;
  skipTaskScrape: boolean;
  skipLiveInspect: boolean;
  dryRun: boolean;
  headless: boolean;
}

/**
 * Final Human Code Approval package generated at the end of a pipeline run.
 */
export interface AgentPipelineReport {
  runId: string;
  task: TaskRequirementContext;
  screen: ScreenMapping;
  status: 'READY_FOR_HUMAN_APPROVAL' | 'FAILED_REAL_APP_BUG' | 'FAILED_REVIEW' | 'FAILED_UNRESOLVED';
  testExecution: TestExecutionResult;
  bugFixAttempts: BugFixResult[];
  reviewVerdict?: ReviewVerdict;
  llmMetrics: LlmCallMetric[];
  artifacts: {
    planFile: string;
    specFile: string;
    reportJsonFile: string;
    approvalSummaryMdFile: string;
  };
  startedAt: string;
  completedAt: string;
}
