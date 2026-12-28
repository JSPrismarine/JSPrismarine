<script setup lang="ts">
import { computed } from 'vue';

/**
 * A line chart for history over time: one or more series across runs, on a shared time axis.
 * Lines and grid are an SVG stretched over the plot; marks, labels and rules are HTML placed by
 * percentage so they keep their size at any width. Based on the benchmark history chart and shared
 * by the benchmark and parity pages.
 */

/** A point on a line, already worded for its tooltip. */
export interface ChartPoint {
    readonly time: number;
    readonly value: number;
    readonly tip: string;
}

export interface ChartLine {
    readonly key: string;
    /** The `is-<server>` class that gives the line its color and the marks their shape. */
    readonly server: string;
    readonly label: string;
    readonly dashed: boolean;
    /** Runs of points drawn joined; a gap between two means their values do not compare. */
    readonly segments: readonly (readonly ChartPoint[])[];
}

/** A vertical rule at a run, such as a change of the runner's CPU or a test-count change. */
export interface ChartRule {
    readonly time: number;
    readonly label: string;
    readonly tip: string;
}

const props = withDefaults(
    defineProps<{
        readonly lines: readonly ChartLine[];
        /** `log` draws ratios around 1× so a halving and a doubling are the same distance. */
        readonly scale?: 'linear' | 'log';
        readonly domain: readonly [number, number];
        readonly rules?: readonly ChartRule[];
        /** A server drawn flat at 1×, the one a ratio panel divides by. */
        readonly reference?: { readonly server: string; readonly label: string } | null;
        readonly format: (value: number) => string;
        readonly label: string;
        /** Show a mark for every point, not only the latest point of each segment. */
        readonly showAllPoints?: boolean;
        /** Fixed y range; when omitted it is worked out from the values. */
        readonly yRange?: readonly [number, number] | null;
        /** Fixed y tick values; when omitted they are worked out from the range. */
        readonly yTicks?: readonly number[] | null;
        /** Formats a y-axis tick. Defaults to the chart's own tick format. */
        readonly formatTick?: ((value: number) => string) | null;
        /** Formats a date label under the plot. */
        readonly formatDate?: ((time: number) => string) | null;
    }>(),
    {
        scale: 'linear',
        rules: () => [],
        reference: null,
        showAllPoints: false,
        yRange: null,
        yTicks: null,
        formatTick: null,
        formatDate: null
    }
);

const values = computed(() => props.lines.flatMap((line) => line.segments.flat().map((point) => point.value)));

/** The y range, and the values to draw grid lines at. */
const axis = computed(() => {
    const at = (value: number) => (props.scale === 'log' ? Math.log2(value) : value);

    if (props.yRange !== null || props.yTicks !== null) {
        const ticks = props.yTicks !== null ? [...props.yTicks] : null;
        const low = props.yRange?.[0] ?? Math.min(...(ticks ?? values.value), 0);
        const high = props.yRange?.[1] ?? Math.max(...(ticks ?? values.value), 1);
        const resolvedTicks =
            ticks ??
            (() => {
                const span = high - low || 1;
                const rough = span / 4;
                const magnitude = 10 ** Math.floor(Math.log10(rough));
                const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough)!;
                const start = Math.ceil(low / step) * step;
                const out: number[] = [];
                for (let tick = start; tick <= high + step / 2; tick += step) out.push(tick);
                return out;
            })();
        return { low, high, ticks: resolvedTicks, at };
    }

    if (props.scale === 'log') {
        const logs = values.value.filter((value) => value > 0).map(Math.log2);
        // At least ½× to 2×, so a flat line near 1× does not fill the panel with noise.
        let low = Math.min(-1, ...logs);
        let high = Math.max(1, ...logs);
        const pad = (high - low) * 0.08;
        low -= pad;
        high += pad;
        const span = Math.ceil(high) - Math.floor(low);
        const step = span > 6 ? 2 : 1;
        const ticks: number[] = [];
        for (let power = Math.ceil(low); power <= Math.floor(high); power++) {
            if (power % step === 0) ticks.push(2 ** power);
        }
        return { low, high, ticks, at };
    }
    const max = Math.max(0, ...values.value);
    // A step of 1, 2 or 5 times a power of ten, giving three or four grid lines.
    const rough = max / 3 || 1;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rough)!;
    const high = Math.ceil((max * 1.05) / step) * step || step;
    const ticks: number[] = [];
    for (let tick = 0; tick <= high + step / 2; tick += step) ticks.push(tick);
    return { low: 0, high, ticks, at };
});

/** Percent from the bottom of the plot. */
const y = (value: number) => {
    const span = axis.value.high - axis.value.low;
    return span === 0 ? 50 : (100 * (axis.value.at(value) - axis.value.low)) / span;
};
/** Percent from the left of the plot; a single run sits in the middle. */
const x = (time: number) => {
    const [start, end] = props.domain;
    return end === start ? 50 : (100 * (time - start)) / (end - start);
};

/**
 * The rules inside the domain, in time order. They draw lines only, with no text of their own:
 * runner CPUs change often enough that labels a few pixels apart overlap into a stripe, and the
 * page's introduction already says what a yellow rule means. Every rule keeps its tooltip.
 */
const rulesInDomain = computed(() =>
    [...props.rules]
        .sort((left, right) => left.time - right.time)
        // A rule outside the domain belongs to runs this chart does not draw. It is judged by its
        // time, since a domain of one run places every time in the middle of the plot.
        .filter((rule) => rule.time >= props.domain[0] && rule.time <= props.domain[1])
        .map((rule) => ({ ...rule, at: x(rule.time) }))
);

const tick = (value: number) => {
    if (props.formatTick !== null) return props.formatTick(value);
    return props.scale === 'log' ? `${value < 1 ? `1/${1 / value}` : value}×` : props.format(value);
};

/** The last point a line drew, whose mark shows the current value rather than every run. */
const lastPoint = (line: ChartLine) => line.segments.at(-1)?.at(-1) ?? null;
/** A line's current value in the chart's format, for its legend entry. */
const latestLabel = (line: ChartLine) => {
    const point = lastPoint(line);
    return point === null ? '' : props.format(point.value);
};

const DAY_MS = 86_400_000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const formatDate = (time: number) => (props.formatDate === null ? isoDay(time) : props.formatDate(time));

/**
 * Date labels under the plot, about one a week and at most seven, so a month of runs reads its
 * dates without crowding. The first and last always show; a label that repeats its neighbour on
 * a short span is dropped.
 */
const dateTicks = computed(() => {
    const [start, end] = props.domain;
    if (end <= start) return [{ at: 50, label: formatDate(start) }];
    const intervals = Math.min(6, Math.max(1, Math.round((end - start) / (7 * DAY_MS))));
    const ticks = Array.from({ length: intervals + 1 }, (_, index) => {
        const time = start + ((end - start) * index) / intervals;
        return { at: x(time), label: formatDate(time) };
    });
    // A span inside one UTC day has one date to show: either endpoint would carry it, so it
    // sits centered instead of repeating at both ends.
    if (ticks.every((tickLabel) => tickLabel.label === ticks[0]!.label)) return [{ at: 50, label: ticks[0]!.label }];
    return ticks.filter(
        (tickLabel, index) =>
            index === 0 ||
            index === ticks.length - 1 ||
            (tickLabel.label !== ticks[index - 1]!.label && tickLabel.label !== ticks[index + 1]!.label)
    );
});
const polyline = (segment: readonly ChartPoint[]) =>
    segment.map((point) => `${x(point.time)},${100 - y(point.value)}`).join(' ');

const showPoint = (line: ChartLine, segment: readonly ChartPoint[], point: ChartPoint) =>
    props.showAllPoints || point === lastPoint(line) || segment.length === 1;
</script>

<template>
    <figure class="hist-chart">
        <ul class="hist-key">
            <li v-for="line in lines" :key="line.key" :class="[`is-${line.server}`, { 'is-dashed': line.dashed }]">
                <i aria-hidden="true"></i>{{ line.label }}
                <span v-if="latestLabel(line)" class="hist-latest">{{ latestLabel(line) }}</span>
            </li>
            <li v-if="reference" :class="[`is-${reference.server}`, 'is-reference']">
                <i aria-hidden="true"></i>{{ reference.label }}
            </li>
        </ul>
        <div class="hist-plot" role="img" :aria-label="label">
            <div class="hist-ticks" aria-hidden="true">
                <span
                    v-for="value in axis.ticks"
                    :key="value"
                    :class="{ 'is-one': scale === 'log' && value === 1 }"
                    :style="{ bottom: `${y(value)}%` }"
                    ><span>{{ tick(value) }}</span></span
                >
            </div>
            <div class="hist-area">
                <span
                    v-for="rule in rulesInDomain"
                    :key="`${rule.time}-${rule.label}`"
                    class="hist-rule"
                    tabindex="0"
                    :style="{ left: `${rule.at}%`, '--tip-x': rule.at }"
                    :data-tip="rule.tip"
                    :aria-label="rule.tip"
                ></span>
                <span
                    v-if="reference"
                    :class="`is-${reference.server}`"
                    class="hist-reference"
                    :style="{ bottom: `${y(1)}%` }"
                ></span>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <template v-for="line in lines" :key="line.key">
                        <polyline
                            v-for="(segment, index) in line.segments"
                            :key="index"
                            :class="[`is-${line.server}`, { 'is-dashed': line.dashed }]"
                            :points="polyline(segment)"
                        />
                    </template>
                </svg>
                <template v-for="(line, lineIndex) in lines" :key="line.key">
                    <template v-for="(segment, segmentIndex) in line.segments" :key="segmentIndex">
                        <span
                            v-for="point in segment"
                            :key="point.time"
                            class="hist-hit"
                            tabindex="0"
                            :style="{
                                left: `${x(point.time) + lineIndex * 3}%`,
                                bottom: `${y(point.value)}%`,
                                '--tip-x': x(point.time) + lineIndex * 3
                            }"
                            :data-tip="point.tip"
                            :aria-label="point.tip"
                            ><i
                                v-if="showPoint(line, segment, point)"
                                class="hist-point"
                                :class="`is-${line.server}`"
                            ></i
                        ></span>
                    </template>
                </template>
            </div>
        </div>
        <div class="hist-dates" aria-hidden="true">
            <span
                v-for="(tickLabel, index) in dateTicks"
                :key="`${tickLabel.label}-${index}`"
                :style="{ left: `${tickLabel.at}%` }"
                :class="{
                    'is-first': index === 0 && dateTicks.length > 1,
                    'is-last': index === dateTicks.length - 1 && index > 0,
                    'is-mid': index > 0 && index < dateTicks.length - 1
                }"
                ><time :datetime="tickLabel.label">{{ tickLabel.label }}</time></span
            >
        </div>
    </figure>
</template>

<style scoped>
.hist-chart {
    display: grid;
    gap: 8px;
    min-width: 0;
    margin: 0;
}

.hist-key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    padding: 0;
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    list-style: none;
}

.hist-key li {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    align-items: center;
    margin: 0;
}

/* A short stroke for each line, dashed where the line is, so the key reads without color. */
.hist-key i {
    width: 18px;
    height: 0;
    border-top: 2.5px solid var(--bench-color, var(--jsp-accent));
}

.hist-key .is-dashed i,
.hist-key .is-reference i {
    border-top-style: dashed;
}

/* Each line's latest value rides in its legend entry, in the label mono, so the current figure
   reads without pointing at the last mark. */
.hist-latest {
    font: 400 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    font-variant-numeric: tabular-nums;
}

.hist-plot {
    position: relative;
    height: var(--hist-height, 168px);
    margin-left: var(--hist-gutter, 68px);
    background: var(--jsp-deep);
    border-radius: var(--jsp-radius-control);
}

/* Inset so a mark at either end or edge stays inside the plot. */
.hist-area {
    position: absolute;
    inset: 10px;
}

/* The grid shares the inset area's coordinates, and its labels hang out into the margin. */
.hist-ticks {
    position: absolute;
    inset: 10px 0;
}

.hist-ticks > span {
    position: absolute;
    right: 0;
    left: 0;
    height: 0;
    border-top: 1px solid color-mix(in srgb, var(--jsp-mint) 22%, transparent);
}

.hist-ticks > .is-one {
    border-top-color: var(--jsp-track);
}

.hist-ticks span span {
    position: absolute;
    right: calc(100% + 8px);
    font: var(--jsp-label-size)/1 var(--vp-font-family-mono);
    color: var(--jsp-mint);
    white-space: nowrap;
    transform: translateY(-50%);
}

.hist-area svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
}

polyline {
    fill: none;
    stroke: var(--bench-color, var(--jsp-accent));
    stroke-width: 2px;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
}

polyline.is-dashed {
    stroke-dasharray: 5 4;
}

/* JSPrismarine is the series the page is about, so its line carries the extra weight. */
polyline.is-jsprismarine-nethernet,
polyline.is-jsprismarine-raknet,
polyline.is-parity,
polyline.is-systems {
    stroke-width: 2.5px;
}

.hist-reference {
    position: absolute;
    right: 0;
    left: 0;
    height: 0;
    border-top: 2px dashed var(--bench-color, var(--jsp-accent));
}

/* A change of runner CPU: the spot color for what needs a look but has not failed. The rule is
   a dashed line down the middle of a wider hover target. */
.hist-rule {
    position: absolute;
    top: -10px;
    bottom: -10px;
    width: 12px;
    margin-left: -6px;
}

.hist-rule::before {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 5.25px;
    content: '';
    border-left: 1px dashed color-mix(in srgb, var(--jsp-warning) 60%, transparent);
}

/* Dates under the plot, over the same gutter and inset as the marks, so a label sits under its
   moment. The inset is a margin on each side, which the labels' percentages resolve against
   exactly as the marks' percentages resolve against the plot area. The first and last labels
   align to the plot edges instead of centering past them. */
.hist-dates {
    position: relative;
    height: 1.4em;
    margin-left: calc(var(--hist-gutter, 68px) + 10px);
    margin-right: 10px;
    font: var(--jsp-label-size)/1.4 var(--vp-font-family-mono);
    color: var(--jsp-mint);
}

.hist-dates > span {
    position: absolute;
    white-space: nowrap;
    transform: translateX(-50%);
}

.hist-dates > .is-first {
    transform: none;
}

.hist-dates > .is-last {
    transform: translateX(-100%);
}

/* A panel too narrow for every weekly label keeps its end dates, which anchor the axis; the
   middle labels would overlap each other and the ends. Between the two widths below, every
   other interior label drops instead, doubling their spacing: a ten-character date is about
   78px wide at the label size, so seven labels need roughly 104px of spacing each, which the
   dates box (the panel less the gutter and insets) only reaches past an 820px panel. */
@container (max-width: 820px) {
    .hist-dates > span:nth-child(even):not(.is-last) {
        display: none;
    }

    /* With an even label count the last kept interior label would sit one spacing before the
       end date, so it drops too and the final gap doubles like the others. */
    .hist-dates > span:nth-of-type(n + 5):nth-last-child(2) {
        display: none;
    }
}

@container (max-width: 560px) {
    .hist-dates > .is-mid {
        display: none;
    }
}

/* Two dates need about 164px of dates box (78px each at the label size, plus a gap), which a
   panel under roughly 280px does not have once the gutter and insets come off. There the end
   dates stagger onto two lines instead of overlapping, each keeping its edge. */
@container (max-width: 300px) {
    .hist-dates {
        height: 2.8em;
    }

    .hist-dates > .is-last {
        top: 1.4em;
    }
}

/* Each mark sits in a hit target wider than itself, which also carries the tooltip. */
.hist-hit {
    position: absolute;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin: 0 0 -12px -12px;
}

.hist-hit:focus-visible {
    outline: none;
}

/* Only the latest point of each line is drawn by default, plus any point alone in its segment (a
   one-point segment draws no line, so its mark is the measurement). The runs behind them stay
   readable as the line alone, and their hover targets still name each one. */
.hist-point {
    width: 12px;
    height: 12px;
    background: var(--bench-color, var(--jsp-accent));
    outline: 1.5px solid var(--jsp-deep);
}

.hist-point.is-jsprismarine-nethernet,
.hist-point.is-jsprismarine-raknet,
.hist-point.is-parity,
.hist-point.is-systems {
    border-radius: 50%;
}

.hist-point.is-jsprismarine-raknet {
    background: var(--hist-plot-bg, var(--jsp-deep));
    box-shadow: inset 0 0 0 2.5px var(--bench-color, var(--jsp-accent));
}

.hist-point.is-bds {
    transform: rotate(45deg) scale(0.85);
}

.is-parity {
    --bench-color: var(--jsp-accent);
}

.is-systems {
    --bench-color: var(--jsp-mint);
}

/* The hover/focus layer: each mark and rule names its run, its commit and its value. The tooltip
   slides along its mark by the mark's position across the plot, left edge on the mark at the
   start and right edge on it at the end, so it never reaches past the chart. */
.hist-hit::after,
.hist-rule::after {
    position: absolute;
    bottom: calc(100% + 4px);
    left: 50%;
    z-index: 2;
    display: none;
    width: max-content;
    max-width: min(240px, 70vw);
    padding: 6px 9px;
    font: var(--jsp-label-size)/1.4 var(--vp-font-family-mono);
    color: var(--jsp-cream);
    white-space: pre-line;
    pointer-events: none;
    content: attr(data-tip);
    background: var(--jsp-ink);
    border-radius: 6px;
    transform: translateX(calc(var(--tip-x, 50) * -1%));
}

.hist-rule::after {
    top: 2px;
    bottom: auto;
}

.hist-hit:hover::after,
.hist-hit:focus-visible::after,
.hist-rule:hover::after,
.hist-rule:focus-visible::after {
    display: block;
}
</style>
