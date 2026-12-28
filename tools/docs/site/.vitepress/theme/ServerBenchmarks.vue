<script setup lang="ts">
import { withBase } from 'vitepress';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import { exportRows, toCsv } from '../../../../server-benchmark/src/export.mts';

import type { HistoryChart, HistorySeries } from '../../../../server-benchmark/src/history.mts';
import type { RunResult, ScenarioId, ServerId, Transport } from '../../../../server-benchmark/src/results.mts';
import type { CellSummary, MetricId, MetricKind, MetricSummary } from '../../../../server-benchmark/src/summary.mts';
import { SERVER_IDS, jspBuild, jspBuildLabel, namedBuild } from '../../../../server-benchmark/src/results.mts';
import { BASELINE, METRICS, baselinesOf } from '../../../../server-benchmark/src/summary.mts';
import type { BenchmarkPageData } from '../../benchmarks.data.mts';
import HistoryLineChart from './components/HistoryLineChart.vue';
import { EVEN_WITHIN, compareMedians } from './benchmarkCompare.ts';
import { timeAgo } from './relativeTime.ts';
import {
    BENCHMARK_FILES,
    FORMAT,
    GROUPS,
    GROUP_ORDER,
    METRIC_ORDER,
    METRIC_TEXT,
    SCENARIO_TITLE,
    number
} from './benchmarkCopy.ts';
import BrandButton from './components/BrandButton.vue';
import HeadingAnchor from './components/HeadingAnchor.vue';
import type { GroupId } from './benchmarkCopy.ts';
import type { ChartLine, ChartRule } from './components/HistoryLineChart.vue';

/**
 * The server benchmark page. Every figure comes from the results files through
 * `benchmarks.data.mts`; this component only words, filters and draws them.
 *
 * The reader picks a world, a group of figures, the servers to show and a server to compare
 * JSPrismarine with. The head-to-head card counts where JSPrismarine does better or worse than that
 * server, and every figure below is a bar per server with each round marked on it, or a row of a
 * table. The choices are kept in the address, so a link opens the same view.
 */
const props = defineProps<{ data: BenchmarkPageData | null }>();

const results = computed(() => props.data?.results ?? null);
const summary = computed(() => props.data?.summary ?? null);

const repository = 'https://github.com/JSPrismarine/JSPrismarine';
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * What makes a round quiet, as a clause in the past and the present tense: at most so many cores of
 * the machine busy, or in a file from before those were recorded, a one minute load at most so high.
 */
const quietTest = computed(() => {
    const busy = results.value?.quietBusyLimit;
    if (busy !== undefined) {
        const cores = `at most ${number(2).format(busy)} cores busy`;
        return { past: `the machine kept ${cores}`, present: `the machine keeps ${cores}` };
    }
    const load = `at most ${number(2).format(results.value?.quietLoadLimit ?? 0)}`;
    return { past: `the one minute load was ${load}`, present: `the one minute load is ${load}` };
});

/** How long the bots played, from the first scenario, or 0 for a file from before the play phase. */
const playMs = computed(() => results.value?.scenarios[0]?.playMs ?? 0);

const KIND_LABEL: Record<MetricKind, string> = {
    count: 'Counted',
    cpu: 'CPU time',
    wall: 'Wall clock'
};

const BETTER_LABEL = {
    higher: 'Higher is better',
    lower: 'Lower is better',
    neither: 'Should match'
} as const;

const better = (id: MetricId) => METRICS.find((metric) => metric.id === id)?.better ?? 'lower';
const kind = (id: MetricId) => METRICS.find((metric) => metric.id === id)?.kind ?? 'count';

const serverName = (id: ServerId) => results.value?.servers[id]?.name ?? id;
/** A server's name without the transport, for tight spots: the JSPrismarine runs are told apart by shape. */
const servers = computed(() => SERVER_IDS.filter((id) => results.value?.servers[id] !== undefined));
const isJsp = (id: ServerId) => Object.values(BASELINE).includes(id);
/** Both JSPrismarine runs are in the file, so a short name has to say which transport it means. */
const bothJsp = computed(() => servers.value.filter(isJsp).length > 1);
/**
 * A server's name for tight spots, the pills and the phone table: JSPrismarine without its transport
 * unless the file has both runs, and Bedrock Dedicated Server as BDS.
 */
const shortName = (id: ServerId) => {
    if (id === 'bds') return 'BDS';
    const transport = results.value?.servers[id]?.transport;
    if (!isJsp(id) || transport === undefined) return serverName(id);
    return bothJsp.value ? `JSPrismarine ${TRANSPORT_NAME[transport]}` : 'JSPrismarine';
};

/** The JSPrismarine run a server is compared with, or none for JSPrismarine itself. */
const baselineOf = (server: ServerId): ServerId | null => {
    const all = results.value?.servers ?? {};
    return baselinesOf(all, server).find((baseline) => all[baseline] !== undefined) ?? null;
};
const TRANSPORT_NAME = { nethernet: 'NetherNet', raknet: 'RakNet' } as const;

/** The JSPrismarine build this file measured, from whichever JSPrismarine run it has. */
const build = computed(() => {
    const all = results.value?.servers;
    const described = all?.['jsprismarine-nethernet'] ?? all?.['jsprismarine-raknet'];
    return described === undefined ? null : jspBuild(described);
});
const shortSha = (sha: string) => sha.slice(0, 7);
/** What follows the commit link in the build card, punctuation included. */
const buildNote = computed(() => {
    const named = build.value;
    if (named === null) return '';
    const dirty = named.dirty ? ' with uncommitted changes' : '';
    return named.releaseOnly
        ? `${dirty}, after the ${named.version} release. Runs from before builds were stamped recorded only the release, so the commit names the code.`
        : `${dirty}.`;
});

/** How a server's version reads in the legend; JSPrismarine's names its commit when the version cannot. */
const versionLabel = (server: ServerId) => {
    const described = results.value?.servers[server];
    if (described === undefined) return '';
    return isJsp(server) ? jspBuildLabel(jspBuild(described)) : described.version;
};

// The reader's choices. Defaults suit a first visit; `onMounted` reads a shared link's.
const scenario = ref<ScenarioId>('terrain');
const group = ref<GroupId | 'all'>('all');
const view = ref<'cards' | 'table'>('cards');
const hidden = ref<ServerId[]>([]);
const rival = ref<ServerId | null>(null);

/**
 * The reading time, once the page mounts. The age is worked out in the browser against this, so
 * a page built hours earlier still says how long ago its run was when it is read; until then no
 * age shows, and the date alone stands.
 */
const now = ref<number | null>(null);
let clock: ReturnType<typeof setInterval> | undefined;

const scenarios = computed(() => results.value?.scenarios ?? []);
const scenarioInfo = computed(() => scenarios.value.find((entry) => entry.id === scenario.value) ?? null);
const shown = computed(() => servers.value.filter((server) => !hidden.value.includes(server)));
const rivals = computed(() => servers.value.filter((server) => !isJsp(server) && baselineOf(server) !== null));
/** The server the head-to-head card compares with: the reader's pick, or the last one listed. */
const rivalId = computed(() => rivals.value.find((server) => server === rival.value) ?? rivals.value.at(-1) ?? null);
/** The select's value, which reads the default until the reader picks another. */
const rivalChoice = computed({
    get: () => rivalId.value,
    set: (server: ServerId | null) => {
        rival.value = server;
    }
});

const toggleServer = (server: ServerId) => {
    hidden.value = hidden.value.includes(server)
        ? hidden.value.filter((entry) => entry !== server)
        : [...hidden.value, server];
};

const QUERY = { world: 'world', show: 'show', view: 'view', hide: 'hide', vs: 'vs', from: 'from', to: 'to' } as const;

onMounted(() => {
    now.value = Date.now();
    clock = setInterval(() => {
        now.value = Date.now();
    }, 30_000);
    const query = new URLSearchParams(window.location.search);
    const world = scenarios.value.find((entry) => entry.id === query.get(QUERY.world))?.id;
    if (world !== undefined) {
        scenario.value = world;
    } else if (!scenarios.value.some((entry) => entry.id === scenario.value)) {
        scenario.value = scenarios.value[0]?.id ?? 'flat';
    }
    const show = query.get(QUERY.show);
    const shownGroup = show === 'all' ? show : GROUP_ORDER.find((id) => id === show);
    if (shownGroup !== undefined) group.value = shownGroup;
    if (query.get(QUERY.view) === 'table') view.value = 'table';
    const hide = query.get(QUERY.hide)?.split(',') ?? [];
    const hiding = servers.value.filter((server) => hide.includes(server));
    // A link that hides every server would leave nothing to show, so the first one stays, as the
    // checkboxes never let the last one go.
    hidden.value = hiding.length < servers.value.length ? hiding : hiding.slice(1);
    const vs = query.get(QUERY.vs);
    const named = rivals.value.find((server) => server === vs);
    if (named !== undefined) rival.value = named;
    compareFrom.value = runByStamp(query.get(QUERY.from));
    compareTo.value = runByStamp(query.get(QUERY.to));

    // Each later choice rewrites the address in place, so Back still leaves the page.
    watch([scenario, group, view, hidden, rival, compareFrom, compareTo], () => {
        const next = new URLSearchParams(window.location.search);
        const set = (key: string, value: string, fallback: string) =>
            value === fallback ? next.delete(key) : next.set(key, value);
        set(QUERY.world, scenario.value, 'terrain');
        set(QUERY.show, group.value, 'all');
        set(QUERY.view, view.value, 'cards');
        set(QUERY.hide, hidden.value.join(','), '');
        set(QUERY.vs, rival.value ?? '', '');
        set(QUERY.from, runStampOf(compareFrom.value), '');
        set(QUERY.to, runStampOf(compareTo.value), '');
        const search = next.toString();
        window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`
        );
    });
});

onUnmounted(() => {
    if (clock !== undefined) clearInterval(clock);
});

const cell = (id: ScenarioId, server: ServerId): CellSummary | undefined =>
    summary.value?.cells.find((entry) => entry.scenario === id && entry.server === server);

/** A server's figures for a metric, or null when no finished run gave one. */
const measured = (id: ScenarioId, server: ServerId, metric: MetricId): MetricSummary | null => {
    const values = cell(id, server)?.metrics[metric];
    return values?.median == null ? null : values;
};

/**
 * The metrics a scenario has a figure for on some server, in reading order. A file written before
 * a phase existed, such as play, measured nothing for it, and listing every server as not measured
 * says nothing.
 */
const metricsIn = (id: ScenarioId, groups: readonly GroupId[]): MetricId[] =>
    GROUP_ORDER.filter((entry) => groups.includes(entry)).flatMap((entry) =>
        METRIC_ORDER.filter(
            (metric) =>
                METRIC_TEXT[metric].group === entry &&
                servers.value.some((server) => measured(id, server, metric) !== null)
        )
    );

const activeGroups = computed((): GroupId[] => (group.value === 'all' ? [...GROUP_ORDER] : [group.value]));
/** The groups to draw, each with its metrics, leaving out a group the scenario has no figure for. */
const sections = computed(() =>
    activeGroups.value
        .map((id) => ({ id, metrics: metricsIn(scenario.value, [id]) }))
        .filter((section) => section.metrics.length > 0)
);

/** The largest value any shown server reached on a metric, which the bars share as their scale. */
const scaleMax = (metric: MetricId) =>
    Math.max(0, ...shown.value.flatMap((server) => cell(scenario.value, server)?.metrics[metric].values ?? []));

/** Where a value sits on a bar, as a share of the scale. */
const share = (value: number, max: number) => `${max === 0 ? 0 : (100 * value) / max}%`;

/** Another server's median over its baseline's, and which of the two the metric favors. */
/** The even band as the copy states it, such as `5%`. */
const evenBand = `${EVEN_WITHIN * 100}%`;

const comparison = (metric: MetricId, server: ServerId, baseline: ServerId) => {
    const ours = cell(scenario.value, baseline)?.metrics[metric].median;
    const theirs = cell(scenario.value, server)?.metrics[metric].median;
    return ours == null || theirs == null ? null : compareMedians(ours, theirs, better(metric));
};

/** A ratio as a factor of at least 1, with one decimal under 10. */
const factor = (ratio: number) => {
    const times = Math.max(ratio, 1 / ratio);
    return `${(times < 10 ? number(1) : number(0)).format(times)}×`;
};

/** How a server's median compares with JSPrismarine's over the same transport. */
const comparisonText = (metric: MetricId, server: ServerId): string | null => {
    const baseline = baselineOf(server);
    if (baseline === null) return null;
    const compared = comparison(metric, server, baseline);
    if (compared === null) return null;
    const against = shortName(baseline);
    if (compared.verdict === 'same') return `Within ${evenBand} of ${against}`;
    // A server that measured zero has no factor to state.
    if (compared.ratio === null)
        return `${FORMAT[metric](compared.theirs)}, against ${against}'s ${FORMAT[metric](compared.ours)}`;
    return `${factor(compared.ratio)} ${compared.ratio > 1 ? 'more' : 'less'} than ${against}`;
};

/** The server a metric favors among the shown ones, when it leads the next by 5% or more. */
const leader = (metric: MetricId): ServerId | null => {
    const direction = better(metric);
    if (direction === 'neither') return null;
    const ranked = shown.value
        .map((server) => ({ server, value: measured(scenario.value, server, metric)?.median ?? null }))
        .filter((entry): entry is { server: ServerId; value: number } => entry.value !== null)
        .sort((left, right) => (direction === 'higher' ? right.value - left.value : left.value - right.value));
    const [first, second] = ranked;
    if (first === undefined || second === undefined) return null;
    const gap = Math.abs(first.value - second.value) / Math.max(Math.abs(second.value), Number.EPSILON);
    return gap >= EVEN_WITHIN ? first.server : null;
};

const laneLabel = (server: ServerId, metric: MetricId, values: MetricSummary) => {
    const format = FORMAT[metric];
    if (values.median === null) return `${serverName(server)}: not measured`;
    return `${serverName(server)}: median ${format(values.median)}, rounds from ${format(values.min ?? 0)} to ${format(values.max ?? 0)}`;
};

interface ScoreEntry {
    readonly metric: MetricId;
    readonly text: string;
}

/**
 * JSPrismarine against the chosen server on every figure in view that has a better direction:
 * ahead, within 5% or behind, each with the factor in the metric's own terms.
 */
const scorecard = computed(() => {
    const server = rivalId.value;
    const baseline = server === null ? null : baselineOf(server);
    const card = { ahead: [] as ScoreEntry[], same: [] as ScoreEntry[], behind: [] as ScoreEntry[] };
    if (server === null || baseline === null) return { server, baseline, ...card };
    for (const metric of metricsIn(scenario.value, activeGroups.value)) {
        if (better(metric) === 'neither') continue;
        const compared = comparison(metric, server, baseline);
        if (compared?.verdict == null) continue;
        const ours = FORMAT[metric](compared.ours);
        const theirs = FORMAT[metric](compared.theirs);
        const text =
            compared.verdict === 'same' || compared.ratio === null
                ? `${ours} against ${theirs}`
                : `${factor(compared.ratio)} ${compared.ours > compared.theirs ? 'higher' : 'lower'}: ${ours} against ${theirs}`;
        card[compared.verdict].push({ metric, text });
    }
    return { server, baseline, ...card };
});

/** The rows the reader has in view: the chosen world, servers and figures. */
const viewRows = computed(() => {
    if (results.value === null || summary.value === null) return [];
    const metrics = new Set(metricsIn(scenario.value, activeGroups.value));
    return exportRows(results.value, summary.value).filter(
        (row) => row.scenario === scenario.value && shown.value.includes(row.server) && metrics.has(row.metric)
    );
});

/** Saves the figures in view as a CSV file, named by the run's date, the world and the figures chosen. */
const downloadView = () => {
    const blob = new Blob([toCsv(viewRows.value)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jsprismarine-benchmark-${date.value}-${scenario.value}-${group.value}.csv`;
    link.click();
    URL.revokeObjectURL(url);
};

/** A heading's id from its title, as VitePress makes one for a Markdown heading. */
const slug = (title: string) => title.toLowerCase().replaceAll(' ', '-');

const rounds = (count: number) => `${count} round${count === 1 ? '' : 's'}`;
const players = (count: number) => `${count} player${count === 1 ? '' : 's'}`;
const date = computed(() => results.value?.startedAt.slice(0, 10) ?? '');
/** How long ago this run started, as of the reading time in {@link now}, or null until it mounts. */
const runAge = computed(() =>
    now.value === null || results.value === null ? null : timeAgo(results.value.startedAt, now.value)
);
/**
 * Whether this file measured JSPrismarine's packaged executable, which the harness runs with
 * `--jsp-executable`, rather than its build on Node.js. The command line it recorded says which.
 */
const jspExecutable = computed(() => {
    const all = results.value?.servers;
    const command = all?.['jsprismarine-nethernet']?.command ?? all?.['jsprismarine-raknet']?.command ?? '';
    return command !== '' && !/(^|\s)node\s/.test(command);
});
const fileUrl = computed(() => (props.data ? `${repository}/blob/master/${props.data.file}` : repository));
const memory = computed(() =>
    results.value ? `${number(0).format(results.value.environment.memoryBytes / 1024 ** 3)} GiB` : ''
);
const load = (values: readonly number[]) => values.map((value) => number(2).format(value)).join(' / ');

const runsByRound = computed(() =>
    [...(results.value?.runs ?? [])].sort(
        (left, right) =>
            left.round - right.round || left.scenario.localeCompare(right.scenario) || left.position - right.position
    )
);
const seconds = (ms: number | null | undefined) => (ms == null ? '–' : number(1).format(ms / 1000));
/** A run's outcome for the runs table, naming travel steps that ran out of time. */
const runResult = (run: RunResult) => {
    if (!run.ok) return run.error;
    const timedOut = run.phases?.travel.stepsTimedOut ?? 0;
    return timedOut === 0
        ? 'Finished'
        : `Finished; ${timedOut} travel step${timedOut === 1 ? '' : 's'} ran out of time, so its travel figures are left out`;
};

/** Which scenarios a setting applied to, when it was not all of them. */
const scenariosNote = (ids: readonly ScenarioId[] | undefined) => {
    if (ids === undefined || ids.length === results.value?.scenarios.length) return null;
    return ids.map((id) => SCENARIO_TITLE[id]).join(' and ');
};

/** The moves, turns and breaks the bots sent while playing. */
const playActions = (run: RunResult): string => {
    const actions = run.phases?.play?.actions;
    if (actions === undefined) return '–';
    const count = (action: string) => number(0).format(actions[action] ?? 0);
    return `${count('move')} moves, ${count('look')} turns, ${count('break')} breaks`;
};

const history = computed(() => props.data?.history ?? null);
/** The runs the history draws: the quiet ones. */
const drawn = computed(() => history.value?.runs.filter((run) => run.quiet) ?? []);
const historyCharts = computed(() =>
    metricsIn(scenario.value, activeGroups.value).flatMap((metric) => {
        const chart = history.value?.charts.find(
            (entry) => entry.scenario === scenario.value && entry.metric === metric
        );
        return chart === undefined ? [] : [chart];
    })
);

/** The figure the history draws, the reader's pick or the first one in view. */
const historyMetric = ref<MetricId | null>(null);
const historyChart = computed(
    () => historyCharts.value.find((chart) => chart.metric === historyMetric.value) ?? historyCharts.value[0] ?? null
);
const historyChoice = computed({
    get: () => historyChart.value?.metric ?? null,
    set: (metric: MetricId | null) => {
        historyMetric.value = metric;
    }
});

/** The JSPrismarine build a history run measured, as the legend names one. */
const historyBuild = (run: NonNullable<typeof history.value>['runs'][number]) => {
    const version = run.versions['jsprismarine-nethernet'] ?? run.versions['jsprismarine-raknet'];
    if (version === undefined) return '–';
    return jspBuildLabel(namedBuild(version, run.commit === null ? null : { sha: run.commit, dirty: run.dirty }));
};

const runTime = (run: number) => Date.parse(history.value?.runs[run]?.startedAt ?? '');
/** A run's start in UTC to the minute, since two runs can share a day. */
const startStamp = (startedAt: string) => `${startedAt.slice(0, 10)} ${startedAt.slice(11, 16)} UTC`;
const runStamp = (run: number) => startStamp(history.value?.runs[run]?.startedAt ?? '');
/**
 * The time span a chart draws: from its first point to its last, so a figure the harness began
 * recording later fills the plot instead of crowding its right edge.
 */
const chartDomain = (chart: HistoryChart): [number, number] => {
    const times = chart.series.flatMap((series) => series.points.map((point) => runTime(point.run)));
    return [Math.min(...times), Math.max(...times)];
};
const cpuRules = computed((): ChartRule[] =>
    drawn.value
        .filter((run) => run.cpuChanged)
        .map((run) => ({
            time: Date.parse(run.startedAt),
            label: 'CPU',
            tip: `Runner CPU changed to\n${run.cpuModel}`
        }))
);

const ratio = (value: number) => `${number(2).format(value)}×`;

// Comparing two runs. Runs are named in the address by their start, to the minute, which stays put
// as later runs are added; an index into the history would not.
const runStampOf = (run: number | null) =>
    run === null ? '' : (history.value?.runs[run]?.startedAt.slice(0, 16).replace(':', '') ?? '');
const runByStamp = (stamp: string | null) => {
    const index = history.value?.runs.findIndex((run, at) => run.quiet && runStampOf(at) === stamp) ?? -1;
    return index === -1 ? null : index;
};

/** The quiet runs, the ones the history draws, by their index in it, newest first. */
const comparableRuns = computed(() =>
    (history.value?.runs ?? []).flatMap((run, index) => (run.quiet ? [index] : [])).reverse()
);
const compareFrom = ref<number | null>(null);
const compareTo = ref<number | null>(null);
/** The newer run of the two: the reader's pick, or the newest quiet run. */
const toRun = computed(() => compareTo.value ?? comparableRuns.value[0] ?? null);
/** The older run: the reader's pick, or the quiet run before the newer one. */
const fromRun = computed(
    () => compareFrom.value ?? comparableRuns.value.find((run) => toRun.value !== null && run < toRun.value) ?? null
);
const fromChoice = computed({
    get: () => fromRun.value,
    set: (run: number | null) => {
        compareFrom.value = run;
    }
});
const toChoice = computed({
    get: () => toRun.value,
    set: (run: number | null) => {
        compareTo.value = run;
    }
});
/**
 * A run as a picker names it, short enough for a phone: its start to the minute, its commit and the
 * release number its version leads with.
 */
const runOption = (run: number) => {
    const entry = history.value!.runs[run]!;
    const version = entry.versions['jsprismarine-nethernet'] ?? entry.versions['jsprismarine-raknet'];
    const release = version?.split(/[-+]/)[0];
    const commit = entry.commit === null ? null : shortSha(entry.commit);
    const build = [commit, release && `(${release})`].filter(Boolean).join(' ');
    return `${entry.startedAt.slice(0, 10)} ${entry.startedAt.slice(11, 16)}${build ? `, ${build}` : ''}`;
};

interface RunChange {
    readonly key: string;
    readonly metric: MetricId;
    readonly label: string;
    readonly from: string | null;
    readonly to: string | null;
    /** How far the figure moved, such as `−8%`, or null when a run lacks it. */
    readonly change: string | null;
    /** Whether the newer run did better on the figure, as its metric judges. */
    readonly verdict: 'better' | 'same' | 'worse' | null;
}

/**
 * JSPrismarine's figures in the two runs, for the charts in view: counted figures as measured, and
 * CPU figures as JSPrismarine's over a pinned server in the same run, since a CPU time from one runner
 * does not compare with another's.
 */
const runChanges = computed((): RunChange[] => {
    const from = fromRun.value;
    const to = toRun.value;
    if (from === null || to === null) return [];
    return historyCharts.value.flatMap((chart) =>
        chart.series
            .filter(
                (series) =>
                    isJsp(series.server) &&
                    shown.value.includes(series.server) &&
                    (series.reference === null || shown.value.includes(series.reference))
            )
            .map((series): RunChange => {
                const at = (run: number) => series.points.find((point) => point.run === run)?.value ?? null;
                const [then, now] = [at(from), at(to)];
                const format = historyFormat(chart);
                const compared = then === null || now === null ? null : compareMedians(now, then, better(chart.metric));
                const label = METRIC_TEXT[chart.metric].label;
                return {
                    key: `${chart.metric}:${series.server}:${series.reference}`,
                    metric: chart.metric,
                    label:
                        series.reference === null
                            ? `${label}${bothJsp.value ? `, ${shortName(series.server)}` : ''}`
                            : `${label}, against ${shortName(series.reference)}`,
                    from: then === null ? null : format(then),
                    to: now === null ? null : format(now),
                    change:
                        then === null || now === null || then === 0
                            ? null
                            : `${now >= then ? '+' : '−'}${number(0).format(Math.abs((100 * (now - then)) / then))}%`,
                    verdict:
                        compared?.verdict === 'ahead'
                            ? 'better'
                            : compared?.verdict === 'behind'
                              ? 'worse'
                              : compared?.verdict === 'same'
                                ? 'same'
                                : null
                };
            })
    );
});
/** The figures both runs measured, which the table lists. */
const comparedChanges = computed(() => runChanges.value.filter((row) => row.from !== null && row.to !== null));
/** Figures in view that one of the runs did not measure, such as one the harness added later. */
const unmeasuredChanges = computed(() => runChanges.value.length - comparedChanges.value.length);
const VERDICT_LABEL = { better: 'Better', same: 'Even', worse: 'Worse' } as const;
const historyFormat = (chart: HistoryChart) => (chart.view === 'ratio' ? ratio : FORMAT[chart.metric]);

/** A series as chart segments, broken where the reference server changed version. */
const chartLine = (chart: HistoryChart, series: HistorySeries): ChartLine => {
    const segments: { time: number; value: number; tip: string }[][] = [];
    for (const point of series.points) {
        const run = history.value!.runs[point.run]!;
        const tip = [
            runStamp(point.run),
            run.commit === null ? null : `commit ${shortSha(run.commit)}`,
            series.reference === null ? null : `${serverName(series.reference)} ${run.versions[series.reference]}`,
            historyFormat(chart)(point.value)
        ]
            .filter((line) => line !== null)
            .join('\n');
        if (segments.length === 0 || point.referenceChanged) segments.push([]);
        segments.at(-1)!.push({ time: runTime(point.run), value: point.value, tip });
    }
    return {
        key: `${series.server}:${series.reference}`,
        server: series.server,
        label: serverName(series.server),
        dashed: series.server === 'jsprismarine-raknet',
        segments
    };
};

interface HistoryPanel {
    readonly key: string;
    readonly lines: readonly ChartLine[];
    readonly reference: { readonly server: ServerId; readonly label: string } | null;
    readonly label: string;
}

interface HistoryRow {
    readonly key: string;
    readonly server: string;
    readonly title: string;
    readonly dashed: boolean;
    /** The series' latest value, in the chart's format. */
    readonly latest: string;
    /**
     * How far the latest value moved from the first point, such as `+12%`, or null when the line
     * has one point or spans a reference-version change, whose segments do not compare.
     */
    readonly change: string | null;
    readonly verdict: 'better' | 'same' | 'worse' | null;
    /** Sparkline polylines in a 320 by 54 box, one string per segment. */
    readonly spark: readonly string[];
    /** Marks for points alone in their segment, whose one-point polyline would draw nothing. */
    readonly marks: readonly { readonly x: number; readonly y: number }[];
}

const SPARK_WIDTH = 320;
const SPARK_HEIGHT = 54;
const SPARK_PAD = 4;

/**
 * One row per drawn series, latest first: the current value and how far it moved since the
 * series' first point, with a sparkline for shape. The full charts below carry every run.
 * Counted sparklines share one scale across the chart, as the panels' axes do not;
 * ratio sparklines use their own series' log range.
 */
const historyRows = computed((): HistoryRow[] => {
    const chart = historyChart.value;
    if (chart === null) return [];
    const format = historyFormat(chart);
    const [start, end] = chartDomain(chart);
    const countedMax = Math.max(0, ...chart.series.flatMap((series) => series.points.map((point) => point.value)));
    const x = (time: number) =>
        end === start ? SPARK_WIDTH / 2 : SPARK_PAD + ((SPARK_WIDTH - 2 * SPARK_PAD) * (time - start)) / (end - start);
    return panels(chart).flatMap((panel) =>
        panel.lines.map((line): HistoryRow => {
            const points = line.segments.flat();
            const first = points[0]!;
            const last = points.at(-1)!;
            const y = (() => {
                if (chart.view === 'ratio') {
                    const logs = points.filter((point) => point.value > 0).map((point) => Math.log2(point.value));
                    const low = Math.min(-1, ...logs);
                    const high = Math.max(1, ...logs);
                    return (value: number) =>
                        SPARK_HEIGHT -
                        SPARK_PAD -
                        ((SPARK_HEIGHT - 2 * SPARK_PAD) * ((value > 0 ? Math.log2(value) : low) - low)) / (high - low);
                }
                const high = countedMax === 0 ? 1 : countedMax;
                return (value: number) => SPARK_HEIGHT - SPARK_PAD - ((SPARK_HEIGHT - 2 * SPARK_PAD) * value) / high;
            })();
            const compared =
                line.segments.length === 1 && points.length > 1 && first.value !== 0
                    ? compareMedians(last.value, first.value, better(chart.metric))
                    : null;
            return {
                key: `${panel.key}:${line.key}`,
                server: line.server,
                title:
                    panel.reference === null ? line.label : `${line.label} over ${serverName(panel.reference.server)}`,
                dashed: line.dashed,
                latest: format(last.value),
                change:
                    compared === null
                        ? null
                        : (() => {
                              const pct = Math.round((100 * (last.value - first.value)) / first.value);
                              return `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`;
                          })(),
                verdict:
                    compared?.verdict === 'ahead'
                        ? 'better'
                        : compared?.verdict === 'behind'
                          ? 'worse'
                          : compared?.verdict === 'same'
                            ? 'same'
                            : null,
                spark: line.segments.map((segment) =>
                    segment.map((point) => `${x(point.time)},${y(point.value)}`).join(' ')
                ),
                marks: line.segments
                    .filter((segment) => segment.length === 1)
                    .map((segment) => ({ x: x(segment[0]!.time), y: y(segment[0]!.value) }))
            };
        })
    );
});

const panelLabel = (chart: HistoryChart, title: string, series: readonly HistorySeries[]) => {
    const format = historyFormat(chart);
    const lines = series.map((line) => {
        const first = line.points[0]!;
        const last = line.points.at(-1)!;
        return `${serverName(line.server)} from ${format(first.value)} on ${runStamp(first.run)} to ${format(last.value)} on ${runStamp(last.run)}`;
    });
    return `${METRIC_TEXT[chart.metric].label}, ${title}: ${lines.join('; ')}`;
};

/**
 * A ratio chart has a panel per pinned server; a counted one a panel per transport, holding
 * JSPrismarine and the server it is compared with. Pumpkin and Bedrock Dedicated Server never share
 * a panel, as they are never compared with each other. Servers the reader hid are left out.
 */
const panels = (chart: HistoryChart): HistoryPanel[] => {
    const visible = (server: ServerId | null) => server === null || shown.value.includes(server);
    if (chart.view === 'ratio') {
        return chart.series
            .filter((series) => visible(series.server) && visible(series.reference))
            .map((series) => {
                const reference = series.reference!;
                return {
                    key: `${series.server}:${reference}`,
                    lines: [chartLine(chart, series)],
                    reference: { server: reference, label: `${serverName(reference)} = 1×` },
                    label: panelLabel(chart, `${serverName(series.server)} over ${serverName(reference)}`, [series])
                };
            });
    }
    const transportOf = (server: ServerId): Transport => results.value?.servers[server]?.transport ?? 'raknet';
    return (['nethernet', 'raknet'] as const).flatMap((transport) => {
        const series = chart.series.filter((line) => transportOf(line.server) === transport && visible(line.server));
        return series.length === 0
            ? []
            : [
                  {
                      key: transport,
                      lines: series.map((line) => chartLine(chart, line)),
                      reference: null,
                      label: panelLabel(chart, `over ${TRANSPORT_NAME[transport]}`, series)
                  }
              ];
    });
};

/** What a ratio chart's line means, in the metric's own terms. */
const ratioCaption = (metric: MetricId) =>
    `JSPrismarine's median divided by the pinned server's in the same run. ${better(metric) === 'higher' ? 'Above' : 'Below'} 1×, JSPrismarine does better.`;
</script>

<template>
    <div v-if="results && summary" class="bench">
        <header class="bench-hero">
            <p class="bench-eyebrow">
                <i></i>Benchmark run <time :datetime="results.startedAt">{{ date }}</time>
                <template v-if="results.environment.ci">
                    on <a :href="results.environment.ci.runUrl">GitHub Actions</a></template
                >
                <span v-if="runAge" class="bench-age">{{ runAge }}</span>
            </p>
            <h1>How JSPrismarine runs next to the others.</h1>
            <p class="bench-lede">
                JSPrismarine, Pumpkin and Bedrock Dedicated Server take turns on the same machine, joined by the same
                Bedrock bots that travel, stand still and play. Each figure is the median of
                {{ rounds(summary.rounds) }}, with every round shown beside it.
            </p>

            <div class="bench-build">
                <section v-if="build" class="bench-build-card" aria-labelledby="bench-build-title">
                    <!-- no-anchor: a card's label in the page's hero -->
                    <h2 id="bench-build-title">Build measured</h2>
                    <p class="bench-version">
                        <template v-if="build.releaseOnly && build.commit">{{ shortSha(build.commit) }}</template>
                        <template v-else>{{ build.version }}</template>
                    </p>
                    <p v-if="build.commit" class="bench-build-note">
                        Built from commit
                        <a :href="`${repository}/commit/${build.commit}`"
                            ><code>{{ shortSha(build.commit) }}</code></a
                        >{{ buildNote }}
                    </p>
                    <p class="bench-build-note">
                        {{
                            jspExecutable
                                ? 'Measured as the executable users download, compiled with Bun.'
                                : 'Measured on Node.js from the repository build.'
                        }}
                    </p>
                </section>
                <section
                    class="bench-build-card bench-state"
                    :class="summary.quiet ? 'is-quiet' : 'is-indicative'"
                    aria-labelledby="bench-state-title"
                >
                    <!-- no-anchor: a card's label in the page's hero -->
                    <h2 id="bench-state-title">
                        <strong>{{ summary.quiet ? 'Quiet run' : 'Indicative run' }}</strong>
                    </h2>
                    <p v-if="summary.quiet">
                        {{ capitalized(quietTest.past) }} at both ends of all {{ rounds(summary.rounds) }}. CPU times
                        still belong to this one machine, so compare servers within the run, not with another run.
                    </p>
                    <p v-else>
                        {{ summary.quietRounds }} of {{ summary.rounds }} rounds passed the quiet test, which asks that
                        {{ quietTest.past }}. Other work on the machine may account for some differences.
                    </p>
                </section>
            </div>

            <dl class="bench-facts">
                <div>
                    <dt>Machine</dt>
                    <dd>
                        {{ results.environment.cpuModel }}, {{ results.environment.logicalCpus }} logical CPUs,
                        {{ memory }}
                    </dd>
                </div>
                <div>
                    <dt>System</dt>
                    <dd>{{ results.environment.os }}, {{ results.environment.arch }}</dd>
                </div>
                <div>
                    <dt>Minecraft</dt>
                    <dd>Bedrock {{ results.protocol.minecraftVersion }}, protocol {{ results.protocol.version }}</dd>
                </div>
            </dl>
            <ul class="bench-legend" aria-label="Servers measured">
                <li v-for="server in servers" :key="server" :class="`is-${server}`">
                    <i aria-hidden="true"></i>
                    <span>{{ serverName(server) }}</span>
                    <code>{{ versionLabel(server) }}</code>
                </li>
            </ul>
        </header>

        <form class="bench-controls" aria-label="What to show" @submit.prevent>
            <fieldset class="bench-control">
                <legend>World</legend>
                <label v-for="entry in scenarios" :key="entry.id" class="bench-pill">
                    <input v-model="scenario" type="radio" name="bench-world" :value="entry.id" />
                    <span
                        >{{ SCENARIO_TITLE[entry.id] }} <small>{{ players(entry.bots) }}</small></span
                    >
                </label>
            </fieldset>
            <fieldset class="bench-control">
                <legend>Figures</legend>
                <label class="bench-pill">
                    <input v-model="group" type="radio" name="bench-group" value="all" />
                    <span>All</span>
                </label>
                <label v-for="id in GROUP_ORDER" :key="id" class="bench-pill">
                    <input v-model="group" type="radio" name="bench-group" :value="id" />
                    <span>{{ GROUPS[id].title }}</span>
                </label>
            </fieldset>
            <fieldset class="bench-control">
                <legend>Servers</legend>
                <label v-for="server in servers" :key="server" class="bench-pill is-check" :class="`is-${server}`">
                    <input
                        type="checkbox"
                        :checked="!hidden.includes(server)"
                        :disabled="shown.length === 1 && !hidden.includes(server)"
                        @change="toggleServer(server)"
                    />
                    <span><i aria-hidden="true"></i>{{ shortName(server) }}</span>
                </label>
            </fieldset>
            <fieldset class="bench-control">
                <legend>View</legend>
                <label class="bench-pill">
                    <input v-model="view" type="radio" name="bench-view" value="cards" />
                    <span>Bars</span>
                </label>
                <label class="bench-pill">
                    <input v-model="view" type="radio" name="bench-view" value="table" />
                    <span>Table</span>
                </label>
            </fieldset>
        </form>

        <p v-if="scenarioInfo" class="bench-world">
            <strong>{{ SCENARIO_TITLE[scenarioInfo.id] }}.</strong>
            {{ players(scenarioInfo.bots) }} with view distance {{ scenarioInfo.viewDistance }}. Each is teleported
            {{ scenarioInfo.steps }} times, {{ scenarioInfo.stepBlocks }} blocks a step, then stands still for
            {{ scenarioInfo.idleMs / 1000 }} seconds<template v-if="scenarioInfo.playMs"
                >, then plays for {{ scenarioInfo.playMs / 1000 }} seconds: it walks at a player's pace, looks around
                and breaks the block underfoot every two seconds</template
            >.
            <template v-if="scenarioInfo.id === 'terrain'">
                Each server generates its own default terrain: Bedrock Dedicated Server makes Bedrock Edition terrain,
                and JSPrismarine and Pumpkin make Java Edition terrain, so the work differs as it does for real players.
            </template>
            <template v-else>
                Flat ground leaves terrain generation out, so this world shows what players cost a server.
            </template>
        </p>

        <section v-if="scorecard.server && scorecard.baseline" class="bench-score" aria-labelledby="head-to-head">
            <header class="bench-score-head">
                <h2 id="head-to-head" class="bench-score-title">
                    Head to head
                    <HeadingAnchor id="head-to-head" title="Head to head" />
                </h2>
                <label class="bench-select">
                    <span>JSPrismarine against</span>
                    <span class="bench-select-box">
                        <select v-model="rivalChoice">
                            <option v-for="server in rivals" :key="server" :value="server">
                                {{ serverName(server) }}
                            </option>
                        </select>
                    </span>
                </label>
            </header>
            <p class="bench-score-note">
                {{ serverName(scorecard.baseline) }} against {{ serverName(scorecard.server) }} in the
                {{ SCENARIO_TITLE[scenario].toLowerCase() }}, on the figures in view. Within {{ evenBand }} counts as
                even.
            </p>
            <div class="bench-score-grid">
                <section
                    v-for="column in ['ahead', 'same', 'behind'] as const"
                    :key="column"
                    class="bench-score-col"
                    :class="`is-${column}`"
                >
                    <h3>
                        <span class="bench-score-count">{{ scorecard[column].length }}</span>
                        {{
                            column === 'ahead'
                                ? 'JSPrismarine does better'
                                : column === 'same'
                                  ? 'About even'
                                  : 'JSPrismarine does worse'
                        }}
                    </h3>
                    <ul v-if="scorecard[column].length">
                        <li v-for="entry in scorecard[column]" :key="entry.metric">
                            <a :href="`#metric-${entry.metric}`">{{ METRIC_TEXT[entry.metric].label }}</a>
                            <span>{{ entry.text }}</span>
                        </li>
                    </ul>
                    <p v-else class="bench-score-empty">None of the figures in view.</p>
                </section>
            </div>
        </section>

        <template v-if="view === 'cards'">
            <section
                v-for="section in sections"
                :key="section.id"
                class="bench-group"
                :aria-labelledby="slug(GROUPS[section.id].title)"
            >
                <h2 :id="slug(GROUPS[section.id].title)" class="bench-title">
                    {{ GROUPS[section.id].title }}
                    <HeadingAnchor :id="slug(GROUPS[section.id].title)" :title="GROUPS[section.id].title" />
                </h2>
                <p class="bench-intro">{{ GROUPS[section.id].intro }}</p>
                <div class="bench-grid">
                    <article
                        v-for="metric in section.metrics"
                        :id="`metric-${metric}`"
                        :key="metric"
                        class="bench-metric"
                    >
                        <header>
                            <h3>{{ METRIC_TEXT[metric].label }}</h3>
                            <p class="bench-question">{{ METRIC_TEXT[metric].question }}</p>
                            <p class="bench-tags">
                                <span :class="`kind-${kind(metric)}`">{{ KIND_LABEL[kind(metric)] }}</span>
                                <span>{{ BETTER_LABEL[better(metric)] }}</span>
                            </p>
                        </header>
                        <ul class="bench-lanes">
                            <li
                                v-for="server in shown"
                                :key="server"
                                :class="[`is-${server}`, { 'is-leader': leader(metric) === server }]"
                            >
                                <span class="lane-name">{{ serverName(server) }}</span>
                                <template v-if="measured(scenario, server, metric)">
                                    <span class="lane-value">
                                        <b v-if="leader(metric) === server" class="lane-best">Best</b>
                                        {{ FORMAT[metric](measured(scenario, server, metric)!.median!) }}
                                    </span>
                                    <span
                                        class="lane-track"
                                        role="img"
                                        :aria-label="laneLabel(server, metric, measured(scenario, server, metric)!)"
                                    >
                                        <span
                                            class="lane-bar"
                                            :style="{
                                                width: share(
                                                    measured(scenario, server, metric)!.median!,
                                                    scaleMax(metric)
                                                )
                                            }"
                                        ></span>
                                        <i
                                            v-for="(value, index) in measured(scenario, server, metric)!.values"
                                            :key="index"
                                            class="lane-round"
                                            :style="{ left: share(value, scaleMax(metric)) }"
                                        ></i>
                                    </span>
                                    <small v-if="comparisonText(metric, server)" class="lane-compare">{{
                                        comparisonText(metric, server)
                                    }}</small>
                                </template>
                                <span v-else class="lane-empty">
                                    Not measured<template v-if="cell(scenario, server)?.failures.length"
                                        >: {{ cell(scenario, server)!.failures[0] }}</template
                                    >
                                </span>
                            </li>
                        </ul>
                        <p class="bench-explain">{{ METRIC_TEXT[metric].explain }}</p>
                    </article>
                </div>
            </section>
            <p class="bench-key">
                The bar is the median; each tick on it is one round. <b class="lane-best">Best</b> marks a server ahead
                of the next by {{ evenBand }} or more.
            </p>
        </template>

        <section v-else class="bench-group" aria-labelledby="every-figure">
            <h2 id="every-figure" class="bench-title">
                Every figure
                <HeadingAnchor id="every-figure" title="Every figure" />
            </h2>
            <p class="bench-intro">
                Medians, with the lowest and highest round under each. <b class="lane-best">Best</b> marks a server
                ahead of the next by {{ evenBand }} or more.
            </p>
            <div class="bench-table-scroll">
                <table class="bench-table">
                    <thead>
                        <tr>
                            <th scope="col">Figure</th>
                            <th v-for="server in shown" :key="server" scope="col" :class="`is-${server}`">
                                <span class="lane-name">{{ shortName(server) }}</span>
                                <small v-if="isJsp(server) && !bothJsp">{{
                                    TRANSPORT_NAME[results.servers[server]!.transport]
                                }}</small>
                            </th>
                        </tr>
                    </thead>
                    <template v-for="section in sections" :key="section.id">
                        <tbody>
                            <tr class="bench-table-group">
                                <th :colspan="shown.length + 1" scope="colgroup">{{ GROUPS[section.id].title }}</th>
                            </tr>
                            <tr v-for="metric in section.metrics" :id="`metric-${metric}`" :key="metric">
                                <th scope="row">
                                    {{ METRIC_TEXT[metric].label }}
                                    <small
                                        >{{ KIND_LABEL[kind(metric)] }},
                                        {{ BETTER_LABEL[better(metric)].toLowerCase() }}</small
                                    >
                                </th>
                                <td
                                    v-for="server in shown"
                                    :key="server"
                                    :data-label="shortName(server)"
                                    :class="{ 'is-leader': leader(metric) === server }"
                                >
                                    <template v-if="measured(scenario, server, metric)">
                                        <strong>{{
                                            FORMAT[metric](measured(scenario, server, metric)!.median!)
                                        }}</strong>
                                        <b v-if="leader(metric) === server" class="lane-best">Best</b>
                                        <small
                                            >{{ FORMAT[metric](measured(scenario, server, metric)!.min!) }}
                                            to
                                            {{ FORMAT[metric](measured(scenario, server, metric)!.max!) }}</small
                                        >
                                    </template>
                                    <template v-else>–</template>
                                </td>
                            </tr>
                        </tbody>
                    </template>
                </table>
            </div>
        </section>

        <aside class="bench-export" aria-label="Download the figures">
            <BrandButton variant="secondary" @click="downloadView">Download this view as CSV</BrandButton>
            <p>
                {{ viewRows.length }} rows: the {{ SCENARIO_TITLE[scenario].toLowerCase() }} with the servers and
                figures chosen above. Every figure is in
                <a :href="withBase(BENCHMARK_FILES.csv)" download><code>benchmarks.csv</code></a
                >, and <a :href="withBase(BENCHMARK_FILES.json)"><code>benchmarks.json</code></a> adds what each figure
                measures, its unit and the history.
            </p>
        </aside>

        <section v-if="history" class="bench-history" aria-labelledby="history">
            <h2 id="history" class="bench-title">
                History
                <HeadingAnchor id="history" title="History" />
            </h2>
            <p class="bench-intro">
                One point for each change to the servers or the harness, from runs whose rounds were all quiet. Pick a
                figure; the chart follows the world and servers chosen above. The rows give each series' latest value
                and the change since its first point. Point at a mark to see its run and commit.
            </p>
            <p class="bench-intro">
                GitHub gives each run whatever runner is free, so a CPU time from one run does not compare with
                another's. The history divides JSPrismarine's CPU figures by those of the pinned server it ran beside on
                the same machine, which cancels the machine's speed. A break in a line is a new pinned version, and a
                yellow rule is a change of CPU on a CPU chart. Memory and bytes are the same on any machine, so they are
                drawn as measured, and wall clock times are left out.
            </p>
            <template v-if="drawn.length >= 2">
                <article v-if="historyChart" class="bench-metric hist-card">
                    <header class="hist-head">
                        <label class="bench-select is-dark">
                            <span>Figure</span>
                            <span class="bench-select-box">
                                <select v-model="historyChoice">
                                    <option v-for="chart in historyCharts" :key="chart.metric" :value="chart.metric">
                                        {{ METRIC_TEXT[chart.metric].label }}
                                    </option>
                                </select>
                            </span>
                        </label>
                        <p class="bench-tags">
                            <span>{{ historyChart.view === 'ratio' ? 'Against a pinned server' : 'Counted' }}</span>
                            <span>{{ BETTER_LABEL[better(historyChart.metric)] }}</span>
                        </p>
                    </header>
                    <section v-if="historyRows.length" class="hist-rows" aria-label="Latest values">
                        <ul>
                            <li v-for="row in historyRows" :key="row.key" class="hist-row" :class="`is-${row.server}`">
                                <span class="lane-name hist-row-name">{{ row.title }}</span>
                                <svg
                                    class="hist-spark"
                                    viewBox="0 0 320 54"
                                    preserveAspectRatio="none"
                                    aria-hidden="true"
                                >
                                    <polyline
                                        v-for="(points, index) in row.spark"
                                        :key="index"
                                        :points="points"
                                        :class="{ 'is-dashed': row.dashed }"
                                    />
                                    <circle
                                        v-for="(mark, index) in row.marks"
                                        :key="`mark-${index}`"
                                        :cx="mark.x"
                                        :cy="mark.y"
                                        r="4"
                                    />
                                </svg>
                                <span class="hist-row-latest">{{ row.latest }}</span>
                                <span
                                    v-if="row.change"
                                    class="change-chip hist-row-change"
                                    :class="`is-${row.verdict ?? 'same'}`"
                                    >{{ `${row.change}${row.verdict ? ` ${VERDICT_LABEL[row.verdict]}` : ''}` }}</span
                                >
                            </li>
                        </ul>
                    </section>
                    <p v-if="historyRows.length" class="hist-full">Full history below.</p>
                    <div v-if="panels(historyChart).length" class="hist-panels">
                        <div v-for="panel in panels(historyChart)" :key="panel.key" class="hist-panel">
                            <HistoryLineChart
                                :lines="panel.lines"
                                :scale="historyChart.view === 'ratio' ? 'log' : 'linear'"
                                :domain="chartDomain(historyChart)"
                                :rules="historyChart.view === 'ratio' ? cpuRules : []"
                                :reference="panel.reference"
                                :format="historyFormat(historyChart)"
                                :label="panel.label"
                            />
                        </div>
                    </div>
                    <p v-else class="lane-empty">Show JSPrismarine and a pinned server to draw this chart.</p>
                    <p class="bench-explain">
                        {{
                            historyChart.view === 'ratio'
                                ? ratioCaption(historyChart.metric)
                                : METRIC_TEXT[historyChart.metric].explain
                        }}
                    </p>
                </article>
                <p v-else class="hist-start">
                    <strong>No history for these figures.</strong>
                    Wall clock figures and the chunk counts have no trend to draw. Choose Hosting or All to see one.
                </p>
            </template>
            <p v-else class="hist-start">
                <strong>The history starts with this run.</strong>
                {{
                    drawn.length === 1
                        ? 'The charts appear here once a change is measured on a quiet runner.'
                        : 'No run has been quiet yet. The charts appear once two quiet runs have measured different code.'
                }}
            </p>
            <section v-if="comparableRuns.length >= 2" class="hist-compare" aria-labelledby="compare-runs">
                <header class="hist-compare-head">
                    <h3 id="compare-runs">Compare two runs</h3>
                    <div class="hist-compare-pick">
                        <label class="bench-select">
                            <span>From</span>
                            <span class="bench-select-box">
                                <select v-model="fromChoice">
                                    <option v-for="run in comparableRuns" :key="run" :value="run">
                                        {{ runOption(run) }}
                                    </option>
                                </select>
                            </span>
                        </label>
                        <label class="bench-select">
                            <span>To</span>
                            <span class="bench-select-box">
                                <select v-model="toChoice">
                                    <option v-for="run in comparableRuns" :key="run" :value="run">
                                        {{ runOption(run) }}
                                    </option>
                                </select>
                            </span>
                        </label>
                    </div>
                </header>
                <p class="bench-intro">
                    JSPrismarine in the {{ SCENARIO_TITLE[scenario].toLowerCase() }}, on the figures chosen above.
                    Memory and bytes are counted, so they compare between runs as measured. CPU compares as
                    JSPrismarine's figure over the pinned server's that ran beside it on the same machine.
                </p>
                <p v-if="fromRun === toRun" class="bench-intro">Pick two different runs to see what changed.</p>
                <div v-else-if="comparedChanges.length" class="bench-table-scroll">
                    <table class="bench-table hist-compare-table">
                        <thead>
                            <tr>
                                <th scope="col">Figure</th>
                                <th scope="col">From</th>
                                <th scope="col">To</th>
                                <th scope="col">Change</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="row in comparedChanges" :key="row.key">
                                <th scope="row">
                                    {{ row.label }}
                                    <small>{{ BETTER_LABEL[better(row.metric)] }}</small>
                                </th>
                                <td data-label="From">
                                    <strong>{{ row.from ?? '–' }}</strong>
                                </td>
                                <td data-label="To">
                                    <strong>{{ row.to ?? '–' }}</strong>
                                </td>
                                <td data-label="Change">
                                    <strong>{{ row.change ?? '–' }}</strong>
                                    <b v-if="row.verdict" class="change-chip" :class="`is-${row.verdict}`">{{
                                        VERDICT_LABEL[row.verdict]
                                    }}</b>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <p v-if="fromRun !== toRun && unmeasuredChanges > 0" class="bench-intro">
                    {{ unmeasuredChanges }} figure{{ unmeasuredChanges === 1 ? '' : 's' }} in view
                    {{ unmeasuredChanges === 1 ? 'was' : 'were' }} not measured in both runs, so
                    {{ unmeasuredChanges === 1 ? 'it is' : 'they are' }} left out.
                </p>
                <p v-if="fromRun !== toRun && comparedChanges.length === 0" class="bench-intro">
                    The two runs share no counted or CPU figure for these choices. Show JSPrismarine, or choose Hosting
                    or All.
                </p>
            </section>

            <details class="bench-runs" :open="drawn.length < 2">
                <summary>Every change measured</summary>
                <div class="bench-table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Started</th>
                                <th scope="col">JSPrismarine</th>
                                <th scope="col">Commit</th>
                                <th scope="col">Runner CPU</th>
                                <th scope="col">Pumpkin</th>
                                <th scope="col">Bedrock Dedicated Server</th>
                                <th scope="col">Quiet rounds</th>
                                <th scope="col">On the charts</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="run in [...history.runs].reverse()" :key="run.file">
                                <td>
                                    <a v-if="run.runUrl" :href="run.runUrl">{{ startStamp(run.startedAt) }}</a>
                                    <template v-else>{{ startStamp(run.startedAt) }}</template>
                                </td>
                                <td>
                                    <code>{{ historyBuild(run) }}</code>
                                </td>
                                <td>
                                    <a v-if="run.commit" :href="`${repository}/commit/${run.commit}`"
                                        ><code>{{ shortSha(run.commit) }}</code></a
                                    ><template v-else>–</template>
                                    <small v-if="run.dirty" class="bench-scope">with uncommitted changes</small>
                                </td>
                                <td>
                                    {{ run.cpuModel }}
                                    <small v-if="run.cpuChanged" class="bench-scope">Changed</small>
                                </td>
                                <td>{{ run.versions.pumpkin ?? '–' }}</td>
                                <td>{{ run.versions.bds ?? '–' }}</td>
                                <td>{{ run.quietRounds }} of {{ run.rounds }}</td>
                                <td>
                                    {{ run.quiet ? 'Yes' : 'No, not quiet' }}
                                    <small v-if="run.repeats > 0" class="bench-scope"
                                        >Measured again {{ run.repeats }} time{{ run.repeats === 1 ? '' : 's' }} with no
                                        change</small
                                    >
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>
        </section>

        <section class="bench-prose" aria-labelledby="how-it-was-measured">
            <h2 id="how-it-was-measured" class="bench-title">
                How it was measured
                <HeadingAnchor id="how-it-was-measured" title="How it was measured" />
            </h2>
            <p>
                Each round runs every server once per world, one at a time. The order rotates from round to round, so no
                server always runs first or last, and load on the machine falls on all three alike. Before each run the
                harness waits up to {{ results.harness.cooldownMaxMs / 1000 }} seconds until {{ quietTest.present
                }}<template v-if="results.quietBusyLimit !== undefined"
                    >, reading what the CPUs did over {{ (results.harness.busyWindowMs ?? 0) / 1000 }} seconds rather
                    than the one minute load, which takes minutes to decay after a server stops</template
                >, and it records the one minute load before and after every run.
            </p>
            <p>
                A run starts the server from an empty data directory and waits for the line that says it listens. The
                bots then join one at a time, each asking for view distance
                {{ results.scenarios[0]?.viewDistance }}. Once their first views arrive the server's console teleports
                them all to the origin, and from there along a heading of their own, one step at a time. After every
                step the harness waits until no terrain has arrived for
                {{ results.harness.settleQuietMs / 1000 }} seconds. The bots then stand still for the idle
                phase<template v-if="playMs"
                    >, and play for {{ playMs / 1000 }} seconds: each walks a random path at a player's pace from where
                    its last step left it, so every bot streams terrain and ticks an area of the world of its own, turns
                    its head now and then, and breaks the block underfoot every two seconds. The console then stops the
                    server</template
                ><template v-else>, and the console stops the server</template>. Memory is sampled every
                {{ results.harness.memorySampleMs }} ms throughout.
            </p>
            <p>
                The bots are JSPrismarine's own client, the same for all three servers. They speak Bedrock
                {{ results.protocol.minecraftVersion }}, send one input every tick as a retail client does, and ask for
                sub chunks when a server streams terrain on request. They never turn on the client blob cache, so every
                server sends full terrain. The harness reads the CPU time of the server's whole process tree, including
                JSPrismarine's world generation process, and counts the chunks and bytes the bots receive.
            </p>
            <p>
                Counted figures and memory come out the same on any machine. CPU time moves a little from run to run and
                more from machine to machine. Wall clock times move with everything else running on the machine, so read
                them as a comparison within this run.
            </p>

            <details class="bench-more">
                <summary>What this comparison leaves out</summary>
                <ul>
                    <li>
                        Pumpkin is first a Java Edition server, and
                        <a href="https://github.com/Pumpkin-MC/Pumpkin#features">its README</a> lists Bedrock support as
                        a work in progress. This measures it serving Bedrock clients only, which is the one thing all
                        three servers do.
                    </li>
                    <li>
                        No one transport reaches all three servers. Pumpkin accepts Bedrock clients over NetherNet
                        alone. Bedrock Dedicated Server 1.26.70 removed <code>transport</code> and runs NetherNet alone
                        too. JSPrismarine listens on both, so the harness can run it once over each transport; CI
                        measures the NetherNet run, which is the one the page compares with Pumpkin and Bedrock
                        Dedicated Server.
                    </li>
                    <li>
                        Tick times are missing. JSPrismarine reports each tick's duration and the other two do not, so
                        the page shows no tick figure for any server rather than one for JSPrismarine alone.
                    </li>
                    <li>
                        The bots are not game clients. They render nothing and have no physics: a walking bot keeps the
                        height its last step left it at and walks through what is in its way, which a server may
                        correct. They break blocks but never place them, play in creative mode, so nothing attacks them,
                        and send no chat or commands. Mobs spawn as each server's defaults allow. A world with redstone,
                        farms and players building costs every server more than this one.
                    </li>
                    <li v-if="jspExecutable">
                        JSPrismarine runs as the Bun executable the nightly ships, compiled from the measured commit, so
                        it is what a user runs. Pumpkin runs as its published release build, and Bedrock Dedicated
                        Server as Mojang ships it.
                    </li>
                    <li v-else>
                        JSPrismarine runs from this repository's build on Node.js, as <code>pnpm start</code> runs it,
                        not as the prebuilt executable. Pumpkin runs as its published release build, and Bedrock
                        Dedicated Server as Mojang ships it.
                    </li>
                    <li>
                        The machine is a shared cloud runner. Another day's runner may be a different CPU, so compare
                        CPU and wall clock figures within one results file, not across files.
                    </li>
                </ul>
            </details>

            <details class="bench-more">
                <summary>Settings each server ran with</summary>
                <p>
                    Every server ran with its shipped defaults apart from the settings below, each with the reason it
                    was changed.
                </p>
                <div v-for="server in servers" :key="server" class="bench-server">
                    <h3>{{ serverName(server) }} {{ versionLabel(server) }}</h3>
                    <p class="bench-source">{{ results.servers[server]?.source }}</p>
                    <pre class="bench-command"><code>{{ results.servers[server]?.command }}</code></pre>
                    <div class="bench-table-scroll">
                        <table class="bench-settings">
                            <thead>
                                <tr>
                                    <th scope="col">Setting</th>
                                    <th scope="col">Value</th>
                                    <th scope="col">Default</th>
                                    <th scope="col">Why</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="setting in results.servers[server]?.settings ?? []"
                                    :key="`${setting.key}=${setting.value}`"
                                >
                                    <td data-label="Setting">
                                        <code>{{ setting.key }}</code>
                                    </td>
                                    <td data-label="Value">
                                        <code>{{ setting.value }}</code>
                                        <small v-if="scenariosNote(setting.scenarios)" class="bench-scope">{{
                                            scenariosNote(setting.scenarios)
                                        }}</small>
                                    </td>
                                    <td data-label="Default">
                                        <code>{{ setting.default }}</code>
                                    </td>
                                    <td data-label="Why">{{ setting.reason }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </details>

            <details class="bench-more">
                <summary>Raw data and every run</summary>
                <p>
                    Every run's measurements, the load beside each, and the commands are in
                    <a :href="fileUrl"
                        ><code>{{ props.data?.file }}</code></a
                    >. The harness is
                    <a :href="`${repository}/tree/master/tools/server-benchmark`"><code>tools/server-benchmark</code></a
                    >. The figures, ready for a spreadsheet or a script, are
                    <a :href="withBase(BENCHMARK_FILES.csv)" download><code>benchmarks.csv</code></a> and
                    <a :href="withBase(BENCHMARK_FILES.json)"><code>benchmarks.json</code></a
                    >. This file came from:
                </p>
                <pre class="bench-command"><code>{{ results.command }}</code></pre>
                <div class="bench-table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Round</th>
                                <th scope="col">World</th>
                                <th scope="col">Server</th>
                                <th scope="col">Load before</th>
                                <th scope="col">Load after</th>
                                <th scope="col">Travel CPU s</th>
                                <th scope="col">Travel chunks</th>
                                <template v-if="playMs">
                                    <th scope="col">Play CPU s</th>
                                    <th scope="col">What the bots did while playing</th>
                                </template>
                                <th scope="col">Result</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="run in runsByRound" :key="`${run.round}-${run.scenario}-${run.server}`">
                                <td>{{ run.round + 1 }}</td>
                                <td>{{ SCENARIO_TITLE[run.scenario] }}</td>
                                <td>{{ serverName(run.server) }}</td>
                                <td>{{ load(run.load.before) }}</td>
                                <td>{{ load(run.load.after) }}</td>
                                <td>{{ seconds(run.phases?.travel.cpuMs) }}</td>
                                <td>{{ run.phases ? number(0).format(run.phases.travel.columns) : '–' }}</td>
                                <template v-if="playMs">
                                    <td>{{ seconds(run.phases?.play?.cpuMs) }}</td>
                                    <td>{{ playActions(run) }}</td>
                                </template>
                                <td>{{ runResult(run) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    </div>
    <p v-else class="bench-message">No benchmark results yet. Run <code>pnpm run bench:servers</code> to make some.</p>
</template>

<style scoped>
.bench {
    --bench-jsprismarine: var(--jsp-accent);
    --bench-pumpkin: var(--jsp-cream);
    --bench-bds: var(--jsp-mint);
    /* The control bar is ink on the light page and deep on the dark one, so it never merges with it. */
    --bench-bar: var(--jsp-ink);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--jsp-gap);
    color: var(--vp-c-text-1);
}

html.dark .bench {
    --bench-bar: var(--jsp-deep);
}

.bench-message {
    padding: 4rem 16px;
    color: var(--vp-c-text-2);
    text-align: center;
}

/* Hero: a forest panel, as on the parity tracker. */
.bench-hero {
    display: grid;
    gap: 20px;
    padding: clamp(16px, 3vw, 32px);
    color: var(--jsp-cream);
    background: var(--jsp-forest);
    border-radius: var(--jsp-radius-panel);
}

.bench-eyebrow {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin: 0;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
}

.bench-eyebrow i {
    width: 10px;
    height: 10px;
    margin-right: 4px;
    background: var(--jsp-signal);
}

.bench-eyebrow a {
    color: inherit;
}

/* The age is a reading-time note, not part of the run's label: sentence case on the deep surface
   of the cards below, at the label's weight stepped down, so the date and its source stay the
   facts and the age only says how fresh they are. */
.bench-age {
    padding: 2px var(--jsp-gap);
    font-weight: 400;
    color: var(--jsp-mint);
    text-transform: none;
    letter-spacing: 0;
    white-space: nowrap;
    background: var(--jsp-deep);
    border-radius: var(--jsp-radius-pill);
}

.bench-hero h1 {
    max-width: 16ch;
    margin: 0;
    font-size: clamp(40px, 7vw, 80px);
    font-weight: 800;
    line-height: 0.92;
    letter-spacing: -0.055em;
    color: var(--jsp-cream);
}

.bench-lede {
    max-width: 62ch;
    margin: 0;
    font-size: 17px;
    line-height: 1.5;
    color: var(--jsp-mint);
}

.bench-build {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: var(--jsp-gap);
}

.bench-build-card {
    display: grid;
    gap: 8px;
    align-content: start;
    padding: 16px 18px;
    background: var(--jsp-deep);
    border-radius: var(--jsp-radius-control);
}

.bench-build-card h2 {
    padding: 0;
    margin: 0;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    border: 0;
}

.bench-build-card p {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: var(--jsp-mint);
}

/* The version is the page's one display figure with dots in it, so its tracking opens. */
.bench-build-card .bench-version {
    font: 800 clamp(24px, 4vw, 36px) / 1.05 var(--vp-font-family-mono);
    color: var(--jsp-accent);
    letter-spacing: -0.03em;
    overflow-wrap: anywhere;
}

.bench-build-card a {
    color: var(--jsp-cream);
}

.bench-build-card code {
    color: inherit;
    background: none;
}

/* The quiet or indicative label leads, since it says how far to trust everything under it. */
.bench-state strong {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 99px;
}

.is-indicative strong {
    color: var(--jsp-ink);
    background: var(--jsp-warning);
}

.is-quiet strong {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
}

.bench-facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--jsp-gap);
    margin: 0;
}

.bench-facts div {
    padding: 12px 14px;
    border: 1px solid var(--jsp-track);
    border-radius: var(--jsp-radius-control);
}

.bench-facts dt {
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
}

.bench-facts dd {
    margin: 4px 0 0;
    font-size: 14px;
    color: var(--jsp-cream);
}

.bench-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    padding: 0;
    margin: 0;
    list-style: none;
}

.bench-legend li {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    align-items: center;
    margin: 0;
    font-size: 15px;
    font-weight: 700;
}

.bench-legend code {
    font-size: var(--jsp-label-size);
    font-weight: 400;
    color: var(--jsp-mint);
    background: none;
}

/* Servers differ by shape as well as color: a circle, a square and a diamond. */
.bench-legend i,
.bench-pill i,
.lane-round,
.lane-name::before {
    display: inline-block;
    flex: none;
    width: 10px;
    height: 10px;
    background: var(--bench-color);
}

/* Through `:deep`, so the history charts' marks and lines take the same colors. */
.bench :deep(.is-jsprismarine-nethernet),
.bench :deep(.is-jsprismarine-raknet) {
    --bench-color: var(--bench-jsprismarine);
}

.bench :deep(.is-pumpkin) {
    --bench-color: var(--bench-pumpkin);
}

.bench :deep(.is-bds) {
    --bench-color: var(--bench-bds);
}

.is-jsprismarine-nethernet :is(i, .lane-round),
.is-jsprismarine-nethernet .lane-name::before,
.is-jsprismarine-raknet :is(i, .lane-round),
.is-jsprismarine-raknet .lane-name::before {
    border-radius: 50%;
}

/* JSPrismarine over RakNet is a ring, so its two runs differ by shape as the servers do. */
.is-jsprismarine-raknet :is(i, .lane-round),
.is-jsprismarine-raknet .lane-name::before {
    background: transparent;
    box-shadow: inset 0 0 0 2.5px var(--bench-color);
}

.is-bds :is(i, .lane-round),
.is-bds .lane-name::before {
    transform: rotate(45deg) scale(0.85);
}

/* Controls: one bar of filter pills, kept in view on wide screens while the figures scroll. */
.bench-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 28px;
    align-items: flex-start;
    padding: 14px 18px;
    color: var(--jsp-cream);
    background: var(--bench-bar);
    border-radius: var(--jsp-radius-panel);
}

@media (min-width: 960px) {
    .bench-controls {
        position: sticky;
        top: calc(var(--vp-nav-height) + 8px);
        z-index: 5;
    }
}

.bench-control {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    min-width: 0;
    padding: 0;
    margin: 0;
    border: 0;
}

.bench-control legend {
    float: left;
    margin-right: 4px;
    font: var(--jsp-label-size) / 36px var(--vp-font-family-mono);
    color: var(--jsp-mint);
    text-transform: uppercase;
    letter-spacing: 0.08em;
}

.bench-pill {
    position: relative;
    display: inline-flex;
}

/* The native input stays in place, unseen, so the arrow keys and the focus ring work as usual. */
.bench-pill input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    cursor: pointer;
    opacity: 0;
}

.bench-pill span {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    min-height: 36px;
    padding: 0 14px;
    font: 600 14px / 1 var(--vp-font-family-base);
    color: var(--jsp-cream);
    white-space: nowrap;
    border: 2px solid color-mix(in srgb, var(--jsp-mint) 55%, var(--jsp-deep));
    border-radius: 999px;
}

.bench-pill small {
    font: var(--jsp-label-size) / 1 var(--vp-font-family-mono);
    color: inherit;
}

.bench-pill:hover span {
    border-color: var(--jsp-mint);
}

.bench-pill input:checked + span {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
    border-color: var(--jsp-accent);
}

/* On the accent fill a server's mark turns deep, keeping its shape, so it reads on any server. */
.bench-pill.is-check input:checked + span {
    --bench-color: var(--jsp-deep);
}

.bench-pill input:disabled {
    cursor: not-allowed;
}

.bench-pill input:focus-visible + span {
    outline: 2px solid var(--jsp-signal);
    outline-offset: 2px;
    box-shadow: 0 0 0 2px var(--jsp-ink);
}

.bench-world {
    max-width: 80ch;
    margin: 6px 0 0;
    font-size: 15px;
    line-height: 1.6;
    color: var(--vp-c-text-2);
}

.bench-world strong {
    color: var(--vp-c-text-1);
}

/* Head to head: three tiles counting where JSPrismarine does better, even and worse. */
.bench-score {
    display: grid;
    gap: 12px;
    margin-top: 18px;
}

.bench-score-head {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 20px;
    align-items: end;
    justify-content: space-between;
}

.bench-score-title {
    padding: 0;
    margin: 0;
    font-size: clamp(28px, 4vw, 40px);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.04em;
    border: 0;
}

.bench-score-title::before {
    display: block;
    width: 48px;
    height: 6px;
    margin-bottom: 14px;
    content: '';
    background: var(--jsp-state);
}

.bench-select {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    font-size: 15px;
    font-weight: 600;
}

.bench-select-box {
    position: relative;
    display: inline-flex;
}

/* A chevron drawn in the text color, so it follows the theme and the surface. */
.bench-select-box::after {
    position: absolute;
    top: 50%;
    right: 16px;
    width: 8px;
    height: 8px;
    pointer-events: none;
    content: '';
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: translateY(-70%) rotate(45deg);
}

.bench-select select {
    min-height: var(--jsp-target);
    padding: 0 40px 0 14px;
    font: 700 var(--jsp-input-size) var(--vp-font-family-base);
    color: var(--vp-c-text-1);
    cursor: pointer;
    background: var(--vp-c-bg);
    border: 2px solid var(--vp-c-text-1);
    border-radius: var(--jsp-radius-control);
    appearance: none;
}

.bench-select select:hover {
    background: var(--vp-c-bg-soft);
}

.bench-select.is-dark {
    color: var(--jsp-mint);
}

.bench-select.is-dark .bench-select-box {
    color: var(--jsp-cream);
}

.bench-select.is-dark select {
    color: var(--jsp-cream);
    background: var(--jsp-deep);
    border-color: var(--jsp-mint);
}

.bench-score-note {
    max-width: 72ch;
    margin: 0;
    color: var(--vp-c-text-2);
}

.bench-score-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--jsp-gap);
    align-items: start;
}

.bench-score-col {
    display: grid;
    gap: 12px;
    align-content: start;
    padding: 18px;
    border-radius: var(--jsp-radius-panel);
}

.bench-score-col.is-ahead {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
}

.bench-score-col.is-same {
    color: var(--jsp-cream);
    background: var(--jsp-forest);
}

/* The section's one solid signal block, for what JSPrismarine has left to do. */
.bench-score-col.is-behind {
    color: var(--jsp-ink);
    background: var(--jsp-signal);
}

.bench-score-col h3 {
    display: grid;
    gap: 4px;
    margin: 0;
    font-size: 17px;
    font-weight: 800;
    line-height: 1.2;
    color: inherit;
}

.bench-score-count {
    font-size: clamp(48px, 7vw, 72px);
    line-height: 0.9;
    letter-spacing: -0.05em;
}

.bench-score-col ul {
    display: grid;
    gap: 10px;
    padding: 0;
    margin: 0;
    list-style: none;
}

.bench-score-col li {
    display: grid;
    gap: 2px;
    margin: 0;
    font-size: 14px;
    line-height: 1.35;
}

.bench-score-col li a {
    font-weight: 700;
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
}

.bench-score-col li span {
    font: var(--jsp-label-size) / 1.4 var(--vp-font-family-mono);
    font-variant-numeric: tabular-nums;
}

.bench-score-empty {
    margin: 0;
    font-size: 14px;
}

.bench-title {
    padding-top: 0;
    margin: 40px 0 0;
    border-top: 0;
}

.bench-title::before {
    display: block;
    width: 48px;
    height: 6px;
    margin-bottom: 14px;
    content: '';
    background: var(--jsp-state);
}

.bench-group,
.bench-history {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--jsp-gap);
}

.bench-intro {
    max-width: 72ch;
    margin: 0 0 6px;
    color: var(--vp-c-text-2);
}

.bench-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
    gap: var(--jsp-gap);
}

/* Each metric is a forest card in both themes, so the server colors keep one surface to read on. */
.bench-metric {
    display: grid;
    gap: 14px;
    align-content: start;
    padding: 18px;
    color: var(--jsp-cream);
    scroll-margin-top: calc(var(--vp-nav-height) + 120px);
    background: var(--jsp-forest);
    border-radius: var(--jsp-radius-panel);
}

.bench-metric header {
    display: grid;
    gap: 6px;
}

.bench-metric h3 {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--jsp-cream);
}

.bench-question {
    margin: 0;
    font-size: 15px;
    line-height: 1.4;
    color: var(--jsp-mint);
}

.bench-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 2px 0 0;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
}

.bench-tags span {
    padding: 1px 8px;
    border: 1.5px solid var(--jsp-track);
    border-radius: 99px;
}

.bench-tags .kind-wall {
    color: var(--jsp-warning);
    border-color: var(--jsp-warning);
}

.bench-lanes {
    display: grid;
    gap: 12px;
    padding: 0;
    margin: 0;
    list-style: none;
}

.bench-lanes li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 6px 12px;
    align-items: baseline;
    margin: 0;
}

.lane-name {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.2;
}

.lane-name::before {
    content: '';
}

.lane-value {
    display: inline-flex;
    gap: 8px;
    align-items: baseline;
    font: 700 15px var(--vp-font-family-mono);
    font-variant-numeric: tabular-nums;
    text-align: right;
}

.lane-best {
    padding: 1px 7px;
    white-space: nowrap;
    font: 700 var(--jsp-label-size) / 1.4 var(--vp-font-family-mono);
    color: var(--jsp-on-accent);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    background: var(--jsp-accent);
    border-radius: 99px;
}

.lane-track {
    position: relative;
    grid-column: 1 / -1;
    height: 18px;
    background: var(--jsp-deep);
    border-radius: 4px;
}

/* The median is the bar; every round is a mark on it, outlined so it reads over the bar's color. */
.lane-bar {
    position: absolute;
    inset: 0 auto 0 0;
    min-width: 3px;
    background: color-mix(in srgb, var(--bench-color) 45%, var(--jsp-deep));
    border-right: 3px solid var(--bench-color);
    border-radius: 4px 0 0 4px;
}

.lane-round {
    position: absolute;
    top: 4px;
    margin-left: -5px;
    outline: 1.5px solid var(--jsp-deep);
}

.lane-compare,
.lane-empty {
    grid-column: 1 / -1;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--jsp-mint);
}

.bench-explain {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: var(--jsp-mint);
}

.bench-key {
    margin: 6px 0 0;
    font-size: 14px;
    color: var(--vp-c-text-2);
}

/* Compare two runs: two pickers over a table on the page surface, like the table view. */
.hist-compare {
    display: grid;
    gap: 10px;
    margin-top: 14px;
}

.hist-compare-head {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 20px;
    align-items: end;
    justify-content: space-between;
}

.hist-compare-head h3 {
    margin: 0;
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.02em;
}

.hist-compare-pick {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
}

/* Each picker's label sits over its select, so the two line up at any width. */
.hist-compare-pick .bench-select {
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;
}

/* On a phone each picker takes the column's width, so a run's whole label fits. */
@media (max-width: 640px) {
    .hist-compare-pick,
    .hist-compare-pick .bench-select,
    .hist-compare-pick .bench-select-box,
    .hist-compare-pick select {
        width: 100%;
    }
}

.hist-compare-table td .change-chip {
    margin-left: 6px;
    vertical-align: 1px;
}

/* Better is the accent chip that Best uses; worse is the small signal mark the brand keeps for what
   needs fixing; even has an edge alone. */
.change-chip {
    padding: 1px 7px;
    font: 700 var(--jsp-label-size) / 1.4 var(--vp-font-family-mono);
    white-space: nowrap;
    border: 1.5px solid transparent;
    border-radius: 99px;
}

.change-chip.is-better {
    color: var(--jsp-on-accent);
    background: var(--jsp-accent);
}

.change-chip.is-worse {
    color: var(--jsp-ink);
    background: var(--jsp-signal);
}

.change-chip.is-same {
    color: var(--vp-c-text-2);
    border-color: var(--vp-c-divider);
}

/* The export strip: a control to save what is in view, beside the links to every figure. */
.bench-export {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    align-items: center;
    padding: 16px 18px;
    margin-top: 8px;
    border: 2px solid var(--vp-c-divider);
    border-radius: var(--jsp-radius-panel);
}

.bench-export p {
    flex: 1 1 320px;
    max-width: 72ch;
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
    color: var(--vp-c-text-2);
}

/* The table view: one row per figure, one column per server. */
.bench-table {
    display: table;
    width: 100%;
    margin: 0;
    font-size: 14px;
    font-variant-numeric: tabular-nums;
    border-collapse: collapse;
}

.bench-table thead th {
    font-size: 14px;
    vertical-align: bottom;
}

.bench-table thead small {
    display: block;
    font: var(--jsp-label-size) var(--vp-font-family-mono);
    font-weight: 400;
    color: var(--vp-c-text-2);
}

.bench-table tbody th {
    font: 700 15px / 1.3 var(--vp-font-family-base);
    text-align: left;
    text-transform: none;
    letter-spacing: normal;
}

.bench-table tbody th small,
.bench-table td small {
    display: block;
    margin-top: 2px;
    font: 12px var(--vp-font-family-mono);
    font-weight: 400;
    color: var(--vp-c-text-2);
    text-transform: none;
    letter-spacing: normal;
}

.bench-table td strong {
    font: 700 15px var(--vp-font-family-mono);
}

.bench-table td .lane-best {
    margin-left: 6px;
    vertical-align: 1px;
}

.bench-table .bench-table-group th {
    padding-top: 18px;
    font: 700 var(--jsp-label-size) var(--vp-font-family-mono);
    color: var(--vp-c-text-2);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    background: none;
}

.bench-table tr[id] {
    scroll-margin-top: calc(var(--vp-nav-height) + 120px);
}

.bench-prose {
    max-width: 80ch;
}

.bench-prose p,
.bench-prose li {
    line-height: 1.65;
}

.bench-more {
    margin-top: 14px;
    border-top: 1px solid var(--vp-c-divider);
}

.bench-more summary,
.bench-runs summary {
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: var(--jsp-target);
    font-weight: 700;
    cursor: pointer;
    list-style: none;
}

.bench-more summary::-webkit-details-marker,
.bench-runs summary::-webkit-details-marker {
    display: none;
}

/* A chevron that turns down when the section opens. */
.bench-more summary::before,
.bench-runs summary::before {
    flex: none;
    width: 8px;
    height: 8px;
    content: '';
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(-45deg);
    transition: transform 0.15s ease;
}

.bench-more[open] > summary::before,
.bench-runs[open] > summary::before {
    transform: rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
    .bench-more summary::before,
    .bench-runs summary::before {
        transition: none;
    }
}

.bench-server {
    margin-top: 28px;
}

.bench-server h3 {
    margin: 0 0 4px;
}

.bench-source {
    margin: 0 0 10px;
    font-size: 14px;
    color: var(--vp-c-text-2);
    overflow-wrap: anywhere;
}

.bench-command {
    padding: 12px 14px;
    margin: 0 0 12px;
    overflow-x: auto;
    font: 13px/1.5 var(--vp-font-family-mono);
    color: var(--jsp-term-text);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    background: var(--jsp-ink);
    border-radius: var(--jsp-radius-control);
}

.bench-scope {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    color: var(--vp-c-text-2);
}

.bench-command code {
    padding: 0;
    color: inherit;
    background: none;
}

.bench-prose table,
.bench-history table {
    display: table;
    width: 100%;
    margin: 0;
    font-size: 14px;
}

.bench-prose td code {
    overflow-wrap: anywhere;
}

/* The reason is the longest cell, so it gets the most room; the values are short. */
.bench-settings th:nth-child(1) {
    width: 32%;
}

.bench-settings th:nth-child(2),
.bench-settings th:nth-child(3) {
    width: 14%;
}

.bench-table-scroll {
    overflow-x: auto;
}

.bench-runs table {
    font-variant-numeric: tabular-nums;
}

/* The room the charts leave for their axis labels at the label size, which the date row under
   each plot lines up with. */
.bench-history {
    --hist-gutter: 88px;
    --hist-height: 240px;
}

.bench-metric .hist-head {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: center;
    justify-content: space-between;
    min-width: 0;
}

/* A select's minimum content is its longest option, here a figure name long enough to push
   the whole card past a phone screen. The header and its nested controls may shrink instead:
   the label alone shrinking would leave the select box and the select at full width inside it. */
.bench-metric .hist-head > *,
.bench-metric .hist-head .bench-select-box,
.bench-metric .hist-head .bench-select select {
    min-width: 0;
    max-width: 100%;
}

/* Latest first: one row per series with its current value and the change since its first
   point, over a sparkline for shape. The full charts under the rows carry every run. */
.hist-rows ul {
    display: grid;
    padding: 0;
    margin: 0;
    list-style: none;
}

.hist-row {
    display: grid;
    grid-template-columns: minmax(150px, 1.1fr) minmax(150px, 2fr) auto auto;
    grid-template-areas: 'name spark latest change';
    gap: 6px 20px;
    align-items: center;
    min-width: 0;
    padding: 12px 0;
    border-top: 1px solid color-mix(in srgb, var(--jsp-mint) 18%, transparent);
}

.hist-row:first-child {
    border-top: 0;
}

.hist-row-name {
    grid-area: name;
}

.hist-spark {
    grid-area: spark;
    width: 100%;
    height: 54px;
    min-width: 0;
}

.hist-spark polyline {
    fill: none;
    stroke: var(--bench-color);
    stroke-width: 2.5px;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
}

.hist-spark polyline.is-dashed {
    stroke-dasharray: 5 4;
}

.hist-spark circle {
    fill: var(--bench-color);
    stroke: var(--jsp-deep);
    stroke-width: 2px;
}

.hist-row-latest {
    grid-area: latest;
    font: 700 20px var(--vp-font-family-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.hist-row-change {
    grid-area: change;
    justify-self: start;
}

/* The even chip's page-surface colors would vanish on the forest card. */
.hist-row .change-chip.is-same {
    color: var(--jsp-mint);
    border-color: var(--jsp-track);
}

.hist-full {
    margin: 0;
    font-size: 14px;
    color: var(--jsp-mint);
}

/* The four columns need about 575px of card content before the name, sparkline, value and
   chip fit side by side. Stacking follows the card's own width, not the viewport's: beside
   the site sidebar a wide viewport can still leave the card narrower than that. */
.hist-card {
    container-type: inline-size;
}

@container (max-width: 600px) {
    .hist-row {
        grid-template-columns: minmax(0, 1fr) auto;
        grid-template-areas:
            'name latest'
            'spark spark'
            'change change';
    }
}

.hist-panels {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
    gap: 18px 24px;
    /* Without this the panels' minimum content widens the card past a phone screen. */
    min-width: 0;
}

.hist-panel {
    display: grid;
    gap: 8px;
    min-width: 0;
    /* The chart thins its date labels to the panel's own width, not the window's. */
    container-type: inline-size;
}

.bench-history .bench-intro {
    margin: 0;
}

.hist-start {
    max-width: 72ch;
    padding: 18px;
    margin: 0;
    line-height: 1.5;
    color: var(--jsp-mint);
    background: var(--jsp-forest);
    border-radius: var(--jsp-radius-panel);
}

.hist-start strong {
    display: block;
    color: var(--jsp-cream);
}

@media (max-width: 860px) {
    .bench-build,
    .bench-score-grid {
        grid-template-columns: minmax(0, 1fr);
    }
}

@media (max-width: 640px) {
    .bench-controls {
        gap: 12px;
        padding: 14px;
    }

    .bench-control legend {
        float: none;
        width: 100%;
        line-height: 1.4;
    }

    /* On phones the pills meet the touch target size. */
    .bench-pill span {
        min-height: var(--jsp-target);
    }

    .bench-score-col {
        grid-template-columns: auto minmax(0, 1fr);
        column-gap: 16px;
    }

    .bench-score-col h3 {
        display: contents;
    }

    .bench-score-count {
        grid-row: span 2;
    }

    .bench-score-col ul,
    .bench-score-empty {
        grid-column: 2;
    }

    /* The table stacks: each figure is a block, its servers two to a row under its name. */
    .bench-table thead {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }

    .bench-table,
    .bench-table tbody {
        display: block;
    }

    .bench-table tr {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
        border-top: 1px solid var(--vp-c-divider);
    }

    .bench-table th,
    .bench-table td {
        border: 0;
    }

    .bench-table tbody th {
        grid-column: 1 / -1;
        background: none;
    }

    .bench-table tbody th {
        padding: 12px 0 4px;
    }

    .bench-table td {
        padding: 6px 8px 12px 0;
    }

    .bench-table td::before {
        display: block;
        font: 600 13px var(--vp-font-family-base);
        color: var(--vp-c-text-2);
        white-space: nowrap;
        content: attr(data-label);
    }

    /* The chip goes under the value rather than beside it, so a narrow column never splits it. */
    .bench-table td strong {
        display: block;
        font-size: 14px;
        white-space: nowrap;
    }

    .bench-table td :is(.lane-best, .change-chip) {
        display: inline-block;
        margin: 4px 0 0;
    }
}

@media (max-width: 560px) {
    .bench-settings thead {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
    }

    .bench-settings,
    .bench-settings tbody {
        display: block;
    }

    .bench-settings tr {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        border-top: 1px solid var(--vp-c-divider);
    }

    .bench-settings td {
        border: 0;
    }

    .bench-settings td:first-child,
    .bench-settings td:last-child {
        grid-column: 1 / -1;
    }

    .bench-settings td:nth-child(2)::before,
    .bench-settings td:nth-child(3)::before {
        display: block;
        font: var(--jsp-label-size) var(--vp-font-family-mono);
        color: var(--vp-c-text-2);
        content: attr(data-label);
    }
}
</style>
