/**
 * What Java's redstone components do, game tick by game tick, in a set of small circuits, as
 * `utils/oracle/DumpCircuitVectors.java` records them from the pinned server jar in
 * `<release>/circuit.json`, of the release a run plays. Each circuit lists the steps it takes and, after each step and each game
 * tick, the blocks that changed and the containers whose slots changed. The parity suite's
 * `circuit-vectors` and `circuit-containers` rows replay the steps on the server's block stack and
 * compare.
 */
import type circuitFile from './26.4/circuit.json';
import { readVectors } from './release';

const vectors = readVectors<typeof circuitFile>('circuit.json');

/** The recorded circuits. */
export const circuitVectors = vectors;

/** One recorded circuit. */
export type CircuitVector = (typeof vectors.circuits)[number];

/**
 * One step's record: the step, or `tick` for one game tick, the blocks it changed, and the
 * containers whose slots it changed, each spelled as its slots joined by commas, a slot as
 * `item count` or empty, and the dropped stacks still lying, each as `index item count` by the
 * order the circuit dropped them.
 */
export type CircuitFrame = CircuitVector['frames'][number];

/** The steps a circuit's `steps` spell, with `tick n` expanded to n single ticks as the frames record them. */
export type CircuitStep =
    | { readonly kind: 'set'; readonly at: CircuitPosition; readonly state: string }
    | { readonly kind: 'fill'; readonly from: CircuitPosition; readonly to: CircuitPosition; readonly state: string }
    | { readonly kind: 'use'; readonly at: CircuitPosition }
    | { readonly kind: 'remove'; readonly at: CircuitPosition }
    | {
          readonly kind: 'put';
          readonly at: CircuitPosition;
          readonly slot: number;
          readonly item: string;
          readonly count: number;
      }
    | {
          readonly kind: 'drop';
          readonly at: CircuitPosition;
          readonly item: string;
          readonly count: number;
      }
    | { readonly kind: 'tick' }
    | { readonly kind: 'unknown'; readonly step: string };

/** A position in a circuit: a block's, or for a dropped stack, the point it lies at. */
export interface CircuitPosition {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

const positionAt = (parts: readonly string[], start: number): CircuitPosition => ({
    x: Number(parts[start]),
    y: Number(parts[start + 1]),
    z: Number(parts[start + 2])
});

/**
 * A circuit's steps, one for each frame it recorded: `tick n` gives n single ticks, and a step the
 * reader does not know is kept as `unknown`.
 */
export const circuitStepsOf = (circuit: CircuitVector): readonly CircuitStep[] =>
    circuit.steps.flatMap((step): CircuitStep[] => {
        const parts = step.split(' ');
        switch (parts[0]) {
            case 'set':
                return [{ kind: 'set', at: positionAt(parts, 1), state: parts[4] ?? '' }];
            case 'fill':
                return [{ kind: 'fill', from: positionAt(parts, 1), to: positionAt(parts, 4), state: parts[7] ?? '' }];
            case 'use':
                return [{ kind: 'use', at: positionAt(parts, 1) }];
            case 'remove':
                return [{ kind: 'remove', at: positionAt(parts, 1) }];
            case 'put':
                return [
                    {
                        kind: 'put',
                        at: positionAt(parts, 1),
                        slot: Number(parts[4]),
                        item: parts[5] ?? '',
                        count: Number(parts[6])
                    }
                ];
            case 'drop':
                return [{ kind: 'drop', at: positionAt(parts, 1), item: parts[4] ?? '', count: Number(parts[5]) }];
            case 'tick':
                return Array.from({ length: Number(parts[1]) }, () => ({ kind: 'tick' }) as const);
            default:
                // Kept as a step, so the frames after it stay paired with theirs and the replay
                // can report it.
                return [{ kind: 'unknown', step }];
        }
    });
