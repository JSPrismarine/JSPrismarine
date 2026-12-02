import type { MetricId } from '../../../../server-benchmark/src/summary.mts';
import type { ScenarioId } from '../../../../server-benchmark/src/results.mts';

/**
 * The words the benchmark page puts to each figure: its group, its name, the question it answers and
 * what was measured. The page adds its number formats; the build's `/benchmarks.json` carries the
 * same words, so a model reading the data reads what a person reads on the page.
 */

/** Who a group of figures answers for. */
export type GroupId = 'play' | 'host' | 'deep';

export interface GroupCopy {
    readonly title: string;
    readonly intro: string;
}

export const GROUPS: Record<GroupId, GroupCopy> = {
    play: {
        title: 'Playing',
        intro: 'What a player notices: how soon they can join, how quickly new terrain shows up, and how much data their connection carries.'
    },
    host: {
        title: 'Hosting',
        intro: 'What a server costs to run: processor time with players on it and with players standing still, memory, and the work it takes to start.'
    },
    deep: {
        title: 'Under the hood',
        intro: 'Synthetic figures from the terrain delivery test. They explain the figures above, and the chunk counts check that each server did the same work.'
    }
};
export const GROUP_ORDER: readonly GroupId[] = ['play', 'host', 'deep'];

/** What the page says about one figure. */
export interface MetricText {
    readonly group: GroupId;
    readonly label: string;
    /** The question the figure answers, in a reader's words. */
    readonly question: string;
    /** One or two sentences on what was measured. */
    readonly explain: string;
}

/** Every figure in reading order within its group. */
export const METRIC_TEXT = {
    startupSeconds: {
        group: 'play',
        label: 'Time to first join',
        question: 'How soon after starting can the first player stand in the world?',
        explain:
            'From starting the process to the first bot standing in the world, its login included. Wall clock, so it moves with the machine.'
    },
    travelSeconds: {
        group: 'play',
        label: 'Time to load new terrain',
        question: 'How long does terrain take to arrive when players travel?',
        explain:
            'How long the travel phase took, every bot teleported outward step after step. It includes the same quiet wait after every step on each server, so read it as a comparison, not as seconds a player waits.'
    },
    playKiBPerPlayerSecond: {
        group: 'play',
        label: 'Download per player',
        question: 'How much data does each player receive while playing?',
        explain:
            'What the bots received while they walked, looked around and broke blocks, divided by the bots and the seconds they played. It counts every packet after the server’s own compression.'
    },
    playCpuPercentPerPlayer: {
        group: 'host',
        label: 'CPU per player',
        question: 'How much of a core does each player cost?',
        explain:
            'CPU time while the bots played, as a share of one core, divided by the bots. A server also spends some of it with nobody on, so this is the cost of this many players shared out, not a rate to multiply.'
    },
    playCpuPercent: {
        group: 'host',
        label: 'CPU while playing',
        question: 'How busy is the server with everyone playing?',
        explain:
            'CPU time during the play phase as a share of one core, while every bot walks, looks around and breaks the block underfoot in an area of the world of its own. Over 100% means more than one core.'
    },
    idleRssMiB: {
        group: 'host',
        label: 'Memory with players on',
        question: 'How much memory does it hold with players connected?',
        explain: "Resident memory of the server's processes at the end of the idle phase, every bot still connected."
    },
    peakRssMiB: {
        group: 'host',
        label: 'Peak memory',
        question: 'How much memory does the host need to have free?',
        explain: 'The largest resident memory of the server and every process it started, sampled throughout the run.'
    },
    idleCpuPercent: {
        group: 'host',
        label: 'CPU while players stand still',
        question: 'What does the server cost when nothing is happening?',
        explain:
            'CPU time during the idle phase as a share of one core, while every bot stands still and sends its input each tick.'
    },
    startupCpuSeconds: {
        group: 'host',
        label: 'CPU to start',
        question: 'How much work does starting the server take?',
        explain: 'CPU time from starting the process until the first bot stood in the world.'
    },
    columnsPerCpuSecond: {
        group: 'deep',
        label: 'Chunks per CPU second',
        question: 'How much terrain does one second of a core deliver?',
        explain: 'Chunk columns the bots received while traveling, divided by the CPU time the server used meanwhile.'
    },
    bytesPerColumn: {
        group: 'deep',
        label: 'Bytes per chunk',
        question: 'How large is a chunk on the wire?',
        explain:
            "What the bots received while traveling, divided by the chunk columns. It counts every packet in that time, after each server's own compression."
    },
    columns: {
        group: 'deep',
        label: 'Chunks delivered while traveling',
        question: 'Did every server send the same terrain?',
        explain:
            'Distinct chunk columns the bots received while traveling. The travel figures compare like with like only where these are close.'
    },
    playColumnsPerCpuSecond: {
        group: 'deep',
        label: 'Chunks per CPU second while playing',
        question: 'What does new terrain cost while players walk into it?',
        explain:
            'Chunk columns the bots received while they walked, divided by the CPU time the server used meanwhile. Unlike CPU per player, it does not depend on how far the walks happened to reach.'
    },
    playColumns: {
        group: 'deep',
        label: 'Chunks delivered while playing',
        question: 'Did the bots see as much of the world on every server?',
        explain:
            'Distinct chunk columns the bots received while they walked. The play figures compare like with like only where these are close.'
    }
} as const satisfies Record<MetricId, MetricText>;

/**
 * The figures in reading order within their groups. `Object.keys` types its result as `string[]`;
 * the keys are the ones `METRIC_TEXT` declares, which `satisfies` checks against `MetricId`.
 */
export const METRIC_ORDER = Object.keys(METRIC_TEXT) as MetricId[];

/** Each scenario as a reader knows it, with how many players it had. */
export const SCENARIO_TITLE: Record<ScenarioId, string> = {
    flat: 'Flat world',
    terrain: 'Generated world'
};

/**
 * Where the build publishes the figures as data, by site path: every row as CSV, and as JSON with
 * these words, the units and the history. The page links them and `/llms.txt` lists them.
 */
export const BENCHMARK_FILES = { csv: '/benchmarks.csv', json: '/benchmarks.json' } as const;

/** One locale on the server and in every browser, so the hydrated numbers match the rendered ones. */
export const number = (digits: number) =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const bytes = (value: number) =>
    value >= 1024 ? `${number(1).format(value / 1024)} KiB` : `${number(0).format(value)} B`;
const percent = (value: number) => `${number(value < 10 ? 1 : 0).format(value)}%`;
const mib = (value: number) =>
    value >= 1024 ? `${number(2).format(value / 1024)} GiB` : `${number(0).format(value)} MiB`;

/** How the page and its link preview card print each figure. */
export const FORMAT: Record<MetricId, (value: number) => string> = {
    startupSeconds: (value) => `${number(1).format(value)} s`,
    travelSeconds: (value) => `${number(1).format(value)} s`,
    playKiBPerPlayerSecond: (value) => `${number(1).format(value)} KiB/s`,
    playCpuPercentPerPlayer: percent,
    playCpuPercent: percent,
    idleRssMiB: mib,
    peakRssMiB: mib,
    idleCpuPercent: percent,
    startupCpuSeconds: (value) => `${number(2).format(value)} s`,
    columnsPerCpuSecond: (value) => number(value < 10 ? 1 : 0).format(value),
    bytesPerColumn: bytes,
    columns: (value) => number(0).format(value),
    playColumnsPerCpuSecond: (value) => number(value < 10 ? 1 : 0).format(value),
    playColumns: (value) => number(0).format(value)
};
