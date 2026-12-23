const FORMAT = new Intl.RelativeTimeFormat('en', { numeric: 'always', style: 'long' });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/**
 * A timestamp as words for how long ago it was, such as `2 hours ago`.
 *
 * A run that started less than a minute ago, or whose timestamp sits in the future through clock
 * skew, reads as `just now`. An unparseable timestamp has no age and returns null, so the caller
 * can leave the words out.
 *
 * @param startedAt - The timestamp to age, in any form `Date.parse` reads.
 * @param now - The reading time, in milliseconds since the epoch.
 */
export function timeAgo(startedAt: string, now: number): string | null {
    const start = Date.parse(startedAt);
    if (Number.isNaN(start)) return null;
    const elapsed = now - start;
    if (elapsed < MINUTE) return 'just now';
    if (elapsed < HOUR) return FORMAT.format(-Math.floor(elapsed / MINUTE), 'minute');
    if (elapsed < DAY) return FORMAT.format(-Math.floor(elapsed / HOUR), 'hour');
    if (elapsed < WEEK) return FORMAT.format(-Math.floor(elapsed / DAY), 'day');
    if (elapsed < MONTH) return FORMAT.format(-Math.floor(elapsed / WEEK), 'week');
    if (elapsed < YEAR) return FORMAT.format(-Math.floor(elapsed / MONTH), 'month');
    return FORMAT.format(-Math.floor(elapsed / YEAR), 'year');
}
