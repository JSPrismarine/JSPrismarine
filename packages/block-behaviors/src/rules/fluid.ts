/**
 * Water and lava flow, including the slope search that sends a stream toward
 * the nearest drop instead of spreading evenly across a flat floor.
 */
import type { BlockFace, BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { bedrockHasCollisionOf, bedrockLiquidReactionOf, isWashedAway } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava, javaBlockFluidKindOf } from '@jsprismarine/mapping';

import { HORIZONTAL_FACES, offset, opposite } from '../geometry';
import type { HorizontalFace } from '../geometry';
import {
    AIR,
    COBBLESTONE,
    FLOWING_LAVA,
    FLOWING_WATER,
    isAir,
    isLava,
    isLiquid,
    isLiquidSource,
    isWater,
    LAVA,
    OBSIDIAN,
    STONE,
    WATER
} from '../identifiers';
import { bareName, stateNumber } from '../state';
import type { WorldActions } from '../world';
import { HORIZONTAL_STEPS, NO_HOLE, SlopeSearch } from './slopeSearch';
import type { SlopeCells } from './slopeSearch';

/** The largest horizontal `liquid_depth` the flowing blocks carry. */
export const MAX_LIQUID_DEPTH = 7;

/** The dimension whose lava uses the faster spread rate. */
export const NETHER = 'minecraft:nether';

/** Game ticks between water spread steps. */
export const WATER_SPREAD_TICKS = 5;

/** Game ticks between lava spread steps outside the nether. */
export const LAVA_SPREAD_TICKS = 30;

/** Game ticks between lava spread steps in the nether. */
export const NETHER_LAVA_SPREAD_TICKS = 10;

/** How much depth one horizontal step costs for the liquid and dimension. */
export const depthStep = (identifier: string, dimension: string): number =>
    ratesFor(isLava(identifier) ? 'lava' : 'water', dimension).dropOff;

/** The scheduled delay for one fluid's next spread step in a dimension. */
export const spreadTicks = (identifier: string, dimension: string): number =>
    ratesFor(isLava(identifier) ? 'lava' : 'water', dimension).tickDelay;

/** What lava turns into when water reaches it. */
export const lavaWaterProduct = (lava: HookBlock, fromAbove: boolean): string | undefined => {
    if (!isLava(lava.identifier)) return undefined;
    if (isLiquidSource(lava.identifier)) return OBSIDIAN;
    return fromAbove ? STONE : COBBLESTONE;
};

/** Turns lava to rock where adjacent water reaches it. */
export const applyLavaWaterReaction = (world: WorldActions, lava: HookBlock): BlockFace | undefined => {
    const faces: readonly BlockFace[] = ['up', ...HORIZONTAL_FACES];
    for (const face of faces) {
        if (!holdsWater(world, offset(lava.position, face))) continue;
        const product = lavaWaterProduct(lava, face === 'up');
        if (product === undefined) return undefined;
        world.setBlock(lava.position, product);
        world.playSound(lava.position, 'random.fizz');
        world.notifyNeighbors(lava.position);
        return face;
    }
    return undefined;
};

/** A liquid's source and flow state as represented by Bedrock block states. */
export interface LiquidState {
    /** Whether the block contains water or lava. */
    readonly kind: 'water' | 'lava';
    /** The amount carried by the flowing state, from 1 through 8. */
    readonly amount: number;
    /** Whether the liquid is falling from above. */
    readonly falling: boolean;
    /** Whether this is a source block. */
    readonly source: boolean;
}

/** Per dimension rates copied from `WaterFluid` and `LavaFluid`. */
interface FluidRates {
    readonly dropOff: number;
    readonly slopeFindDistance: number;
    readonly tickDelay: number;
}

/** Reads a liquid block's kind, depth, falling state, and source state. */
export const liquidStateOf = (block: Pick<HookBlock, 'identifier' | 'states'> | undefined): LiquidState | undefined => {
    if (block === undefined) return undefined;

    if (!isLiquid(block.identifier)) {
        const mapped = bedrockBlockStateToJava(block.identifier, block.states);
        if (mapped.kind !== 'mapped') return undefined;
        const kind = javaBlockFluidKindOf(mapped.java);
        return kind === 'empty' ? undefined : { kind, amount: 8, falling: false, source: true };
    }

    const kind = isLava(block.identifier) ? 'lava' : 'water';
    const depth = stateNumber(block, 'liquid_depth');
    const falling = depth >= 8;
    const level = depth & 7;
    if (isLiquidSource(block.identifier) && !falling && level === 0) {
        return { kind, amount: 8, falling: false, source: true };
    }
    return { kind, amount: falling && level === 0 ? 8 : 8 - level, falling, source: false };
};

/**
 * The fluid at a position, from its block or from the liquid layer behind it.
 *
 * Java's `BlockState.getFluidState` answers for a waterlogged block with a water source, and
 * every rule that asks a neighbor what fluid it holds asks that. Bedrock keeps that water in the
 * position's second layer, so a block whose own state holds no fluid falls back to it.
 *
 * @javaSee BlockBehaviour$BlockStateBase.getFluidState
 */
export const fluidAt = (world: WorldActions, at: BlockPosition): LiquidState | undefined =>
    fluidOfBlockAt(world, world.getBlock(at), at);

/**
 * {@link fluidAt} for a caller that has already read the block at the position, so the block is
 * not read a second time.
 *
 * @param block - What `world.getBlock(at)` returned.
 * @javaSee BlockBehaviour$BlockStateBase.getFluidState
 */
export const fluidOfBlockAt = (
    world: WorldActions,
    block: HookBlock | undefined,
    at: BlockPosition
): LiquidState | undefined => liquidStateOf(block) ?? liquidStateOf(world.getLiquid?.(at));

/**
 * Whether a position holds water that lava reacts to: a water block, or a waterlogged block's
 * water in the liquid layer.
 */
const holdsWater = (world: WorldActions, at: BlockPosition): boolean => {
    const block = world.getBlock(at);
    if (block !== undefined && isWater(block.identifier)) return true;
    return liquidStateOf(world.getLiquid?.(at))?.kind === 'water';
};

/** Encodes a Java fluid state as one of Bedrock's source and flowing blocks. */
const fluidBlockOf = (state: LiquidState): { readonly identifier: string; readonly depth: number } => {
    if (state.source) return { identifier: state.kind === 'water' ? WATER : LAVA, depth: 0 };
    const depth = 8 - Math.min(state.amount, 8) + (state.falling ? 8 : 0);
    return {
        identifier: state.kind === 'water' ? FLOWING_WATER : FLOWING_LAVA,
        depth
    };
};

/** The `liquid_depth` a falling fluid's own block has, Java's `LiquidBlock` level 8. */
const FALLING_DEPTH = 8;

/**
 * The block Java's `Level.removeBlock(pos, false)` leaves where it takes a block out: the block of
 * the fluid the position holds, which is `FluidState.createLegacyBlock`, or air where it holds
 * none. A waterlogged block leaves its water source, as do the blocks that always hold water, such
 * as kelp and bubble columns.
 *
 * @param block - The block at the position.
 * @param liquid - What the position's liquid layer holds, where Bedrock keeps a waterlogged
 *   block's water.
 * @returns The block to write, or undefined where the block already is its fluid's own block, as
 *   a water or lava block is, so removing it changes nothing.
 * @javaSource Level.removeBlock
 */
export const removedBlockOf = (
    block: Pick<HookBlock, 'identifier' | 'states'>,
    liquid: Pick<HookBlock, 'identifier' | 'states'> | undefined
): { readonly identifier: string; readonly states: Readonly<Record<string, number>> } | undefined => {
    if (isLiquid(block.identifier)) {
        // Java's `LiquidBlock.getFluidState` answers every falling depth with the one falling
        // fluid, whose own block has depth 8, so only a deeper falling block changes.
        const depth = stateNumber(block, 'liquid_depth');
        const own = Math.min(depth, FALLING_DEPTH);
        return own === depth ? undefined : { identifier: block.identifier, states: { liquid_depth: own } };
    }
    const fluid = liquidStateOf(block) ?? liquidStateOf(liquid);
    if (fluid === undefined) return isAir(block.identifier) ? undefined : { identifier: AIR, states: {} };
    const left = fluidBlockOf(fluid);
    return { identifier: left.identifier, states: { liquid_depth: left.depth } };
};

/** Whether two fluid states would write the same block state. */
const sameState = (a: LiquidState | undefined, b: LiquidState | undefined): boolean =>
    a?.kind === b?.kind && a?.amount === b?.amount && a?.falling === b?.falling && a?.source === b?.source;

const WATER_RATES: FluidRates = { dropOff: 1, slopeFindDistance: 4, tickDelay: WATER_SPREAD_TICKS };
const LAVA_RATES: FluidRates = { dropOff: 2, slopeFindDistance: 2, tickDelay: LAVA_SPREAD_TICKS };
const NETHER_LAVA_RATES: FluidRates = { dropOff: 1, slopeFindDistance: 4, tickDelay: NETHER_LAVA_SPREAD_TICKS };

/** The Java spread depth, hole-search distance, and tick delay in a dimension. */
const ratesFor = (kind: LiquidState['kind'], dimension: string): FluidRates => {
    if (kind === 'water') return WATER_RATES;
    return dimension === NETHER ? NETHER_LAVA_RATES : LAVA_RATES;
};

/** Whether a block's collision shape fills the cell, with conservative host fallbacks. */
const isFullCube = (world: WorldActions, block: HookBlock | undefined): boolean => {
    if (block === undefined) return true;
    if (isAir(block.identifier) || isLiquid(block.identifier)) return false;
    if (world.isFullCube !== undefined) return world.isFullCube(block);
    if (world.hasSturdyTopFace !== undefined) return !isWashedAway(block.identifier) && world.hasSturdyTopFace(block);
    return !isWashedAway(block.identifier);
};

/** What a fluid does to a block, by the host's rule when it has one and Bedrock's data otherwise. */
const liquidReaction = (world: WorldActions, block: HookBlock) =>
    world.liquidReactionOf?.(block) ?? bedrockLiquidReactionOf(block.identifier);

/** Whether a fluid is allowed to occupy a block's cell. */
const canFluidOccupy = (world: WorldActions, block: HookBlock | undefined): boolean => {
    if (block === undefined) return false;
    const reaction = liquidReaction(world, block);
    return reaction !== undefined && reaction !== 'blocking';
};

/**
 * Whether a block keeps its place and holds water beside itself, Java's `LiquidBlockContainer`.
 * Only a host that can write the second layer has one.
 */
const isWaterContainer = (world: WorldActions, block: HookBlock | undefined): boolean =>
    block !== undefined && world.setLiquid !== undefined && (world.holdsWater?.(block) ?? false);

/**
 * What the fluid rules ask about the block in a cell. The block's state decides all of it.
 *
 * A fluid looks at a few dozen cells each time it ticks. A host that keeps one of these per block
 * state, made by {@link fluidCellOf}, answers for a cell with a lookup; see
 * {@link WorldActions.fluidCells}.
 */
export interface FluidCell {
    /** A block in the state. It stands for every block in it, so its position need not be the cell's. */
    readonly block: HookBlock;
    /** The fluid the state itself holds, by {@link liquidStateOf}. */
    readonly fluid: LiquidState | undefined;
    /** Whether its collision shape fills the cell. */
    readonly fullCube: boolean;
    /** Whether it collides with nothing, so it closes no face of the cell. */
    readonly shapeless: boolean;
    /** Whether a flowing fluid may take its place: it is no full cube and does not dam the fluid. */
    readonly yields: boolean;
    /** Whether it keeps its place and holds water beside itself; see {@link WorldActions.holdsWater}. */
    readonly holdsWater: boolean;
    /**
     * Whether it is ground a new source may form on, Java's `BlockStateBase.isSolid`. Where the
     * host cannot say, the full cube test answers, which misses the solid blocks that are not
     * cubes, such as soul sand and slabs.
     *
     * @javaSee BlockBehaviour$BlockStateBase.isSolid
     */
    readonly solid: boolean;
}

/** A world's cells as the fluid rules read them. */
export interface FluidCells {
    /** The block's side of a cell, or undefined when the position is not loaded. */
    at(x: number, y: number, z: number): FluidCell | undefined;
    /** The fluid of the liquid a cell holds besides its block, or undefined when it holds none. */
    liquidAt(x: number, y: number, z: number): LiquidState | undefined;
}

/**
 * Works out what the fluid rules ask about a block from what the host says of it.
 *
 * @param world - The host, whose shape, reaction and container answers are read.
 * @param block - A block in the state to describe.
 */
export const fluidCellOf = (world: WorldActions, block: HookBlock): FluidCell => {
    const fullCube = isFullCube(world, block);
    return {
        block,
        fluid: liquidStateOf(block),
        fullCube,
        shapeless: bedrockHasCollisionOf(block.identifier) === false,
        yields: !fullCube && canFluidOccupy(world, block),
        holdsWater: isWaterContainer(world, block),
        solid: world.isSolid?.(block) ?? fullCube
    };
};

/** The cells of a host that keeps none: each is read and described once, for as long as nothing is written. */
class ReadCells implements FluidCells {
    private readonly cells = new Map<string, FluidCell | undefined>();
    private readonly liquids = new Map<string, LiquidState | undefined>();

    public constructor(private readonly world: WorldActions) {}

    public at(x: number, y: number, z: number): FluidCell | undefined {
        const key = `${x},${y},${z}`;
        if (!this.cells.has(key)) {
            const block = this.world.getBlock({ x, y, z });
            this.cells.set(key, block && fluidCellOf(this.world, block));
        }
        return this.cells.get(key);
    }

    public liquidAt(x: number, y: number, z: number): LiquidState | undefined {
        const key = `${x},${y},${z}`;
        if (!this.liquids.has(key)) this.liquids.set(key, liquidStateOf(this.world.getLiquid?.({ x, y, z })));
        return this.liquids.get(key);
    }
}

/** The world's cells, by the host or read block by block. Asked for again after every write. */
const cellsOf = (world: WorldActions): FluidCells => world.fluidCells?.() ?? new ReadCells(world);

/** {@link fluidAt} over a world's cells. */
const fluidIn = (cells: FluidCells, x: number, y: number, z: number): LiquidState | undefined =>
    cells.at(x, y, z)?.fluid ?? cells.liquidAt(x, y, z);

/**
 * Whether a fluid can move between two neighboring cells, Java's `FlowingFluid.canPassThroughWall`:
 * neither is a full cube, and their shapes leave the face between them open where the host can
 * tell, so a bottom slab keeps its water from the cell below. Java also answers for two empty
 * shapes before it compares any faces.
 *
 * @param face - The side of `from` that `to` is on.
 * @javaSource FlowingFluid.canPassThroughWall
 */
const canPassThroughWall = (
    world: WorldActions,
    from: FluidCell | undefined,
    to: FluidCell | undefined,
    face: BlockFace
): boolean => {
    if (from === undefined || to === undefined || from.fullCube || to.fullCube) return false;
    if (from.shapeless && to.shapeless) return true;
    return world.faceOccludes?.(from.block, to.block, face) !== true;
};

/**
 * Java's `canHoldSpecificFluid`: a container takes only a water source, which is
 * `SimpleWaterloggedBlock.canPlaceLiquid` accepting `Fluids.WATER` alone; anything else holds
 * whatever may enter it.
 */
const canHoldSpecificFluid = (cell: FluidCell, fluid: LiquidState): boolean =>
    !cell.holdsWater || (fluid.kind === 'water' && fluid.source);

/** Java's `0.44444445F`, the height from which lava gives way to water. */
const LAVA_REPLACEABLE_HEIGHT = Math.fround(0.44444445);

/**
 * Whether the fluid already at a position gives way to an incoming one from this direction.
 *
 * Water gives way only to a fluid falling into it that is not water. Lava gives way to water once
 * its height reaches 4/9. Java compares that in floats, where amount 4 is exactly on it, and a lava
 * cell with lava above it counts as full height whatever its amount.
 *
 * @javaSee WaterFluid.canBeReplacedWith
 * @javaSee LavaFluid.canBeReplacedWith
 * @javaSee FlowingFluid.getHeight
 */
const canBeReplacedWith = (
    cells: FluidCells,
    x: number,
    y: number,
    z: number,
    incoming: LiquidState['kind'],
    direction: BlockFace
): boolean => {
    const existing = fluidIn(cells, x, y, z);
    if (existing === undefined) return true;
    if (existing.kind === 'water') return direction === 'down' && incoming !== 'water';
    if (incoming !== 'water') return false;
    const height = fluidIn(cells, x, y + 1, z)?.kind === existing.kind ? 1 : Math.fround(existing.amount / 9);
    return height >= LAVA_REPLACEABLE_HEIGHT;
};

/** Whether a fluid state is a source of the requested kind. */
const isSourceOf = (state: LiquidState | undefined, kind: LiquidState['kind']): boolean =>
    state?.kind === kind && state.source;

/** Whether Java's source conversion rule lets two sources create another. */
const sourceConversionEnabled = (world: WorldActions, kind: LiquidState['kind']): boolean =>
    world.fluidSourceConversion?.(kind) ?? kind === 'water';

/** Recomputes the fluid that belongs at a position from its current neighbors. */
const newLiquidAt = (
    world: WorldActions,
    cells: FluidCells,
    x: number,
    y: number,
    z: number,
    kind: LiquidState['kind'],
    dimension: string
): LiquidState | undefined => {
    const here = cells.at(x, y, z);
    let highestNeighbor = 0;
    let neighborSources = 0;

    for (let side = 0; side < HORIZONTAL_FACES.length; side++) {
        const step = HORIZONTAL_STEPS[side]!;
        const neighborX = x + step.x;
        const neighborZ = z + step.z;
        const beside = cells.at(neighborX, y, neighborZ);
        const neighbor = beside?.fluid ?? cells.liquidAt(neighborX, y, neighborZ);
        if (neighbor?.kind !== kind || !canPassThroughWall(world, here, beside, HORIZONTAL_FACES[side]!)) continue;
        if (neighbor.source) neighborSources++;
        highestNeighbor = Math.max(highestNeighbor, neighbor.amount);
    }

    if (neighborSources >= 2 && sourceConversionEnabled(world, kind)) {
        const below = cells.at(x, y - 1, z);
        if (below !== undefined && (below.solid || isSourceOf(below.fluid ?? cells.liquidAt(x, y - 1, z), kind))) {
            return { kind, amount: 8, falling: false, source: true };
        }
    }

    const above = cells.at(x, y + 1, z);
    const fluidAbove = above?.fluid ?? cells.liquidAt(x, y + 1, z);
    if (fluidAbove?.kind === kind && canPassThroughWall(world, here, above, 'up')) {
        return { kind, amount: 8, falling: true, source: false };
    }

    const amount = highestNeighbor - ratesFor(kind, dimension).dropOff;
    if (amount <= 0) return undefined;
    return { kind, amount, falling: false, source: false };
};

/** Whether fluid may enter the cell `to` at a position from its neighbor `from`, whose `face` it is on. */
const canMaybePassThrough = (
    world: WorldActions,
    cells: FluidCells,
    from: FluidCell | undefined,
    to: FluidCell | undefined,
    x: number,
    y: number,
    z: number,
    face: BlockFace,
    kind: LiquidState['kind']
): to is FluidCell =>
    to !== undefined &&
    (to.yields || to.holdsWater) &&
    !isSourceOf(to.fluid ?? cells.liquidAt(x, y, z), kind) &&
    canPassThroughWall(world, from, to, face);

/**
 * Whether fluid in a cell has an opening to fall through: the same fluid below, or a block the
 * flowing fluid may enter.
 *
 * @javaSee FlowingFluid.isWaterHole
 */
const isHole = (
    world: WorldActions,
    cells: FluidCells,
    here: FluidCell | undefined,
    x: number,
    y: number,
    z: number,
    kind: LiquidState['kind']
): boolean => {
    const below = cells.at(x, y - 1, z);
    if (below === undefined || !canPassThroughWall(world, here, below, 'down')) return false;
    if ((below.fluid ?? cells.liquidAt(x, y - 1, z))?.kind === kind) return true;
    return below.yields && !below.holdsWater;
};

/** The floor around a fluid, as its slope search walks it. */
class FloorCells implements SlopeCells<FluidCell> {
    public constructor(
        private readonly world: WorldActions,
        private readonly cells: FluidCells,
        private readonly at: BlockPosition,
        private readonly kind: LiquidState['kind']
    ) {}

    /** The search follows a flowing fluid, which neither passes through nor falls into a container. */
    public enter(dx: number, dz: number): FluidCell | undefined {
        const { x, y, z } = this.at;
        const cell = this.cells.at(x + dx, y, z + dz);
        if (cell === undefined || !cell.yields || cell.holdsWater) return undefined;
        return isSourceOf(cell.fluid ?? this.cells.liquidAt(x + dx, y, z + dz), this.kind) ? undefined : cell;
    }

    public passes(from: FluidCell, to: FluidCell, side: number): boolean {
        return canPassThroughWall(this.world, from, to, HORIZONTAL_FACES[side]!);
    }

    public isHole(cell: FluidCell, dx: number, dz: number): boolean {
        const { x, y, z } = this.at;
        return isHole(this.world, this.cells, cell, x + dx, y, z + dz, this.kind);
    }
}

const slopes = new SlopeSearch<FluidCell>(
    Math.max(WATER_RATES.slopeFindDistance, LAVA_RATES.slopeFindDistance, NETHER_LAVA_RATES.slopeFindDistance)
);

/** A side a fluid flows to, and the state it takes there. */
interface SpreadSide {
    readonly direction: HorizontalFace;
    readonly next: LiquidState;
}

/**
 * Finds the lowest-scoring horizontal routes toward holes below the fluid, and the fluid state
 * each one receives.
 *
 * `src/rules/fluidSpread.test.ts` compares this with what Java's own `getSpread` answers for a
 * set of small layouts, which the package's `vectors` script records from the pinned jar.
 *
 * @javaSource FlowingFluid.getSpread
 * @javaVerified vectors
 */
const fluidSpreadDirections = (
    world: WorldActions,
    at: BlockPosition,
    kind: LiquidState['kind'],
    dimension: string
): readonly SpreadSide[] => {
    const cells = cellsOf(world);
    const { x, y, z } = at;
    const here = cells.at(x, y, z);
    const open: { readonly side: number; readonly cell: FluidCell; readonly replaceable: boolean }[] = [];
    let fills = false;
    for (let side = 0; side < HORIZONTAL_FACES.length; side++) {
        const step = HORIZONTAL_STEPS[side]!;
        const direction = HORIZONTAL_FACES[side]!;
        const cell = cells.at(x + step.x, y, z + step.z);
        if (!canMaybePassThrough(world, cells, here, cell, x + step.x, y, z + step.z, direction, kind)) continue;
        const replaceable = canBeReplacedWith(cells, x + step.x, y, z + step.z, kind, direction);
        open.push({ side, cell, replaceable });
        if (replaceable) fills = true;
    }
    // Only a side the fluid may replace joins the result, and whether it may reads the world
    // alone, which the searches do not write. With no such side the result is empty whatever the
    // distances come to, so they are not searched for. That is most fluid ticks: a new chunk's
    // settled water, whose sides already hold water of its own kind.
    if (!fills) return [];

    const floor = new FloorCells(world, cells, at, kind);
    const { slopeFindDistance } = ratesFor(kind, dimension);
    const result: SpreadSide[] = [];
    let lowest = NO_HOLE;
    slopes.begin();
    for (const { side, cell, replaceable } of open) {
        const step = HORIZONTAL_STEPS[side]!;
        const next = newLiquidAt(world, cells, x + step.x, y, z + step.z, kind, dimension);
        if (next === undefined || !canHoldSpecificFluid(cell, next)) continue;
        const distance = slopes.distanceFrom(side, cell, floor, slopeFindDistance, lowest);
        if (distance > lowest) continue;
        if (distance < lowest) result.length = 0;
        if (replaceable) result.push({ direction: HORIZONTAL_FACES[side]!, next });
        lowest = distance;
    }
    return result;
};

/** Changes lava to obsidian, cobblestone, stone, or basalt when water reaches it. */
export const applyLavaReactions = (world: WorldActions, at: BlockPosition): boolean => {
    const state = cellsOf(world).at(at.x, at.y, at.z)?.fluid;
    if (state?.kind !== 'lava') return true;

    const overSoulSoil = bareName(world.getBlock(offset(at, 'down'))?.identifier ?? AIR) === 'soul_soil';
    for (const direction of ['down', 'south', 'north', 'east', 'west'] as const) {
        const neighborAt = offset(at, opposite(direction));
        const neighbor = world.getBlock(neighborAt);
        if (holdsWater(world, neighborAt)) {
            const becomes = state.source ? OBSIDIAN : direction === 'down' ? STONE : COBBLESTONE;
            world.setBlock(at, becomes);
            world.playSound(at, 'random.fizz');
            world.notifyNeighbors(at);
            return false;
        }
        if (overSoulSoil && bareName(neighbor?.identifier ?? AIR) === 'blue_ice') {
            world.setBlock(at, 'minecraft:basalt');
            world.playSound(at, 'random.fizz');
            world.notifyNeighbors(at);
            return false;
        }
    }
    return true;
};

/** Writes a new fluid state and asks the host to roll the displaced block's loot. */
const spreadTo = (
    world: WorldActions,
    at: BlockPosition,
    direction: BlockFace,
    target: LiquidState,
    dimension: string
): void => {
    const cell = cellsOf(world).at(at.x, at.y, at.z);
    const existing = cell?.block;
    if (cell?.holdsWater) {
        // `SimpleWaterloggedBlock.placeLiquid`: the block stays, and its water ticks from now on.
        if (fluidAt(world, at) !== undefined) return;
        world.setLiquid?.(at, WATER, { liquid_depth: 0 });
        world.notifyNeighbors(at);
        world.scheduleTick(at, spreadTicks(WATER, dimension), 'fluid');
        return;
    }
    if (target.kind === 'lava' && direction === 'down' && existing !== undefined && isWater(existing.identifier)) {
        world.setBlock(at, STONE);
        world.playSound(at, 'random.fizz');
        return;
    }

    if (existing !== undefined && !isAir(existing.identifier) && !isLiquid(existing.identifier)) {
        const reaction = liquidReaction(world, existing);
        const rolled = world.destroyBlock?.(at, { drops: reaction !== 'broken' }) ?? false;
        if (reaction === 'popped' && !rolled) world.dropItem(at, { identifier: existing.identifier, count: 1 });
    }

    const encoded = fluidBlockOf(target);
    world.setBlock(at, encoded.identifier, { liquid_depth: encoded.depth });
    world.notifyNeighbors(at);
    if (applyLavaReactions(world, at)) {
        world.scheduleTick(at, spreadTicks(encoded.identifier, dimension), 'fluid');
    }
};

/** Counts same-kind source blocks beside one position. */
const sourceNeighborCount = (world: WorldActions, at: BlockPosition, kind: LiquidState['kind']): number => {
    const cells = cellsOf(world);
    let count = 0;
    for (const step of HORIZONTAL_STEPS) {
        if (isSourceOf(fluidIn(cells, at.x + step.x, at.y, at.z + step.z), kind)) count++;
    }
    return count;
};

/** Spreads a fluid to the sides selected by the slope search. */
const spreadToSides = (
    world: WorldActions,
    at: BlockPosition,
    state: LiquidState,
    dimension: string
): HorizontalFace[] => {
    const neighborAmount = state.falling ? 7 : state.amount - ratesFor(state.kind, dimension).dropOff;
    if (neighborAmount <= 0) return [];

    const directions: HorizontalFace[] = [];
    for (const { direction, next } of fluidSpreadDirections(world, at, state.kind, dimension)) {
        spreadTo(world, offset(at, direction), direction, next, dimension);
        directions.push(direction);
    }
    return directions;
};

/** Runs `FlowingFluid.spread`: down first, then toward the lowest sideways holes. */
const spreadFluid = (world: WorldActions, at: BlockPosition, state: LiquidState, dimension: string): SpreadResult => {
    const cells = cellsOf(world);
    const { x, y, z } = at;
    const { kind } = state;
    const here = cells.at(x, y, z);
    const below = cells.at(x, y - 1, z);
    if (
        canMaybePassThrough(world, cells, here, below, x, y - 1, z, 'down', kind) &&
        canBeReplacedWith(cells, x, y - 1, z, kind, 'down')
    ) {
        const nextBelow = newLiquidAt(world, cells, x, y - 1, z, kind, dimension) ?? {
            kind,
            amount: 8,
            falling: true,
            source: false
        };
        if (canHoldSpecificFluid(below, nextBelow)) {
            spreadTo(world, offset(at, 'down'), 'down', { ...nextBelow, falling: true }, dimension);
            const sides = sourceNeighborCount(world, at, kind) >= 3 ? spreadToSides(world, at, state, dimension) : [];
            return { down: true, sides };
        }
    }

    if (state.source || !isHole(world, cells, here, x, y, z, kind)) {
        return { down: false, sides: spreadToSides(world, at, state, dimension) };
    }
    return { down: false, sides: [] };
};

/** The sides and direction a flow step took. */
export interface SpreadResult {
    /** Whether this step flowed downward. */
    readonly down: boolean;
    /** The horizontal faces this step flowed along. */
    readonly sides: readonly HorizontalFace[];
}

/** Whether a fluid can replace a block at a new depth. */
export const canFlowInto = (world: WorldActions, position: BlockPosition, liquid: string, depth: number): boolean => {
    const block = world.getBlock(position);
    if (block === undefined || !canFluidOccupy(world, block)) return false;
    const existing = liquidStateOf(block);
    if (existing === undefined) return true;
    if (isLava(liquid) !== (existing.kind === 'lava')) return true;
    if (existing.source) return false;
    return stateNumber(block, 'liquid_depth') > depth;
};

/** Recomputes a flowing block's depth, removes it when empty, and spreads it. */
export const fluidTick = (world: WorldActions, block: HookBlock): SpreadResult => {
    let state = liquidStateOf(block);
    if (state === undefined || !applyLavaReactions(world, block.position)) return { down: false, sides: [] };

    if (!state.source) {
        const { x, y, z } = block.position;
        const next = newLiquidAt(world, cellsOf(world), x, y, z, state.kind, block.dimension);
        if (next === undefined) {
            world.setBlock(block.position, AIR);
            world.notifyNeighbors(block.position);
            return { down: false, sides: [] };
        }
        if (!sameState(next, state)) {
            state = next;
            const encoded = fluidBlockOf(next);
            world.setBlock(block.position, encoded.identifier, { liquid_depth: encoded.depth });
            world.notifyNeighbors(block.position);
            world.scheduleTick(block.position, spreadTicks(encoded.identifier, block.dimension), 'fluid');
        }
    }
    return spreadFluid(world, block.position, state, block.dimension);
};

/** Schedules a fluid after a neighboring block changed, unless lava already reacted. */
export const fluidNeighborChanged = (world: WorldActions, block: HookBlock): void => {
    if (!applyLavaReactions(world, block.position)) return;
    world.scheduleTick(block.position, spreadTicks(block.identifier, block.dimension), 'fluid');
};

/** Runs one fluid's flow step, returning the directions that received fluid. */
export const spreadLiquid = (world: WorldActions, block: HookBlock): SpreadResult => fluidTick(world, block);
