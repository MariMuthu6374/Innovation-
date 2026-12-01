// src/utils/report/consoleHelper.ts

const supportsColor =
    process.env.FORCE_COLOR === '1' ||
    process.env.FORCE_COLOR === 'true' ||
    (process.stdout.isTTY && process.env.NO_COLOR === undefined);

function c(code: string, text: string): string {
    if (!supportsColor) return text;
    return `\x1b[${code}m${text}\x1b[0m`;
}

export const COLORS = {
    cyan: '38;5;51',
    white: '1;38;5;231',
    grey: '38;5;250',
    green: '38;5;42',
    yellow: '38;5;220',
    red: '38;5;196',
    blue: '38;5;45',
    magenta: '38;5;213',
    orange: '38;5;208',
    purple: '38;5;141',
    lime: '38;5;118',
    pink: '38;5;211',
    darkGrey: '38;5;240',
    gold: '38;5;220',
} as const;

const MAX_BOX_WIDTH = Math.min(process.stdout.columns || 100, 100);

function stripAnsi(str: string): string {
    return str.replace(/\x1b\[[0-9;]*m/g, '');
}

function visibleWidth(str: string): number {
    const clean = stripAnsi(str);
    let width = 0;
    for (const ch of clean) {
        const code = ch.codePointAt(0) ?? 0;
        const isWide = code >= 0x1f300 || (code >= 0x2600 && code <= 0x27bf);
        width += isWide ? 2 : 1;
    }
    return width;
}

function wrapLine(text: string, maxWidth: number): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (visibleWidth(test) > maxWidth && current) {
            lines.push(current);
            current = word;
        } else {
            current = test;
        }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
}

function buildBorder(width: number, colorCode: string): string {
    return c(colorCode, ` ${'═'.repeat(width)}`);
}

function printBox(rawLines: string[], colorCode: string) {
    const maxContentWidth = MAX_BOX_WIDTH - 4;
    const contentWidths = rawLines.map((line) => visibleWidth(stripAnsi(line)));
    const innerWidth = Math.min(
        Math.max(...contentWidths, 60) + 4,
        MAX_BOX_WIDTH
    );

    console.log('');
    console.log(buildBorder(innerWidth, colorCode));

    for (const line of rawLines) {
        const plain = stripAnsi(line);

        if (visibleWidth(plain) <= maxContentWidth) {
            console.log(`  ${line}`);
            continue;
        }

        const colorMatch = line.match(/^\x1b\[([0-9;]*)m/);
        const colorCodeUsed = colorMatch ? colorMatch[1] : null;
        const wrapped = wrapLine(plain, maxContentWidth);

        for (const chunk of wrapped) {
            console.log(`  ${colorCodeUsed ? c(colorCodeUsed, chunk) : chunk}`);
        }
    }

    console.log(buildBorder(innerWidth, colorCode));
    console.log('');
}

export function printTestBanner(flowTitle: string, companyName: string) {
    const titleText = c(COLORS.white, `🚀 TEST STARTED: [${flowTitle} — ${companyName}]`);
    const timeText = c(
        COLORS.grey,
        `⏱️  Start Time: ${new Date().toLocaleTimeString()}  │  Platform: Web Automation`
    );
    printBox([titleText, timeText], COLORS.cyan);
}

export function printStepBanner(titleText: string, colorCode: string = COLORS.cyan, timeNeeded: boolean = true, titleColor: string = COLORS.magenta) {
    const title = c(titleColor, `🚀 ${titleText}`);
    let time = '';
    if (timeNeeded) {
        time = c(COLORS.grey, `⏱️  Step Start Time: ${new Date().toLocaleTimeString()}`);
    }
    printBox([title, time], colorCode);
}

export function printSuccessBanner(titleText: string, titleColor: string = COLORS.green) {
    printStepBanner(`✅ ${titleText}`, COLORS.green, false, titleColor);
}

export function printFailureBanner(titleText: string, titleColor: string = COLORS.red) {
    printStepBanner(`❌ ${titleText}`, COLORS.red, false, titleColor);
}

export function printWarningBanner(titleText: string, titleColor: string = COLORS.yellow) {
    printStepBanner(`⚠️  ${titleText}`, COLORS.yellow, false, titleColor);
}

