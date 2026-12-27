import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { TrackerCase } from '../../../packages/parity/src/dashboard/tracker.ts';
import { behaviorProgress } from '../../../packages/parity/src/dashboard/trackerProgress.ts';
import { summarizeTracker, type TrackerSummary } from '../../../packages/parity/src/dashboard/trackerSummary.ts';
import type { TrackerIndex } from './.vitepress/theme/parity.ts';

/**
 * Open gaps each family lists in the page's HTML. The full list arrives with the case chunks; this
 * keeps a snapshot with thousands of failures from rendering every one of them into the page.
 */
export const GAPS_PER_FAMILY = 10;

/** Where `docs:stage` writes the tracker index and its case chunks. */
const trackerDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public', 'parity-tracker');

/** Where `docs:stage` appends one lightweight history entry per tracker build, oldest first. */
const historyDir = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    'docs',
    'research',
    'parity'
);

/** What the parity page renders before, and without, its case list: the summary and the chunks to fetch for the rest. */
export interface ParityPageData {
    summary: TrackerSummary;
    /** The case chunk files under `parity-tracker/`, in family order. */
    caseChunks: readonly string[];
    /** One lightweight totals entry per staged tracker snapshot, oldest first. Empty when none exist. */
    history: readonly ParityHistoryEntry[];
}

/** One lightweight totals snapshot, enough to draw the parity-over-time graph. */
export interface ParityHistoryEntry {
    readonly generatedAt: string;
    readonly sourceCommit: string;
    readonly passed: number;
    readonly failed: number;
    readonly notMeasured: number;
    readonly intentional: number;
    readonly deferred: number;
    readonly defects: number;
    readonly checks: number;
    /** Full tracked total: checks plus deferred work and known defects. */
    readonly tracked: number;
    readonly caseCount: number;
    readonly systems: { readonly passed: number; readonly tracked: number };
    readonly behavior: { readonly passed: number; readonly tracked: number };
}

/** The headline pass rate for one history entry: passing ÷ tracked comparisons. */
export const historyPassRate = (entry: ParityHistoryEntry): number =>
    entry.tracked <= 0 ? 0 : entry.passed / entry.tracked;

/** How many tests were added or removed between two consecutive history entries. */
export const historyTestDelta = (previous: ParityHistoryEntry | null, entry: ParityHistoryEntry): number =>
    previous === null ? 0 : entry.checks - previous.checks;

export function readTrackerIndex(): TrackerIndex | null {
    const indexFile = path.join(trackerDir, 'index.json');
    if (!existsSync(indexFile)) return null;
    // `docs:stage` writes these files from the typed parity tracker generator.
    return JSON.parse(readFileSync(indexFile, 'utf8')) as TrackerIndex;
}

/** Reads every staged parity history entry, oldest first, or an empty list when none exist. */
export function readParityHistory(): readonly ParityHistoryEntry[] {
    if (!existsSync(historyDir)) return [];
    return readdirSync(historyDir)
        .filter((name) => name.endsWith('.json'))
        .sort()
        .map((name) => {
            const entry = JSON.parse(readFileSync(path.join(historyDir, name), 'utf8')) as ParityHistoryEntry;
            // Entries written before the behavior count existed report zero; fill it from the
            // overall counts so the graph never shows a flat zero line for old snapshots.
            if (entry.behavior.tracked <= 0 && entry.checks > 0) {
                return { ...entry, behavior: { passed: entry.passed, tracked: entry.checks } };
            }
            return entry;
        });
}

/** The page's summary of the staged snapshot, with its case chunks and history, or null when none is staged. */
export function readParityPage(): ParityPageData | null {
    const index = readTrackerIndex();
    if (!index) return null;
    const cases = index.caseChunks.flatMap(
        // `docs:stage` writes these files from the typed parity tracker generator.
        (name) => JSON.parse(readFileSync(path.join(trackerDir, name), 'utf8')) as TrackerCase[]
    );
    const summary = summarizeTracker({ ...index, cases }, GAPS_PER_FAMILY);
    return {
        summary,
        caseChunks: index.caseChunks,
        history: readParityHistory()
    };
}

declare const data: ParityPageData | null;
export { data };

export default {
    watch: ['./public/parity-tracker/index.json', '../../../docs/research/parity/*.json'],
    load(): ParityPageData | null {
        const page = readParityPage();
        if (!page) console.warn('No parity tracker snapshot is staged; run `pnpm run docs:stage` to stage one.');
        return page;
    }
};
