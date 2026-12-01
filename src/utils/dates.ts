// src/utils/dates.ts

/**
 * Formats a Date object into a string using standard tokens (YYYY, MM, DD).
 */
export function formatDate(date: Date, format = 'YYYY-MM-DD'): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return format.replace('YYYY', String(y)).replace('MM', m).replace('DD', d);
}

/**
 * Normalizes input (Date, ISO string, 'YYYY-MM-DD') into a valid Date object.
 */
export function parseDateObj(input?: Date | string): Date {
    if (!input) return new Date();
    if (input instanceof Date) return new Date(input.getTime());
    const str = String(input).trim();
    const parts = str.split('T')[0].split('-');
    if (parts.length === 3) {
        return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
    return new Date(str);
}

/**
 * Returns today's date formatted (default: 'YYYY-MM-DD').
 */
export function today(format = 'YYYY-MM-DD'): string {
    return formatDate(new Date(), format);
}

/**
 * Returns a date offset by a given number of days from baseDate.
 */
export function getFormattedDate(
    days = 0,
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    const d = parseDateObj(baseDate);
    if (days !== 0) {
        d.setDate(d.getDate() + days);
    }
    return formatDate(d, format);
}

/**
 * Returns a past date string (e.g. pastDate(3) -> 3 days ago).
 */
export function pastDate(
    daysAgo = 1,
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    return getFormattedDate(-Math.abs(daysAgo), baseDate, format);
}

/**
 * Returns a future date string (e.g. futureDate(5) -> 5 days from now).
 */
export function futureDate(
    daysAhead = 1,
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    return getFormattedDate(Math.abs(daysAhead), baseDate, format);
}

/**
 * Alias for getFormattedDate(days, baseDate, format).
 */
export function addDays(
    days: number,
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    return getFormattedDate(days, baseDate, format);
}

/**
 * Shifts date by a number of months.
 */
export function addMonths(
    months: number,
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    const d = parseDateObj(baseDate);
    d.setMonth(d.getMonth() + months);
    return formatDate(d, format);
}

/**
 * Returns first day of the month for baseDate (e.g., 'YYYY-MM-01').
 */
export function startOfMonth(
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    const d = parseDateObj(baseDate);
    d.setDate(1);
    return formatDate(d, format);
}

/**
 * Returns last day of the month for baseDate.
 */
export function endOfMonth(
    baseDate?: Date | string,
    format = 'YYYY-MM-DD',
): string {
    const d = parseDateObj(baseDate);
    d.setMonth(d.getMonth() + 1);
    d.setDate(0);
    return formatDate(d, format);
}

