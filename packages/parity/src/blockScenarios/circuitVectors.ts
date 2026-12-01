import { circuitStepsOf, circuitVectors } from '../../../block-behaviors/vectors/circuit.ts';
import type { CircuitPosition, CircuitStep, CircuitVector } from '../../../block-behaviors/vectors/circuit.ts';

import type { BehaviorScenario } from '../behaviorScenarios.ts';
import { ServerCircuit, parseJavaState } from './serverCircuit.ts';

/** The floor every recorded circuit stands on: stone at y 0 across one chunk. */
const FLOOR = { from: { x: 0, z: 0 }, to: { x: 15, z: 15 }, y: 0, state: 'minecraft:stone' } as const;

/**
 * A bare wire in a step takes the shape Java's item gives it. The server's wire draws its own shape
 * when it is placed, so the replay sets Java's default cross and lets it.
 */
const WIRE_CROSS = 'minecraft:redstone_wire[east=side,north=side,power=0,south=side,west=side]';

let built: ServerCircuit | undefined;

/** The server block stack the circuits replay on, built on first use. */
const serverCircuit = (): ServerCircuit => {
    built ??= new ServerCircuit();
    return built;
};

const keyOf = (at: CircuitPosition): string => `${at.x} ${at.y} ${at.z}`;

/** The positions of a fill box, in the x, then y, then z order Java's dump fills them in. */
const boxPositions = (from: CircuitPosition, to: CircuitPosition): CircuitPosition[] => {
    const positions: CircuitPosition[] = [];
    for (let x = from.x; x <= to.x; x++)
        for (let y = from.y; y <= to.y; y++) for (let z = from.z; z <= to.z; z++) positions.push({ x, y, z });
    return positions;
};

const stateToSet = (spelled: string): string => (spelled === 'minecraft:redstone_wire' ? WIRE_CROSS : spelled);

/** Java attaches a tripwire hook only when a player places it; see the dumper's `set`. */
const placedByPlayer = (spelled: string): boolean => parseJavaState(spelled).name === 'minecraft:tripwire_hook';

const perform = (circuit: ServerCircuit, step: CircuitStep): void => {
    switch (step.kind) {
        case 'set':
            circuit.set(step.at, stateToSet(step.state), placedByPlayer(step.state));
            return;
        case 'fill':
            for (const at of boxPositions(step.from, step.to))
                circuit.set(at, stateToSet(step.state), placedByPlayer(step.state));
            return;
        case 'use':
            circuit.use(step.at);
            return;
        case 'remove':
            circuit.remove(step.at);
            return;
        case 'tick':
            circuit.tick();
    }
};

/**
 * Replays one recorded circuit on the server's block stack and describes the first step after which
 * a block in the circuit differs from Java's, with how many steps differ in all. Java's states are
 * compared as the server can hold them, so a property Bedrock has no room for is not a difference.
 */
export const circuitDifference = (vector: CircuitVector): string | undefined => {
    const circuit = serverCircuit();
    circuit.reset();
    for (let x = FLOOR.from.x; x <= FLOOR.to.x; x++)
        for (let z = FLOOR.from.z; z <= FLOOR.to.z; z++) circuit.fill({ x, y: FLOOR.y, z }, FLOOR.state);

    const [minX, minY, minZ, maxX, maxY, maxZ] = vector.box;
    const watched = boxPositions(
        { x: minX ?? 0, y: minY ?? 0, z: minZ ?? 0 },
        { x: maxX ?? 0, y: maxY ?? 0, z: maxZ ?? 0 }
    );
    const java = new Map<string, string>();
    const steps = circuitStepsOf(vector);
    let first: string | undefined;
    let differing = 0;
    let label = '';
    let ticks = 0;
    vector.frames.forEach((frame, index) => {
        const step = steps[index];
        if (step === undefined) return;
        perform(circuit, step);
        if (frame.step === 'tick') ticks++;
        else {
            label = frame.step;
            ticks = 0;
        }
        for (const [at, state] of Object.entries(frame.changes)) java.set(at, circuit.representable(state));
        const differences = watched.flatMap((at) => {
            const expected = java.get(keyOf(at)) ?? 'minecraft:air';
            const actual = circuit.javaStateAt(at) ?? 'an unmapped block';
            return expected === actual ? [] : [`${keyOf(at)} is ${actual}, Java ${expected}`];
        });
        if (differences.length === 0) return;
        differing++;
        first ??= `after ${label}${ticks === 0 ? '' : ` and ${ticks} game ticks`}: ${differences.slice(0, 3).join('; ')}`;
    });
    return first === undefined ? undefined : `${differing} of ${vector.frames.length} steps differ, first ${first}`;
};

/**
 * One row per recorded circuit: the server's redstone does, tick by tick, what Java's did with the
 * same blocks and the same steps.
 */
export const circuitScenarios: readonly BehaviorScenario<CircuitVector>[] = [
    {
        name: 'circuit-vectors',
        java: "A redstone circuit does, game tick by game tick, what Java's own components did with the same blocks set, used and removed in the same order: dust, torches, repeaters, comparators, observers, lamps, buttons, levers, pistons, rails, note blocks, doors, dispensers, hoppers, copper bulbs and tripwire.",
        reference:
            "packages/block-behaviors/vectors/26.3/circuit.json, Java's block classes run tick by tick against the pinned server jar",
        subjects: () => circuitVectors.circuits,
        idOf: (vector) => vector.name,
        run: circuitDifference,
        classify: (vector) =>
            vector.name.startsWith('piston-') || vector.name === 'sticky-piston-pull'
                ? {
                      kind: 'deferred',
                      reason: "The server moves a piston's blocks in the step that powers it, where Java queues a block event for the next tick and leaves moving_piston blocks for two more. Matching it writes Bedrock moving_block entities the client draws, which waits on a capture of BDS's own piston exchange.",
                      reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4039'
                  }
                : undefined
    }
];
