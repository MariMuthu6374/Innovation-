import type {
    Reporter,
    FullConfig,
    Suite,
    TestCase,
    TestResult,
    TestStep,
    FullResult,
} from '@playwright/test/reporter';

/**
 * ConsoleProgressReporter
 * Two-line live display with progress bar, step timings, and ETA.
 */

const BAR_LENGTH = 28;
const FILL_CHAR  = '█';
const EMPTY_CHAR = '-';

// ANSI helpers
const UP   = (n: number) => `\x1B[${n}A`;
const CR   = '\r';
const CLR  = '\x1B[0K';

function cols() { return (process.stdout.columns ?? 180) - 1; }

function formatTime(ms: number): string {
    if (!isFinite(ms) || ms <= 0) return '--:--';
    const s = Math.floor(ms / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function buildBar(done: number, total: number): string {
    if (total === 0) return EMPTY_CHAR.repeat(BAR_LENGTH);
    const n = Math.min(BAR_LENGTH, Math.floor(BAR_LENGTH * done / total));
    return FILL_CHAR.repeat(n) + EMPTY_CHAR.repeat(BAR_LENGTH - n);
}

function pad(s: string): string {
    return s.padEnd(cols(), ' ');
}

class ConsoleProgressReporter implements Reporter {
    private totalTests    = 0;
    private completedTests = 0;
    private passed        = 0;
    private failed        = 0;
    private skipped       = 0;
    private testDurations: number[] = [];

    private completedSteps = 0;
    private stepDurations:  number[] = [];
    private stepStart      = 0;

    private startTime = 0;
    private testStart = 0;

    private currentTest = '';
    private currentStep = '';
    private linesDrawn = 0;

    onBegin(_config: FullConfig, suite: Suite) {
        this.totalTests = suite.allTests().length;
        this.startTime  = Date.now();
        process.stdout.write(`\nStarting run: ${this.totalTests} test(s) found\n\n`);
        this.draw();
    }

    onTestBegin(test: TestCase, _result: TestResult) {
        this.testStart      = Date.now();
        const path          = test.titlePath();
        this.currentTest    = path[path.length - 1];
        this.currentStep    = '';
        this.completedSteps = 0;
        this.stepDurations  = [];
        this.draw();
    }

    onStepBegin(_test: TestCase, _result: TestResult, step: TestStep) {
        if (step.category !== 'test.step') return;
        this.currentStep = step.title;
        this.stepStart   = Date.now();
        this.draw();
    }

    onStepEnd(_test: TestCase, _result: TestResult, step: TestStep) {
        if (step.category !== 'test.step') return;
        const dur = Date.now() - this.stepStart;
        this.stepDurations.push(dur);
        this.completedSteps++;
        const icon = step.error ? '  ✘' : '  ↳';
        this.printLine(`${icon} ${step.title}  (${(dur / 1000).toFixed(1)}s)`);
        this.draw();
    }

    onTestEnd(test: TestCase, result: TestResult) {
        const dur = Date.now() - this.testStart;
        this.testDurations.push(dur);
        this.completedTests++;
        if (result.status === 'passed')                                       this.passed++;
        else if (result.status === 'failed' || result.status === 'timedOut') this.failed++;
        else                                                                  this.skipped++;

        const path  = test.titlePath();
        const title = path[path.length - 1];
        const icon  = result.status === 'passed' ? '✅' : result.status === 'skipped' ? '⏭️ ' : '❌';

        this.currentTest = '';
        this.currentStep = '';
        this.printLine(`${icon} ${title}  (${(dur / 1000).toFixed(1)}s)`);
        this.draw();
    }

    onEnd(result: FullResult) {
        this.clearDrawn();
        const totalTime = formatTime(Date.now() - this.startTime);
        process.stdout.write('\n' + '─'.repeat(60) + '\n');
        process.stdout.write(`Run finished: ${result.status.toUpperCase()} | Total time: ${totalTime}\n`);
        process.stdout.write(`Passed: ${this.passed}  Failed: ${this.failed}  Skipped: ${this.skipped}  Total: ${this.totalTests}\n`);
        process.stdout.write('─'.repeat(60) + '\n\n');
    }

    private printLine(text: string) {
        this.clearDrawn();
        process.stdout.write(text + '\n');
        this.linesDrawn = 0;
    }

    private clearDrawn() {
        if (this.linesDrawn === 0) return;
        if (this.linesDrawn > 1) process.stdout.write(UP(this.linesDrawn - 1));
        for (let i = 0; i < this.linesDrawn; i++) {
            process.stdout.write(CR + CLR);
            if (i < this.linesDrawn - 1) process.stdout.write('\n');
        }
        process.stdout.write(CR);
        this.linesDrawn = 0;
    }

    private draw() {
        const elapsedMs  = Date.now() - this.startTime;

        let etaMs = 0;
        if (this.testDurations.length > 0) {
            const avg = this.testDurations.reduce((a, b) => a + b, 0) / this.testDurations.length;
            etaMs = avg * (this.totalTests - this.completedTests);
        } else if (this.stepDurations.length > 0) {
            const stepAvg  = this.stepDurations.reduce((a, b) => a + b, 0) / this.stepDurations.length;
            const testElapsed = Date.now() - this.testStart;
            etaMs = stepAvg * 3 + (this.totalTests - this.completedTests - 1) * testElapsed;
        }

        const pct    = this.totalTests === 0
            ? ' 0.0' : (100 * this.completedTests / this.totalTests).toFixed(1).padStart(5);
        const bar    = buildBar(this.completedTests, this.totalTests);
        const stepPt = this.completedSteps > 0 ? `Steps: ${this.completedSteps} done | ` : '';
        const barLine = `Progress: |${bar}|${pct}% | Tests: ${this.completedTests}/${this.totalTests} | ${stepPt}✅ ${this.passed}  ❌ ${this.failed} | Elapsed: ${formatTime(elapsedMs)} | ETA: ${formatTime(etaMs)}`;

        const infoLine = this.currentTest
            ? `→ Running: ${this.currentTest}${this.currentStep ? `  |  Step: ${this.currentStep}` : ''}`
            : '';

        this.clearDrawn();

        if (infoLine) {
            process.stdout.write(pad(barLine) + '\n' + pad(infoLine));
            this.linesDrawn = 2;
        } else {
            process.stdout.write(pad(barLine));
            this.linesDrawn = 1;
        }
    }
}

export default ConsoleProgressReporter;

