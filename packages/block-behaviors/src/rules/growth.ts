/**
 * Growth on a random tick: crops, saplings, vines and the leaf decay check.
 *
 * Every growing block is the same shape: a counter state, a maximum, and a
 * chance that depends on what the block stands on and how much light reaches
 * it. The counters differ by block, so each family names its own state and
 * these functions move it.
 */
import type { BlockFace, HookBlock } from '@jsprismarine/blocks';

import { FACE_STEPS, offset } from '../geometry';
import { randomInt } from '../random';
import { bareName, blockStateAt, setStates, stateNumber } from '../state';
import type { WorldActions } from '../world';

/** The last `growth` value a crop reaches. */
export const MAX_CROP_GROWTH = 7;

/** The light a crop needs above it to grow at all. */
export const MIN_CROP_LIGHT = 9;

/** Java's `#minecraft:supports_crops`, the ground a crop may stand on. */
export const SUPPORTS_CROPS_TAG = 'minecraft:supports_crops';

/** Java's `#minecraft:grows_crops`, the ground a crop draws its growth rate from. */
export const GROWS_CROPS_TAG = 'minecraft:grows_crops';

/**
 * The blocks a crop accepts under it, for a host that answers no tags.
 *
 * Both crop tags hold farmland and nothing else in vanilla; the tags are the source of truth
 * and this is only reached when the stack declares no such tag.
 */
export const FARMLAND_NAMES: ReadonlySet<string> = new Set(['farmland']);

/** The blocks a sapling, a flower or a tall plant accepts under it. */
export const SOIL_NAMES: ReadonlySet<string> = new Set([
    'dirt',
    'coarse_dirt',
    'rooted_dirt',
    'grass_block',
    'podzol',
    'mycelium',
    'farmland',
    'moss_block',
    'pale_moss_block',
    'mud',
    'muddy_mangrove_roots'
]);

/**
 * How likely one random tick advances a crop.
 *
 * Java weights this by the farmland's moisture and by whether the rows beside
 * the crop are planted. The moisture half is in the block state, so it is
 * used; the row bonus needs the whole neighborhood and is left out, which
 * makes a crop on dry farmland grow at the documented floor rate.
 */
export const cropGrowthChance = (world: WorldActions, block: HookBlock): number => {
    const below = world.getBlock(offset(block.position, 'down'));
    if (below === undefined) return 0;
    const grows = world.hasBlockTag?.(below, GROWS_CROPS_TAG) ?? FARMLAND_NAMES.has(bareName(below.identifier));
    if (!grows) return 0;
    if (world.lightLevel(offset(block.position, 'up')) < MIN_CROP_LIGHT) return 0;
    const moisture = stateNumber(below, 'moisturized_amount');
    return moisture > 0 ? 1 / 4 : 1 / 8;
};

/**
 * Advances a counter state by one when the chance comes up.
 *
 * @param state - The state holding the counter, such as `growth`.
 * @param max - The value the counter stops at.
 * @param chance - The chance this tick advances it, 1 for always.
 * @returns True when the counter moved.
 */
export const advanceCounter = (
    world: WorldActions,
    block: HookBlock,
    state: string,
    max: number,
    chance: number
): boolean => {
    const value = stateNumber(block, state);
    if (value >= max) return false;
    if (chance < 1 && world.random() >= chance) return false;
    setStates(world, block, { [state]: value + 1 });
    return true;
};

/**
 * How far a leaf block may be from a log, through other leaves, before it decays.
 *
 * Java's number, read out of `LeavesBlock` in the pinned 26.3 server jar.
 * `DECAY_DISTANCE` is 7 there and `decaying` removes a leaf whose `distance`
 * state has reached it, so 6 is the last distance that survives. Java carries
 * `distance` as a block state and propagates it: `updateDistance` sets it to
 * one more than the smallest of the six neighbors', counting a block in
 * `#minecraft:prevents_nearby_leaf_decay` as 0 and anything that is not a leaf
 * as 7. That tag resolves to `#minecraft:logs`, which is every `_log`, `_wood`,
 * `_stem` and `_hyphae` and their stripped forms. The fixed point of the
 * propagation is the breadth-first distance from the nearest log through
 * leaves, so the search below computes the same answer without a state to
 * store.
 *
 * It was 4, which is Bedrock's. The trees here are built from Java's
 * `worldgen/feature` data, and Java's `TreeFeature.updateLeaves` writes
 * distances out to 6 from the trunk, so 4 condemned the outer rings of every
 * canopy the generator placed.
 *
 * @javaSource LeavesBlock.DECAY_DISTANCE
 */
export const MAX_LEAF_DISTANCE = 6;

/**
 * Whether an identifier names a log, which is what holds leaves up.
 *
 * Java asks `#minecraft:prevents_nearby_leaf_decay`, which is `#minecraft:logs`
 * and expands to every `_log`, `_wood`, `_stem` and `_hyphae`, stripped forms
 * included. `mushroom_stem` carries the suffix and is not in the tag, so it is
 * named out.
 */
export const isLogName = (identifier: string): boolean => {
    const name = bareName(identifier);
    if (name === 'mushroom_stem') return false;
    return name.endsWith('_log') || name.endsWith('_wood') || name.endsWith('_stem') || name.endsWith('_hyphae');
};

/** What a block is to the leaf search: a log holds the canopy up, a leaf passes the search on. */
const enum CanopyKind {
    Other,
    Log,
    Leaves
}

/** The classification of each identifier the search has met, since the same few come up thousands of times a tick. */
const canopyKinds = new Map<string, CanopyKind>();

const canopyKindOf = (identifier: string): CanopyKind => {
    let kind = canopyKinds.get(identifier);
    if (kind === undefined) {
        // Java counts any `LeavesBlock`, which Bedrock spells `azalea_leaves_flowered` once.
        kind = isLogName(identifier)
            ? CanopyKind.Log
            : bareName(identifier).includes('leaves')
              ? CanopyKind.Leaves
              : CanopyKind.Other;
        canopyKinds.set(identifier, kind);
    }
    return kind;
};

/** What the block at a position is to the leaf search. One the server cannot read counts as a log. */
const canopyKindAt = (world: WorldActions, x: number, y: number, z: number): CanopyKind => {
    const state = blockStateAt(world, x, y, z);
    return state === undefined ? CanopyKind.Log : canopyKindOf(state.identifier);
};

/** How many places {@link trunks} has along x and along z. */
const TRUNK_SPAN = 64;

/**
 * Where the last search from a leaf in each 4 by 4 columns found its log, as x, y and z.
 *
 * A canopy hangs on the same trunk for as long as it stands, so the next leaf to ask can walk
 * straight there instead of looking in every direction. Nothing has to drop a trunk that was cut
 * or that stands in another world. The walk reads each block it passes, so such a trunk costs a few
 * reads and changes no answer.
 */
const trunks = new Int32Array(3 * TRUNK_SPAN ** 2);

/** Where in {@link trunks} a leaf's columns are. */
const trunkSlotOf = (x: number, z: number): number =>
    3 * (((x >> 2) & (TRUNK_SPAN - 1)) * TRUNK_SPAN + ((z >> 2) & (TRUNK_SPAN - 1)));

/**
 * Whether the straight way from a leaf to a remembered trunk, along x, then z, then y, comes to a
 * log through leaves alone in {@link MAX_LEAF_DISTANCE} steps. It is one of the ways the search
 * tries, so a log found on it answers the search. Finding none answers nothing.
 */
const walksToTrunk = (world: WorldActions, x: number, y: number, z: number, slot: number): boolean => {
    const trunkX = trunks[slot]!;
    const trunkY = trunks[slot + 1]!;
    const trunkZ = trunks[slot + 2]!;
    if (Math.abs(trunkX - x) + Math.abs(trunkZ - z) > MAX_LEAF_DISTANCE) return false;

    let atX = x;
    let atY = y;
    let atZ = z;
    for (let distance = 1; distance <= MAX_LEAF_DISTANCE; distance += 1) {
        if (atX !== trunkX) atX += Math.sign(trunkX - atX);
        else if (atZ !== trunkZ) atZ += Math.sign(trunkZ - atZ);
        else if (atY !== trunkY) atY += Math.sign(trunkY - atY);
        else return false;

        const kind = canopyKindAt(world, atX, atY, atZ);
        if (kind !== CanopyKind.Leaves) return kind === CanopyKind.Log;
    }
    return false;
};

/** The six face steps as x, y, z triples; the search is order-independent, so the order is free. */
const NEIGHBOR_STEPS = [0, -1, 0, 0, 1, 0, 0, 0, -1, 0, 0, 1, -1, 0, 0, 1, 0, 0];

/** Cells per axis of the visited grid: the reach on each side of the leaf, and the leaf itself. */
const GRID_SPAN = 2 * MAX_LEAF_DISTANCE + 1;

const cellOf = (dx: number, dy: number, dz: number): number =>
    ((dx + MAX_LEAF_DISTANCE) * GRID_SPAN + (dy + MAX_LEAF_DISTANCE)) * GRID_SPAN + (dz + MAX_LEAF_DISTANCE);

/** Which search last reached each cell; a cell is visited when it holds the current epoch, so nothing is cleared between searches. */
const visited = new Uint16Array(GRID_SPAN ** 3);
let visitedEpoch = 0;

/**
 * The leaves the running search reached, in order, as x, y and z offsets from the one it started
 * at. A search is over before the next one starts, so they all use this.
 */
const reached = new Int8Array(3 * GRID_SPAN ** 3);

/**
 * Whether a log near enough to hold a leaf block up is within
 * {@link MAX_LEAF_DISTANCE} of it.
 *
 * Breadth first through leaves only, so leaves hanging off a trunk keep each
 * other alive and a floating canopy does not. A position the server cannot
 * read counts as holding the leaf up, which is the answer in
 * {@link MAX_LEAF_DISTANCE}'s terms: the search cannot prove the canopy is
 * orphaned without the chunk next door, and Java never has to decide, because
 * `LevelAccessor.getBlockState` loads it. Guessing the other way strips the
 * canopy off every tree on the edge of the loaded world. `BlockPhysics` makes
 * the same assumption about ground it cannot read.
 */
export const hasNearbyLog = (world: WorldActions, block: HookBlock): boolean => {
    const { x, y, z } = block.position;
    const slot = trunkSlotOf(x, z);
    if (walksToTrunk(world, x, y, z, slot)) return true;

    visitedEpoch += 1;
    if (visitedEpoch === 0xffff) {
        visited.fill(0);
        visitedEpoch = 1;
    }
    visited[cellOf(0, 0, 0)] = visitedEpoch;

    reached[0] = 0;
    reached[1] = 0;
    reached[2] = 0;
    let head = 0;
    let tail = 3;
    for (let distance = 1; distance <= MAX_LEAF_DISTANCE; distance += 1) {
        // What this round appends is one step further out, and waits for the next round.
        for (const end = tail; head < end; head += 3) {
            const fx = reached[head]!;
            const fy = reached[head + 1]!;
            const fz = reached[head + 2]!;
            for (let step = 0; step < NEIGHBOR_STEPS.length; step += 3) {
                const dx = fx + NEIGHBOR_STEPS[step]!;
                const dy = fy + NEIGHBOR_STEPS[step + 1]!;
                const dz = fz + NEIGHBOR_STEPS[step + 2]!;
                const cell = cellOf(dx, dy, dz);
                if (visited[cell] === visitedEpoch) continue;
                visited[cell] = visitedEpoch;

                const kind = canopyKindAt(world, x + dx, y + dy, z + dz);
                if (kind === CanopyKind.Log) {
                    trunks[slot] = x + dx;
                    trunks[slot + 1] = y + dy;
                    trunks[slot + 2] = z + dz;
                    return true;
                }
                if (kind !== CanopyKind.Leaves) continue;
                reached[tail] = dx;
                reached[tail + 1] = dy;
                reached[tail + 2] = dz;
                tail += 3;
            }
        }
    }
    return false;
};

/** How one of Java's `GrowingPlantHeadBlock`s grows, as the 26.3 server jar sets it. */
export interface GrowingPlantHead {
    /** Which way the plant grows: `down` for cave vines, `up` for kelp. */
    readonly direction: BlockFace;
    /** The Bedrock state carrying Java's `AGE`. */
    readonly ageState: string;
    /** Java's `growPerTickProbability`. */
    readonly chance: number;
    /** Whether a bare block name belongs to the same plant, head or body. */
    readonly isPart: (name: string) => boolean;
    /** Java's `canGrowInto`, over the block the head would grow into. */
    readonly canGrowInto: (name: string) => boolean;
    /** The head that grows, as an identifier and its states, from the old head's. */
    readonly grownHead: (
        world: WorldActions,
        head: HookBlock,
        age: number
    ) => { readonly identifier: string; readonly states: HookBlock['states'] };
    /**
     * Whether the plant holds a water source, Java's `LiquidBlockContainer` for kelp. Bedrock keeps
     * that water in the liquid layer, so a grown head without it renders as an air pocket. The
     * water is a source whatever the head grew into.
     *
     * @javaSee KelpBlock.getFluidState
     */
    readonly holdsWater?: boolean;
    /** What the old head becomes once a new head is below or above it, when that differs. */
    readonly bodyOf?: (head: HookBlock) => string | undefined;
    /** What a body becomes once it is the head again, when that differs: `bodyOf` backwards. */
    readonly headOf?: (body: HookBlock) => string | undefined;
}

/**
 * Java's `GrowingPlantHeadBlock.MAX_AGE`: a head at this age no longer takes a random tick.
 *
 * @javaSource GrowingPlantHeadBlock.MAX_AGE
 */
export const GROWING_PLANT_MAX_AGE = 25;

/**
 * Java's `GrowingPlantHeadBlock.randomTick`: a head younger than 25 grows one block in its
 * direction at its plant's chance, into a block its plant can grow into, and the new head is
 * one year older. A body block, one with more of the plant beyond it, never grows: Bedrock keeps
 * head and body under one identifier where Java has two blocks, so the position decides.
 *
 * @javaSource GrowingPlantHeadBlock.randomTick
 * @returns True when the plant grew.
 */
export const growPlantHead = (world: WorldActions, block: HookBlock, plant: GrowingPlantHead): boolean => {
    const { x, y, z } = block.position;
    const step = FACE_STEPS[plant.direction];
    const next = blockStateAt(world, x + step.x, y + step.y, z + step.z);
    if (next === undefined || plant.isPart(bareName(next.identifier))) return false;

    const age = stateNumber(block, plant.ageState);
    if (age >= GROWING_PLANT_MAX_AGE) return false;
    if (world.random() >= plant.chance) return false;
    if (!plant.canGrowInto(bareName(next.identifier))) return false;

    const target = offset(block.position, plant.direction);
    const grown = plant.grownHead(world, block, Math.min(age + 1, GROWING_PLANT_MAX_AGE));
    world.setBlock(target, grown.identifier, grown.states);
    if (plant.holdsWater === true) world.setLiquid?.(target, 'minecraft:water', { liquid_depth: 0 });
    const body = plant.bodyOf?.(block);
    if (body !== undefined && body !== block.identifier) world.setBlock(block.position, body, block.states);
    world.notifyNeighbors(target);
    return true;
};

/**
 * Java's `GrowingPlantBodyBlock.updateShape`: a body whose plant beyond it is gone becomes the
 * head, at an age drawn afresh as `GrowingPlantHeadBlock.getStateForPlacement` draws it, so a cut
 * plant can grow again. Bedrock keeps head and body under one identifier, so a block was the body
 * when the neighbor it grows toward was more of the plant before the change, which only a host
 * that reports the neighbor's previous state can say.
 *
 * @param world - The world the plant is in.
 * @param block - The plant block whose neighbor changed.
 * @param plant - How the plant grows.
 * @param change - The face that changed, with the neighbor after the change and, when the host
 *   knows it, before.
 * @returns True when the block became the head.
 * @javaSource GrowingPlantBodyBlock.updateShape
 * @javaSee GrowingPlantHeadBlock.getStateForPlacement(Lnet/minecraft/util/RandomSource;)Lnet/minecraft/world/level/block/state/BlockState;
 */
export const becomeHeadWhenCut = (
    world: WorldActions,
    block: HookBlock,
    plant: GrowingPlantHead,
    change: { readonly face: BlockFace; readonly neighbor: HookBlock; readonly previous?: HookBlock | undefined }
): boolean => {
    if (change.face !== plant.direction || change.previous === undefined) return false;
    if (!plant.isPart(bareName(change.previous.identifier))) return false;
    if (plant.isPart(bareName(change.neighbor.identifier))) return false;
    const identifier = plant.headOf?.(block) ?? block.identifier;
    world.setBlock(block.position, identifier, {
        ...block.states,
        [plant.ageState]: randomInt(world, GROWING_PLANT_MAX_AGE)
    });
    return true;
};
