<script setup lang="ts">
import { computed, ref } from 'vue';

import { historyPassRate, historyTestDelta } from '../parity.data.mts';
import type { ParityHistoryEntry } from '../parity.data.mts';

/**
 * One panel of the parity-over-time graph: a single line for the overall pass rate across staged
 * tracker snapshots, with vertical signal rules marking where tests were added or removed.
 *
 * The line is the overall pass rate (passing ÷ tracked comparisons). Because it is a ratio, adding
 * or removing tests moves the denominator, so a sudden dip reads honestly once the tooltip lists
 * the passed/tracked counts and the test-count delta. Each point is one staged snapshot, named by
 * its build date and commit.
 */

const props = defineProps<{
    /** One lightweight totals entry per staged tracker snapshot, oldest first. */
    readonly entries: readonly ParityHistoryEntry[];
}>();

const DAY_MS = 86_400_000;

/** Snapshots sorted by build date, oldest first. */
const sorted = computed(() =>
    [...props.entries].sort(
        (left, right) =>
            Date.parse(left.generatedAt) - Date.parse(right.generatedAt) ||
            left.sourceCommit.localeCompare(right.sourceCommit)
    )
);

/** The pass rate for each snapshot, in the same order. */
const rates = computed(() => sorted.value.map((entry) => historyPassRate(entry)));

/** The time domain the line draws, from the first snapshot to the last. */
const domain = computed((): [number, number] => {
    const first = Date.parse(sorted.value[0]?.generatedAt ?? '');
    const last = Date.parse(sorted.value.at(-1)?.generatedAt ?? '');
    return [first, last];
});

/** Percent from the left of the plot; a single snapshot sits in the middle. */
const x = (time: number) => {
    const [start, end] = domain.value;
    return end === start ? 50 : (100 * (time - start)) / (end - start);
};

/** Percent from the bottom of the plot; 0% rate at the bottom, 100% at the top. */
const y = (rate: number) => rate * 100;

/** A snapshot's overall pass rate as a percentage string. */
const rateLabel = (rate: number) => `${(rate * 100).toFixed(1)}%`;

/** A snapshot's build date, to the minute, as shown under the plot. */
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 16).replace('T', ' ');

/** Date labels under the plot, about one a week and at most seven, oldest first. */
const dateTicks = computed(() => {
    const [start, end] = domain.value;
    if (end <= start) return [{ at: 50, label: isoDay(start) }];
    const intervals = Math.min(6, Math.max(1, Math.round((end - start) / (7 * DAY_MS))));
    const ticks = Array.from({ length: intervals + 1 }, (_, index) => {
        const time = start + ((end - start) * index) / intervals;
        return { at: x(time), label: isoDay(time) };
    });
    if (ticks.every((tick) => tick.label === ticks[0]!.label)) return [{ at: 50, label: ticks[0]!.label }];
    return ticks.filter(
        (tick, index) =>
            index === 0 ||
            index === ticks.length - 1 ||
            (tick.label !== ticks[index - 1]!.label && tick.label !== ticks[index + 1]!.label)
    );
});

const polyline = (points: readonly { x: number; y: number }[]) =>
    points.map((point) => `${point.x},${100 - point.y}`).join(' ');

/** The latest snapshot's pass rate. */
const latestRate = computed(() => rates.value.at(-1) ?? 0);

/** The latest snapshot's passed/tracked counts. */
const latestCounts = computed(() => {
    const entry = sorted.value.at(-1);
    return entry === null ? { passed: 0, tracked: 0 } : { passed: entry.passed, tracked: entry.tracked };
});

/** How the tracked test count changed from the first snapshot to the latest. */
const deltaSinceFirst = computed(() => {
    if (sorted.value.length < 2) return '';
    const first = sorted.value[0]!.tracked;
    const last = sorted.value.at(-1)!.tracked;
    const delta = last - first;
    return delta === 0 ? 'unchanged test count' : `${delta > 0 ? '+' : ''}${delta.toLocaleString()} tests`;
});

/** Tooltip text for one snapshot point. */
const pointTip = (index: number): string => {
    const entry = sorted.value[index]!;
    const rate = rates.value[index]!;
    const previous = sorted.value[index - 1];
    const delta = historyTestDelta(previous ?? null, entry);
    const deltaText =
        delta === 0 ? 'no test-count change' : delta > 0 ? `${delta} tests added` : `${-delta} tests removed`;
    const committed = entry.sourceCommit.length === 40 ? `commit ${entry.sourceCommit.slice(0, 7)}` : 'working tree';
    return [
        isoDay(Date.parse(entry.generatedAt)),
        `${rateLabel(rate)} pass rate · ${entry.passed.toLocaleString()} of ${entry.tracked.toLocaleString()} tracked`,
        deltaText,
        committed
    ].join('\n');
};

const hovered = ref<{ left: number; bottom: number; tip: string } | null>(null);
</script>

<template>
    <figure
        v-if="sorted.length > 0"
        class="parity-graph"
        role="img"
        :aria-label="`Overall pass rate across ${sorted.length} staged parity snapshots`"
    >
        <ul class="parity-graph-key">
            <li>
                <i aria-hidden="true"></i> Overall pass rate
                <span class="parity-graph-latest">{{ (latestRate * 100).toFixed(1) }}%</span>
            </li>
        </ul>
        <div class="parity-graph-plot">
            <div class="parity-graph-grid" aria-hidden="true">
                <span class="parity-graph-grid-line" style="bottom: 0%"></span>
                <span class="parity-graph-grid-line" style="bottom: 25%"></span>
                <span class="parity-graph-grid-line" style="bottom: 50%"></span>
                <span class="parity-graph-grid-line" style="bottom: 75%"></span>
                <span class="parity-graph-grid-line" style="bottom: 100%"></span>
            </div>
            <div class="parity-graph-y-labels" aria-hidden="true">
                <span class="parity-graph-y-label" style="bottom: 0%">0%</span>
                <span class="parity-graph-y-label" style="bottom: 25%">25%</span>
                <span class="parity-graph-y-label" style="bottom: 50%">50%</span>
                <span class="parity-graph-y-label" style="bottom: 75%">75%</span>
                <span class="parity-graph-y-label" style="bottom: 100%">100%</span>
            </div>
            <div class="parity-graph-line">
                <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    style="width: 100%; height: 100%"
                    aria-hidden="true"
                >
                    <polyline
                        class="parity-graph-polyline"
                        :points="
                            polyline(
                                sorted.map((_entry, index) => ({
                                    x: x(Date.parse(sorted[index]!.generatedAt)),
                                    y: y(rates[index]!)
                                }))
                            )
                        "
                    />
                </svg>
                <template v-for="(entry, index) in sorted" :key="`${entry.generatedAt}-${index}`">
                    <span
                        class="parity-graph-point"
                        tabindex="0"
                        :style="{ left: `${x(Date.parse(entry.generatedAt))}%`, bottom: `${y(rates[index]!)}%` }"
                        :data-tip="pointTip(index)"
                        @mouseenter="
                            hovered = {
                                left: x(Date.parse(entry.generatedAt)),
                                bottom: y(rates[index]!),
                                tip: pointTip(index)
                            }
                        "
                        @mouseleave="hovered = null"
                        @focus="
                            hovered = {
                                left: x(Date.parse(entry.generatedAt)),
                                bottom: y(rates[index]!),
                                tip: pointTip(index)
                            }
                        "
                        @blur="hovered = null"
                    ></span>
                    <span
                        v-if="historyTestDelta(sorted[index - 1] ?? null, entry) !== 0"
                        class="parity-graph-rule"
                        :style="{ left: `${x(Date.parse(entry.generatedAt))}%` }"
                        :data-tip="`Tests changed at ${isoDay(Date.parse(entry.generatedAt))}: ${pointTip(index).split('\n')[2]}`"
                    ></span>
                </template>
            </div>
            <span
                v-if="hovered"
                class="parity-graph-tooltip"
                :style="{ left: `${hovered.left}%`, bottom: `${Math.min(hovered.bottom + 14, 96)}%` }"
                >{{ hovered.tip }}</span
            >
        </div>
        <div class="parity-graph-dates" aria-hidden="true">
            <span
                v-for="(tick, index) in dateTicks"
                :key="`${tick.label}-${index}`"
                :style="{ left: `${tick.at}%` }"
                :class="{
                    'is-first': index === 0 && dateTicks.length > 1,
                    'is-last': index === dateTicks.length - 1 && index > 0,
                    'is-mid': index > 0 && index < dateTicks.length - 1
                }"
                ><time :datetime="tick.label">{{ tick.label }}</time></span
            >
        </div>
        <p class="parity-graph-counts">
            <span
                ><b>{{ latestCounts.passed.toLocaleString() }}</b> passing</span
            >
            <span
                ><b>{{ latestCounts.tracked.toLocaleString() }}</b> tracked</span
            >
            <span v-if="sorted.length > 1">{{ deltaSinceFirst }} since first snapshot</span>
        </p>
    </figure>
    <p v-else class="parity-graph-empty">
        No parity history yet. Each staged tracker snapshot adds a point to this graph.
    </p>
</template>

<style scoped>
.parity-graph {
    display: grid;
    gap: 10px;
    min-width: 0;
    margin: 0;
    background: var(--tracker-surface);
    border: 1px solid var(--tracker-border);
    border-radius: var(--jsp-radius-control);
    padding: 16px;
    color: var(--vp-c-text-1);
}

.dark .parity-graph {
    background: var(--jsp-deep);
    border-color: var(--jsp-dark-edge);
}

.parity-graph-key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    padding: 0;
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    list-style: none;
}

.parity-graph-key li {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 0;
}

.parity-graph-key i {
    width: 18px;
    height: 0;
    border-top: 2.5px solid var(--jsp-accent);
}

.parity-graph-latest {
    font: 400 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    font-variant-numeric: tabular-nums;
}

.parity-graph-plot {
    position: relative;
    height: 220px;
    margin-left: 44px;
    background: var(--vp-c-bg);
    border-radius: var(--jsp-radius-control);
    overflow: hidden;
}

.parity-graph-grid {
    position: absolute;
    inset: 10px 0;
}

.parity-graph-grid-line {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px solid color-mix(in srgb, var(--jsp-ink) 12%, transparent);
}

.dark .parity-graph-grid-line {
    border-top-color: color-mix(in srgb, var(--jsp-cream) 12%, transparent);
}

.parity-graph-y-labels {
    position: absolute;
    left: 0;
    top: 10px;
    bottom: 10px;
    width: 44px;
    pointer-events: none;
}

.parity-graph-y-label {
    position: absolute;
    left: 4px;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-3);
    transform: translateY(-50%);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}

.parity-graph-line {
    position: absolute;
    inset: 10px 0;
}

polyline.parity-graph-polyline {
    fill: none;
    stroke: var(--jsp-accent);
    stroke-width: 2.5px;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
}

.parity-graph-point {
    position: absolute;
    width: 10px;
    height: 10px;
    background: var(--jsp-accent);
    border: 2px solid var(--vp-c-bg);
    border-radius: 50%;
    transform: translate(-50%, -50%);
    cursor: pointer;
    z-index: 3;
}

.dark .parity-graph-point {
    border-color: var(--jsp-deep);
}

.parity-graph-point:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--jsp-accent) 45%, transparent);
}

.parity-graph-rule {
    position: absolute;
    top: 10px;
    bottom: 10px;
    width: 2px;
    background: var(--jsp-signal);
    transform: translateX(-50%);
    pointer-events: none;
    z-index: 2;
}

.parity-graph-rule::before {
    position: absolute;
    top: -6px;
    left: 50%;
    transform: translateX(-50%);
    width: 0;
    height: 0;
    border-left: 4px solid transparent;
    border-right: 4px solid transparent;
    border-bottom: 6px solid var(--jsp-signal);
    content: '';
}

.parity-graph-dates {
    position: relative;
    height: 1.4em;
    margin-left: calc(44px + 6px);
    margin-right: 6px;
    font: var(--jsp-label-size)/1.4 var(--vp-font-family-mono);
    color: var(--vp-c-text-3);
}

.parity-graph-dates > span {
    position: absolute;
    white-space: nowrap;
    transform: translateX(-50%);
}

.parity-graph-dates > .is-first {
    transform: none;
}

.parity-graph-dates > .is-last {
    transform: translateX(-100%);
}

.parity-graph-counts {
    display: flex;
    gap: 16px;
    font-size: 13px;
    font-family: var(--vp-font-family-mono);
    color: var(--vp-c-text-3);
    flex-wrap: wrap;
}

.parity-graph-counts b {
    color: var(--vp-c-text-1);
    font-variant-numeric: tabular-nums;
}

.parity-graph-empty {
    padding: 32px 0;
    text-align: center;
    color: var(--vp-c-text-3);
    font: var(--jsp-label-size) var(--vp-font-family-mono);
}

.parity-graph-tooltip {
    position: absolute;
    pointer-events: none;
    display: block;
    padding: 6px 9px;
    font: var(--jsp-label-size)/1.4 var(--vp-font-family-mono);
    color: var(--jsp-cream);
    white-space: pre-line;
    z-index: 10;
    background: var(--jsp-ink);
    border-radius: 6px;
    border: 1px solid var(--tracker-border);
    max-width: min(260px, 80vw);
    transform: translate(-50%, -110%);
}
</style>
