import { describe, expect, it } from 'vitest';

import { timeAgo } from './relativeTime.ts';

const START = '2026-12-23T01:04:00.000Z';
const AT = Date.parse(START);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe('timeAgo', () => {
    it('calls a run from the last minute just now, future timestamps included', () => {
        expect(timeAgo(START, AT)).toBe('just now');
        expect(timeAgo(START, AT + 59_000)).toBe('just now');
        expect(timeAgo(START, AT - HOUR)).toBe('just now');
    });

    it('counts up in minutes, hours and days, then weeks, months and years', () => {
        expect(timeAgo(START, AT + MINUTE)).toBe('1 minute ago');
        expect(timeAgo(START, AT + 2 * MINUTE)).toBe('2 minutes ago');
        expect(timeAgo(START, AT + 59 * MINUTE)).toBe('59 minutes ago');
        expect(timeAgo(START, AT + HOUR)).toBe('1 hour ago');
        expect(timeAgo(START, AT + 2 * HOUR)).toBe('2 hours ago');
        expect(timeAgo(START, AT + 23 * HOUR)).toBe('23 hours ago');
        expect(timeAgo(START, AT + DAY)).toBe('1 day ago');
        expect(timeAgo(START, AT + 6 * DAY)).toBe('6 days ago');
        expect(timeAgo(START, AT + 7 * DAY)).toBe('1 week ago');
        expect(timeAgo(START, AT + 29 * DAY)).toBe('4 weeks ago');
        expect(timeAgo(START, AT + 30 * DAY)).toBe('1 month ago');
        expect(timeAgo(START, AT + 364 * DAY)).toBe('12 months ago');
        expect(timeAgo(START, AT + 365 * DAY)).toBe('1 year ago');
        expect(timeAgo(START, AT + 2 * 365 * DAY)).toBe('2 years ago');
    });

    it('has no age for a timestamp that does not parse', () => {
        expect(timeAgo('not a date', AT)).toBeNull();
        expect(timeAgo('', AT)).toBeNull();
    });
});
