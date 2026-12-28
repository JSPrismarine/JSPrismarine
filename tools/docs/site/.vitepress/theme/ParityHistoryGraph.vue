<script setup lang="ts">
import { computed } from 'vue';

import type { ParityHistoryEntry } from '../../parity.data.mts';
import { historyPassRate, historyTestDelta } from './parity.ts';
import HistoryLineChart from './components/HistoryLineChart.vue';
import type { ChartLine, ChartRule } from './components/HistoryLineChart.vue';

/**
 * The parity-over-time graph: overall pass rate across staged tracker snapshots, with vertical
 * rules where the test count changed. The line is the overall pass rate (passing ÷ tracked
 * comparisons). Because it is a ratio, a changed test count moves the denominator, so the tooltip
 * lists the passed/tracked counts and the delta. Each point is one staged snapshot, named by its
 * build date and commit.
 */

const props = defineProps<{
    /** One lightweight totals entry per staged tracker snapshot, oldest first. */
    readonly entries: readonly ParityHistoryEntry[];
}>();

/** Snapshots sorted by build date, oldest first. */
const sorted = computed(() =>
    [...props.entries].sort(
        (left, right) =>
            Date.parse(left.generatedAt) - Date.parse(right.generatedAt) ||
            left.sourceCommit.localeCompare(right.sourceCommit)
    )
);

/** The time domain the line draws, from the first snapshot to the last. */
const domain = computed((): [number, number] => {
    const first = Date.parse(sorted.value[0]?.generatedAt ?? '');
    const last = Date.parse(sorted.value.at(-1)?.generatedAt ?? '');
    return [first, last];
});

/** A snapshot's overall pass rate as a percentage string. */
const rateLabel = (rate: number) => `${(rate * 100).toFixed(1)}%`;

/** A snapshot's build date, to the minute, as shown in tooltips and date labels. */
const isoMinute = (time: number) => new Date(time).toISOString().slice(0, 16).replace('T', ' ');

/** Tooltip text for one snapshot point. */
const pointTip = (index: number): string => {
    const entry = sorted.value[index]!;
    const rate = historyPassRate(entry);
    const previous = sorted.value[index - 1];
    const delta = historyTestDelta(previous ?? null, entry);
    const deltaText =
        delta === 0 ? 'no test-count change' : delta > 0 ? `${delta} tests added` : `${-delta} tests removed`;
    const committed = entry.sourceCommit.length === 40 ? `commit ${entry.sourceCommit.slice(0, 7)}` : 'working tree';
    return [
        isoMinute(Date.parse(entry.generatedAt)),
        `${rateLabel(rate)} pass rate · ${entry.passed.toLocaleString()} of ${entry.tracked.toLocaleString()} tracked`,
        deltaText,
        committed
    ].join('\n');
};

/** The pass-rate line, one point per snapshot. */
const lines = computed((): ChartLine[] => {
    if (sorted.value.length === 0) return [];
    return [
        {
            key: 'parity-pass-rate',
            server: 'parity',
            label: 'Overall pass rate',
            dashed: false,
            segments: [
                sorted.value.map((entry, index) => ({
                    time: Date.parse(entry.generatedAt),
                    value: historyPassRate(entry),
                    tip: pointTip(index)
                }))
            ]
        }
    ];
});

/** A vertical rule at each snapshot where the test count changed. */
const rules = computed((): ChartRule[] =>
    sorted.value.flatMap((entry, index) => {
        const previous = sorted.value[index - 1];
        const delta = historyTestDelta(previous ?? null, entry);
        if (delta === 0) return [];
        const at = isoMinute(Date.parse(entry.generatedAt));
        const change = delta > 0 ? `${delta} tests added` : `${-delta} tests removed`;
        return [
            { time: Date.parse(entry.generatedAt), label: 'Tests changed', tip: `Tests changed at ${at}\n${change}` }
        ];
    })
);

/** The latest snapshot's passed/tracked counts. */
const latestCounts = computed(() => {
    const entry = sorted.value.at(-1);
    return entry === undefined ? { passed: 0, tracked: 0 } : { passed: entry.passed, tracked: entry.tracked };
});

/** How the tracked test count changed from the first snapshot to the latest. */
const deltaSinceFirst = computed(() => {
    if (sorted.value.length < 2) return '';
    const first = sorted.value[0]!.tracked;
    const last = sorted.value.at(-1)!.tracked;
    const delta = last - first;
    return delta === 0 ? 'unchanged test count' : `${delta > 0 ? '+' : ''}${delta.toLocaleString()} tests`;
});
</script>

<template>
    <figure
        v-if="sorted.length > 0"
        class="parity-graph"
        role="group"
        :aria-label="`Overall pass rate across ${sorted.length} staged parity snapshots`"
    >
        <HistoryLineChart
            class="parity-graph-chart"
            :lines="lines"
            :domain="domain"
            :rules="rules"
            :format="rateLabel"
            :label="`Overall pass rate across ${sorted.length} staged parity snapshots`"
            :show-all-points="true"
            :y-range="[0, 1]"
            :y-ticks="[0, 0.25, 0.5, 0.75, 1]"
            :format-tick="(value) => `${Math.round(value * 100)}%`"
            :format-date="isoMinute"
        />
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
    padding: 16px;
    color: var(--vp-c-text-1);
    background: var(--tracker-surface);
    border: 1px solid var(--tracker-border);
    border-radius: var(--jsp-radius-control);
}

.dark .parity-graph {
    background: var(--jsp-deep);
    border-color: var(--jsp-dark-edge);
}

.dark .parity-graph :deep(.hist-plot) {
    --hist-plot-bg: var(--jsp-ink);
}

.dark .parity-graph :deep(.hist-latest) {
    color: var(--jsp-mint);
}

.dark .parity-graph :deep(.hist-dates) {
    color: var(--jsp-mint);
}

.parity-graph :deep(.hist-chart) {
    gap: 10px;
}

.parity-graph :deep(.hist-key) {
    color: var(--vp-c-text-1);
}

.parity-graph :deep(.hist-latest) {
    font-size: 13px;
    color: var(--vp-c-text-2);
}

.parity-graph :deep(.hist-dates) {
    color: var(--vp-c-text-3);
}

.parity-graph-counts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin: 0;
    font: 13px/1.4 var(--vp-font-family-mono);
    color: var(--vp-c-text-3);
}

.parity-graph-counts b {
    color: var(--vp-c-text-1);
    font-variant-numeric: tabular-nums;
}

.parity-graph-empty {
    margin: 0;
    color: var(--vp-c-text-2);
}
</style>
