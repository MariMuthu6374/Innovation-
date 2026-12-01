// utils/testLogger.ts

export function logPass(message: string): void {
    console.log(
        `\x1b[32m%s\x1b[0m`,
        `✅ PASS | ${message}`
    );
}

export function logFail(message: string): void {
    console.error(
        `\x1b[31m%s\x1b[0m`,
        `❌ FAIL | ${message}`
    );
}

export function logInfo(message: string): void {
    console.log(
        `\x1b[36m%s\x1b[0m`,
        `ℹ INFO | ${message}`
    );
}

