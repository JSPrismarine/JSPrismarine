/**
 * The port's answer to a neighbor changing against the state Java's own `updateShape` returns,
 * over the grid `utils/oracle/DumpShapeVectors.java` records from the pinned server jar in
 * `<release>/shape.json`, of the release a run plays. The parity suite's `shape-vectors` row compares through here.
 *
 * Each update is rebuilt from its index: the block's state, the side that changed, what stands on
 * the other five sides, and what the changed neighbor became. The blocks go into a voxel world as
 * the Bedrock blocks they map to, the block's family hears the neighbor change, and the caller's
 * engine step runs after it, for each update where the block could stand before the change, since the server's own block physics pops a plant with nothing under
 * it beside what the family does. The block left at the position is compared, in Bedrock's
 * palette, with the one Java's answer maps to. Comparing in Bedrock's palette leaves out what
 * Bedrock does not store, such as a fence's connections, which its client draws itself, and
 * `waterlogged`, which Bedrock keeps in the position's second layer.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import type { SupportType } from '@jsprismarine/mapping';
import { bedrockBlockSupportOf } from '@jsprismarine/mapping';

import type { BlockFamily } from '../src/family';
import { offset } from '../src/geometry';
import { bindFamily } from '../src/harness';
import type { VoxelDimension } from '../src/voxelWorld';
import type shapeFile from './26.4/shape.json';
import { bedrockOf, spellPlaced, vectorWorld } from './placement';
import { readVectors } from './release';

const vectors = readVectors<typeof shapeFile>('shape.json');

/** The recorded vectors. */
export const shapeVectors = vectors;

/** The blocks that answer every update alike, with Java's answers. */
export type ShapeGroup = (typeof vectors.blocks)[number];

/** One recorded update, rebuilt from its index into the grid. */
export interface ShapeUpdate {
    /** The block's Java state before the update. */
    readonly state: string;
    /** The side whose neighbor changed. */
    readonly direction: BlockFace;
    /** What stands on the other five sides: `air` or `stone`. */
    readonly around: string;
    /** What the neighbor became: `air`, `stone`, `self` for the block's default state, `same` for its own. */
    readonly neighbor: string;
}

/** An update after which the port leaves something Java's `updateShape` would not. */
export interface ShapeMismatch {
    readonly update: ShapeUpdate;
    /** What Java leaves, spelled by {@link spellPlaced}. */
    readonly java: string;
    /** What the port leaves, spelled the same way. */
    readonly port: string;
}

/** How the parity suite runs one block: its family and what the server's engine does after it. */
export interface ShapeRunner {
    /** The family the server binds the Bedrock block to, if any. */
    readonly familyOf: (identifier: string) => BlockFamily | undefined;
    /** The server's own reaction after the family's, such as popping a plant with nothing under it. */
    readonly engine?: (dimension: VoxelDimension, at: BlockPosition) => void;
    /**
     * Gives the world what the server's host answers that a bare voxel world cannot, such as the
     * shape a wire draws, before the update runs.
     */
    readonly host?: (dimension: VoxelDimension) => void;
}

const FACES: readonly BlockFace[] = ['down', 'up', 'north', 'south', 'west', 'east'];
const at: BlockPosition = { x: vectors.position[0] ?? 0, y: vectors.position[1] ?? 0, z: vectors.position[2] ?? 0 };

/** A group's state spelled for one member: `$` is the member's id. */
const forMember = (state: string, member: string): string =>
    state.startsWith('$') ? `${member}${state.slice(1)}` : state;

/** How many updates a group records: each of its states, from each side, around and neighbor. */
export const updateCount = (group: ShapeGroup): number =>
    group.states.length * vectors.directions.length * vectors.around.length * vectors.neighbors.length;

/** The update at an index, in the dumper's loop order: state, direction, around, neighbor. */
export const updateAt = (group: ShapeGroup, member: string, index: number): ShapeUpdate => {
    let rest = index;
    const take = (size: number): number => {
        const value = rest % size;
        rest = Math.floor(rest / size);
        return value;
    };
    const neighbor = vectors.neighbors[take(vectors.neighbors.length)];
    const around = vectors.around[take(vectors.around.length)];
    const directionName = vectors.directions[take(vectors.directions.length)];
    const direction = FACES.find((face) => face === directionName);
    const state = group.states[take(group.states.length)];
    if (neighbor === undefined || around === undefined || direction === undefined || state === undefined) {
        throw new RangeError(`update ${index} is outside ${group.class}'s grid`);
    }
    return { state: forMember(state, member), direction, around, neighbor };
};

/** The Java state a neighbor name stands for, or undefined for air. */
const neighborState = (group: ShapeGroup, member: string, update: ShapeUpdate): string | undefined => {
    if (update.neighbor === 'stone') return vectors.stone;
    if (update.neighbor === 'self') return forMember(group.default, member);
    if (update.neighbor === 'same') return update.state;
    return undefined;
};

/** What the port leaves at the position after one update. */
const portAfter = (group: ShapeGroup, member: string, update: ShapeUpdate, runner: ShapeRunner): string => {
    const start = bedrockOf(update.state);
    const family = runner.familyOf(start.identifier);
    const harness = family === undefined ? undefined : bindFamily(family, start.identifier);
    const dimension = harness?.dimension ?? vectorWorld();
    dimension.runsJavaDataVersion = vectors.dataVersion;
    const put = (position: BlockPosition, state: string): void => {
        const block = bedrockOf(state);
        dimension.set(position, block.identifier, block.states);
    };
    for (const side of FACES) if (update.around === 'stone') put(offset(at, side), vectors.stone);
    const changed = neighborState(group, member, update);
    if (changed === undefined) dimension.set(offset(at, update.direction), 'minecraft:air', {});
    else put(offset(at, update.direction), changed);
    dimension.set(at, start.identifier, start.states);
    const supportOf = (block: HookBlock) => bedrockBlockSupportOf(block.identifier, block.states);
    Object.assign(dimension, {
        isFullCube: (block: HookBlock) => FACES.every((side) => supportOf(block)?.isFaceSturdy(side, 'full') ?? false),
        hasSturdyTopFace: (block: HookBlock) => supportOf(block)?.isFaceSturdy('up', 'full') ?? false,
        isSolid: (block: HookBlock) => supportOf(block)?.solid ?? false,
        isFaceSturdy: (block: HookBlock, side: BlockFace, type: SupportType) =>
            supportOf(block)?.isFaceSturdy(side, type) ?? false
    });
    runner.host?.(dimension);
    harness?.neighborChanged(at, update.direction);
    runner.engine?.(dimension, at);
    const block = dimension.block(at);
    return spellPlaced({ identifier: block.identifier, states: { ...block.states } });
};

/**
 * What the port should leave for Java's answer: the water a waterlogged block leaves when it
 * breaks is in the position's second layer in Bedrock, so the block layer holds air.
 */
const javaLeaves = (update: ShapeUpdate, block: NonNullable<ReturnType<typeof bedrockOf>>) =>
    update.state.includes('waterlogged=true') && WATER.has(block.identifier)
        ? { identifier: 'minecraft:air', states: {} }
        : block;

const WATER: ReadonlySet<string> = new Set(['minecraft:water', 'minecraft:flowing_water']);

/** Every update of one member after which the port leaves something Java's `updateShape` would not. */
export const shapeMismatches = (group: ShapeGroup, member: string, runner: ShapeRunner): ShapeMismatch[] => {
    const mismatches: ShapeMismatch[] = [];
    for (let index = 0; index < updateCount(group); index++) {
        const update = updateAt(group, member, index);
        const entry = group.palette[vectors.alphabet.indexOf(group.updated[index] ?? '')];
        if (entry === undefined) throw new RangeError(`${group.class} spells a state outside its palette`);
        // The block could not stand there before the change, so no world reaches the update, or
        // Java decides it in a tick the update schedules, which the scheduled-tick rows compare.
        if (entry === '~') continue;
        const java = spellPlaced(javaLeaves(update, bedrockOf(forMember(entry, member))));
        const port = portAfter(group, member, update, runner);
        if (port !== java) mismatches.push({ update, java, port });
    }
    return mismatches;
};

/** An update in words, for a failure message. */
export const describeUpdate = (update: ShapeUpdate): string =>
    `${update.state} with ${update.around} around, the ${update.direction} neighbor becoming ${update.neighbor}`;
