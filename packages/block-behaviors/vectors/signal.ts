/**
 * The redstone signal Java's own `getSignal` and `getDirectSignal` give from each block whose
 * class overrides them or `isSignalSource`, toward each direction, in each of its states with
 * nothing around it, as `utils/oracle/DumpSignalVectors.java` records them from the pinned
 * server jar in `<release>/signal.json`, of the release a run plays. The parity suite's `signal-vectors` row compares the server's
 * signal model with them.
 */
import type signalFile from './26.4/signal.json';
import { readVectors } from './release';

const vectors = readVectors<typeof signalFile>('signal.json');

/** The recorded vectors. */
export const signalVectors = vectors;

/** The blocks that answer alike, with Java's answers. */
export type SignalGroup = (typeof vectors.blocks)[number];

/** Java's answers for one state: whether it is a source, and its weak and strong signal by direction. */
export interface SignalAnswer {
    readonly source: boolean;
    readonly weak: Readonly<Record<string, number>>;
    readonly strong: Readonly<Record<string, number>>;
}

/** One state's answers, read from its recorded string. */
export const signalAnswerOf = (spelled: string): SignalAnswer => {
    const weak: Record<string, number> = {};
    const strong: Record<string, number> = {};
    vectors.directions.forEach((direction, index) => {
        weak[direction] = Number.parseInt(spelled[1 + index] ?? '0', 16);
        strong[direction] = Number.parseInt(spelled[1 + vectors.directions.length + index] ?? '0', 16);
    });
    return { source: spelled[0] === '1', weak, strong };
};

/** A group's state spelled for one member: `$` is the member's id. */
export const signalStateFor = (state: string, member: string): string =>
    state.startsWith('$') ? `${member}${state.slice(1)}` : state;
