/**
 * What Java's redstone components do, game tick by game tick, in a set of small circuits, as
 * `utils/oracle/DumpCircuitVectors.java` records them from the pinned server jar in
 * `26.3/circuit.json`. Each circuit lists the steps it takes and, after each step and each game
 * tick, the blocks that changed. The parity suite's `circuit-vectors` row replays the steps on the
 * server's block stack and compares.
 */
import vectors from './26.3/circuit.json' with { type: 'json' };

/** The recorded circuits. */
export const circuitVectors = vectors;

/** One recorded circuit. */
export type CircuitVector = (typeof vectors.circuits)[number];

/** One step's record: the step, or `tick` for one game tick, and the blocks it changed. */
export type CircuitFrame = CircuitVector['frames'][number];

/** The steps a circuit's `steps` spell, with `tick n` expanded to n single ticks as the frames record them. */
export type CircuitStep =
    | { readonly kind: 'set'; readonly at: CircuitPosition; readonly state: string }
    | { readonly kind: 'fill'; readonly from: CircuitPosition; readonly to: CircuitPosition; readonly state: string }
    | { readonly kind: 'use'; readonly at: CircuitPosition }
    | { readonly kind: 'remove'; readonly at: CircuitPosition }
    | { readonly kind: 'tick' }
    | { readonly kind: 'unknown'; readonly step: string };

/** A block position in a circuit. */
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
            case 'tick':
                return Array.from({ length: Number(parts[1]) }, () => ({ kind: 'tick' }) as const);
            default:
                // Kept as a step, so the frames after it stay paired with theirs and the replay
                // can report it.
                return [{ kind: 'unknown', step }];
        }
    });
