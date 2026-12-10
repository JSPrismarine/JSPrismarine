import { circuitStepsOf, circuitVectors } from '../../../block-behaviors/vectors/circuit.ts';
import type { CircuitPosition, CircuitStep, CircuitVector } from '../../../block-behaviors/vectors/circuit.ts';
import { VECTOR_RELEASE } from '../../../block-behaviors/vectors/release.ts';
import { signalVectors } from '../../../block-behaviors/vectors/signal.ts';

import { measuresRelease } from '../javaRelease.ts';
import type { BehaviorScenario } from '../behaviorScenarios.ts';
import { ServerCircuit, parseJavaState, roundVolume } from './serverCircuit.ts';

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
        case 'put':
            circuit.put(step.at, step.slot, step.item, step.count);
            return;
        case 'drop':
            circuit.drop(step.at, step.item, step.count);
            return;
        case 'tick':
            circuit.tick();
            return;
        case 'unknown':
            return;
    }
};

/**
 * Why a recording's frames do not pair one to one with its steps, or undefined when they do: one
 * frame per step, a `tick` frame for each game tick and the step's own text for every other.
 */
const misalignment = (vector: CircuitVector, steps: readonly CircuitStep[]): string | undefined => {
    if (steps.length !== vector.frames.length)
        return `the recording has ${vector.frames.length} frames for ${steps.length} steps`;
    const unknown = steps.find((step) => step.kind === 'unknown');
    if (unknown?.kind === 'unknown') return `the recording names a step the replay does not know: ${unknown.step}`;
    let label = 0;
    for (const [index, frame] of vector.frames.entries()) {
        const tick = steps[index]?.kind === 'tick';
        if (tick !== (frame.step === 'tick')) return `frame ${index} is ${frame.step}, which is not its step`;
        if (tick) continue;
        const written = vector.steps.filter((step) => !step.startsWith('tick '))[label++];
        if (frame.step !== written) return `frame ${index} is ${frame.step} where the step is ${written ?? 'missing'}`;
    }
    return undefined;
};

/** What differed in one circuit's replay: its blocks, its containers' slots, and the sounds its steps played. */
interface CircuitReplay {
    readonly blocks: string | undefined;
    readonly containers: string | undefined;
    readonly sounds: string | undefined;
    /** Whether every block ended where Java's did, whatever happened on the way. */
    readonly settled: boolean;
    /** Whether the circuit played the same sounds as Java's in all, whatever step each came at. */
    readonly sameSounds: boolean;
}

const replays = new Map<string, CircuitReplay>();

/** A Java sound record with its volume spelled as the server's are, so `1.0` and `1` agree. */
const normalizedSound = (sound: string): string =>
    sound.replace(
        /^(\S+ \S+ \S+ \S+) (\S+)/,
        (_whole, head: string, volume: string) => `${head} ${roundVolume(Number(volume))}`
    );

const sortedSounds = (sounds: readonly string[]): string => [...sounds].sort().join('; ');

/**
 * Replays one recorded circuit on the server's block stack and describes, for its blocks and for
 * its sounds, the first step after which they differ from Java's, with how many steps differ in
 * all. Java's states are compared as the server can hold them, so a property Bedrock has no room
 * for is not a difference. Sounds are compared as a Java client is sent them, through the Java
 * presenter's translation, by block, event, volume and whether the player who used the block is
 * left out; pitch is not, since Java rolls several.
 */
const replayCircuit = (vector: CircuitVector): CircuitReplay => {
    const known = replays.get(vector.name);
    if (known !== undefined) return known;
    const circuit = serverCircuit();
    circuit.reset();
    for (let x = FLOOR.from.x; x <= FLOOR.to.x; x++)
        for (let z = FLOOR.from.z; z <= FLOOR.to.z; z++) circuit.fill({ x, y: FLOOR.y, z }, FLOOR.state);
    circuit.takeSounds();

    const [minX, minY, minZ, maxX, maxY, maxZ] = vector.box;
    const watched = boxPositions(
        { x: minX ?? 0, y: minY ?? 0, z: minZ ?? 0 },
        { x: maxX ?? 0, y: maxY ?? 0, z: maxZ ?? 0 }
    );
    const java = new Map<string, string>();
    const steps = circuitStepsOf(vector);
    const misaligned = misalignment(vector, steps);
    if (misaligned !== undefined) {
        const replay = {
            blocks: misaligned,
            containers: misaligned,
            sounds: misaligned,
            settled: false,
            sameSounds: false
        };
        replays.set(vector.name, replay);
        return replay;
    }
    const blocks = { first: undefined as string | undefined, differing: 0 };
    const containers = { first: undefined as string | undefined, differing: 0 };
    const javaItems = new Map<string, string>();
    const sounds = { first: undefined as string | undefined, differing: 0 };
    let label = '';
    let ticks = 0;
    let settled = true;
    const allPlayed: string[] = [];
    const allJava: string[] = [];
    vector.frames.forEach((frame, index) => {
        const step = steps[index];
        if (step === undefined) return;
        perform(circuit, step);
        if (frame.step === 'tick') ticks++;
        else {
            label = frame.step;
            ticks = 0;
        }
        const when = `after ${label}${ticks === 0 ? '' : ` and ${ticks} game ticks`}`;
        for (const [at, state] of Object.entries(frame.changes)) java.set(at, circuit.representable(state));
        const differences = watched.flatMap((at) => {
            const expected = java.get(keyOf(at)) ?? 'minecraft:air';
            const actual = circuit.javaStateAt(at) ?? 'an unmapped block';
            return expected === actual ? [] : [`${keyOf(at)} is ${actual}, Java ${expected}`];
        });
        for (const [at, contents] of Object.entries(frame.items)) javaItems.set(at, contents);
        const slotDifferences = [...javaItems].flatMap(([key, expected]) => {
            const [x, y, z] = key.split(' ').map(Number);
            const actual = circuit.contentsAt({ x: x ?? 0, y: y ?? 0, z: z ?? 0 }) ?? 'no slots';
            return expected === actual ? [] : [`${key} holds ${actual}, Java ${expected}`];
        });
        const lying = circuit.dropsLying().join('; ');
        const javaLying = frame.drops.join('; ');
        if (lying !== javaLying)
            slotDifferences.push(`dropped stacks lying are ${lying || 'none'}, Java ${javaLying || 'none'}`);
        if (slotDifferences.length > 0) {
            containers.differing++;
            containers.first ??= `${when}: ${slotDifferences.slice(0, 2).join('; ')}`;
        }
        settled = differences.length === 0;
        if (differences.length > 0) {
            blocks.differing++;
            blocks.first ??= `${when}: ${differences.slice(0, 3).join('; ')}`;
        }
        const playedSounds = circuit.takeSounds();
        const javaSounds = frame.sounds.map(normalizedSound);
        allPlayed.push(...playedSounds);
        allJava.push(...javaSounds);
        const played = sortedSounds(playedSounds);
        const expected = sortedSounds(javaSounds);
        if (played !== expected) {
            sounds.differing++;
            sounds.first ??= `${when}: played ${played || 'nothing'}, Java ${expected || 'nothing'}`;
        }
    });
    const summary = ({ first, differing }: { first: string | undefined; differing: number }) =>
        first === undefined ? undefined : `${differing} of ${vector.frames.length} steps differ, first ${first}`;
    const replay = {
        blocks: summary(blocks),
        containers: summary(containers),
        sounds: summary(sounds),
        settled,
        sameSounds: sortedSounds(allPlayed) === sortedSounds(allJava)
    };
    replays.set(vector.name, replay);
    return replay;
};

/** Whether a circuit moves a piston, which issue #4039 defers. */
const movesPiston = (vector: CircuitVector): boolean =>
    vector.name.startsWith('piston-') || vector.name === 'sticky-piston-pull';

const PISTON_GAP = {
    kind: 'deferred',
    reason: "The server moves a piston's blocks in the step that powers it, where Java queues a block event for the next tick and leaves moving_piston blocks for two more. Matching it writes Bedrock moving_block entities the client draws, which waits on a capture of BDS's own piston exchange.",
    reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4039'
} as const;

/** The containers a hopper does not reach yet, by the circuit that shows each. */
const HOPPER_CONTAINER_GAP_CIRCUITS: ReadonlySet<string> = new Set(['hopper-decorated-pot']);

const HOPPER_CONTAINER_GAP = {
    kind: 'deferred',
    reason: "A hopper treats a decorated pot, a brewing stand, a crafter, a composter, a chiseled bookshelf, a jukebox and a container minecart as no container, where Java's HopperBlockEntity reads each through its own slot rules.",
    reference: 'https://github.com/JSPrismarine/JSPrismarine/issues/4120'
} as const;

/**
 * The recorded circuits, on a run that plays the release they were recorded from. The circuit file
 * names no release, so it goes by its sibling signal vectors', which the same oracle run writes.
 */
const circuitSubjects = (): readonly CircuitVector[] =>
    measuresRelease(signalVectors.version) ? circuitVectors.circuits : [];

/**
 * One row per recorded circuit: the server's redstone does, tick by tick, what Java's did with the
 * same blocks and the same steps.
 */
export const circuitScenarios: readonly BehaviorScenario<CircuitVector>[] = [
    {
        name: 'circuit-vectors',
        java: "A redstone circuit does, game tick by game tick, what Java's own components did with the same blocks set, used and removed in the same order: dust, torches, repeaters, comparators, observers, lamps, buttons, levers, pistons, rails, note blocks, doors, dispensers, hoppers, copper bulbs and tripwire.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/circuit.json, Java's block classes run tick by tick against the pinned server jar`,
        subjects: circuitSubjects,
        idOf: (vector) => vector.name,
        // A circuit is a row of its own; it evidences no one block's behavior.
        covers: () => undefined,
        run: (vector) => replayCircuit(vector).blocks,
        // Only the timing is deferred: a piston circuit whose blocks end anywhere but where
        // Java's do is a defect of its own.
        classify: (vector) => (movesPiston(vector) && replayCircuit(vector).settled ? PISTON_GAP : undefined)
    },
    {
        name: 'circuit-containers',
        java: "A container in a circuit holds, game tick by game tick, the slots Java's held with the same blocks set and the same stacks put in or dropped, and the same dropped stacks are left lying: a hopper takes a stack lying on it, through soul sand, a slab or a carpet but not out of a full block, pulls from the container above it and pushes into the one it faces one item every eight ticks, a furnace takes its input from above and its fuel from the side and gives up its result below, a shulker box refuses another shulker box, a double chest fills its right half first, and a powered hopper holds what it has.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/circuit.json, Java's HopperBlockEntity and the containers it reaches run tick by tick against the pinned server jar`,
        subjects: circuitSubjects,
        idOf: (vector) => vector.name,
        covers: () => undefined,
        run: (vector) => replayCircuit(vector).containers,
        classify: (vector) => (HOPPER_CONTAINER_GAP_CIRCUITS.has(vector.name) ? HOPPER_CONTAINER_GAP : undefined)
    },
    {
        name: 'circuit-sounds',
        java: "A redstone circuit plays, step by step, the sounds Java's components played: a lever's, a button's and a pressure plate's clicks, a door, trapdoor or fence gate opening and closing whether a player or power moved it, a comparator's click, a piston's, a copper bulb's, a tripwire hook's, an empty dispenser's and a torch burning out, each at Java's volume, and none for the player whose own client plays its use.",
        reference: `packages/block-behaviors/vectors/${VECTOR_RELEASE}/circuit.json, the sounds Java's block classes played in each circuit against the pinned server jar`,
        subjects: circuitSubjects,
        idOf: (vector) => vector.name,
        covers: () => undefined,
        run: (vector) => replayCircuit(vector).sounds,
        // Only the timing is deferred: a piston circuit that plays other sounds than Java's, at
        // any step, is a defect of its own.
        classify: (vector) => (movesPiston(vector) && replayCircuit(vector).sameSounds ? PISTON_GAP : undefined)
    }
];
