/**
 * Pointed dripstone and the blocks shaped like it, Java's `SpeleothemBlock`.
 *
 * Bedrock spells Java's `tip_direction` as `hanging` (true for a stalactite, whose tip points
 * down) and Java's `tip_merge` thickness as `merge`. Each segment of a column takes its
 * thickness from the segments in front of and behind it, so a column reads base, middle,
 * frustum, tip from the block it grows out of to its point.
 */
import type { BlockPosition, HookBlock } from '@jsprismarine/blocks';
import { bedrockBlockStateToJava } from '@jsprismarine/mapping';
import type { JavaBlockState } from '@jsprismarine/mapping';

import { offset } from '../geometry';
import { AIR } from '../identifiers';
import { bareName, hasState, stateBoolean, stateString } from '../state';
import type { WorldActions } from '../world';
import { fluidAt, NETHER } from './fluid';
import { isSolidSupport, popBlock } from './support';

/** The state Bedrock keeps a segment's thickness in. */
export const DRIPSTONE_THICKNESS = 'dripstone_thickness';

/** Which way a segment's tip points. */
export type TipDirection = 'up' | 'down';

/** Bedrock's thickness values, Java's `DripstoneThickness` with `tip_merge` spelled `merge`. */
export type DripstoneThickness = 'tip' | 'merge' | 'frustum' | 'middle' | 'base';

/** Whether a block is a segment of a column, which is what having a thickness means. */
export const isDripstone = (block: HookBlock | undefined): block is HookBlock =>
    block !== undefined && hasState(block, DRIPSTONE_THICKNESS);

/** The way a segment's tip points. */
export const tipDirectionOf = (block: HookBlock): TipDirection => (stateBoolean(block, 'hanging') ? 'down' : 'up');

const reverse = (direction: TipDirection): TipDirection => (direction === 'up' ? 'down' : 'up');

/**
 * Whether a block is a segment, of any kind, pointing a given way. Java asks the
 * `#minecraft:speleothems` tag, which holds the blocks that have a thickness.
 *
 * @javaSource SpeleothemBlock.isSpeleothemWithDirection
 */
const isSegmentPointing = (block: HookBlock | undefined, direction: TipDirection): block is HookBlock =>
    isDripstone(block) && tipDirectionOf(block) === direction;

/** Whether a block is a segment of one kind pointing a given way. */
const isSameSegmentPointing = (
    block: HookBlock | undefined,
    kind: string,
    direction: TipDirection
): block is HookBlock => isSegmentPointing(block, direction) && block.identifier === kind;

/**
 * Whether a segment pointing `tip` can stay at a position: the block behind its base holds it, or
 * is another segment of its kind pointing the same way.
 *
 * @javaSource SpeleothemBlock.isValidSpeleothemPlacement
 */
export const canDripstoneSurvive = (world: WorldActions, block: HookBlock, tip: TipDirection): boolean => {
    const behind = offset(block.position, reverse(tip));
    return isSolidSupport(world, behind) || isSameSegmentPointing(world.getBlock(behind), block.identifier, tip);
};

/**
 * The state Bedrock keeps an icicle's `attached` in, Java's `IcicleBlock.ATTACHED`.
 *
 * @javaSee IcicleBlock.ATTACHED
 */
export const ATTACHED_BIT = 'attached_bit';

/**
 * Whether a segment pointing `tip` starts its column: the block behind its base is not one of its
 * kind, whichever way that block points.
 *
 * @javaSource SpeleothemBlock.isStalactiteStartPos
 * @javaSource SpeleothemBlock.isStalagmiteStartPos
 */
export const startsColumn = (world: WorldActions, block: HookBlock, tip: TipDirection): boolean =>
    world.getBlock(offset(block.position, reverse(tip)))?.identifier !== block.identifier;

/**
 * The way a new segment points: the way the placer is not looking, or the other way when only
 * that one has support.
 *
 * @param looking - The vertical direction the placer looks nearest to.
 * @returns Undefined when neither way has support, which refuses the placement.
 * @javaSource SpeleothemBlock.calculateTipDirection
 */
export const placedTipDirection = (
    world: WorldActions,
    block: HookBlock,
    looking: TipDirection
): TipDirection | undefined => {
    const preferred = reverse(looking);
    if (canDripstoneSurvive(world, block, preferred)) return preferred;
    const other = reverse(preferred);
    return canDripstoneSurvive(world, block, other) ? other : undefined;
};

/**
 * A segment's thickness from its neighbors along the column.
 *
 * A segment whose tip meets an opposing tip merges with it. One with a segment in front of it
 * that is itself a tip is the frustum behind that tip, and one further back is the middle,
 * or the base when nothing of the column is behind it.
 *
 * @param mergeOpposingTips - Whether a tip meeting an opposing tip merges, which Java turns off
 *   for a sneaking placer and keeps for a segment that is already merged.
 * @javaSource SpeleothemBlock.calculateSpeleothemThickness
 */
export const dripstoneThickness = (
    world: WorldActions,
    block: HookBlock,
    tip: TipDirection,
    mergeOpposingTips: boolean
): DripstoneThickness => {
    const base = reverse(tip);
    const inFront = world.getBlock(offset(block.position, tip));
    if (isSameSegmentPointing(inFront, block.identifier, base)) {
        return !mergeOpposingTips && stateString(inFront, DRIPSTONE_THICKNESS) !== 'merge' ? 'tip' : 'merge';
    }
    if (!isSegmentPointing(inFront, tip)) return 'tip';

    const inFrontThickness = stateString(inFront, DRIPSTONE_THICKNESS);
    if (inFrontThickness === 'tip' || inFrontThickness === 'merge') return 'frustum';
    const behind = world.getBlock(offset(block.position, base));
    return isSegmentPointing(behind, tip) ? 'middle' : 'base';
};

/** The entity a falling block becomes, Java's `FallingBlockEntity`. */
export const FALLING_BLOCK = 'minecraft:falling_block';

/** The most a falling stalactite's tip hurts, Java's `setHurtsEntities(damage, 40)`. */
export const STALACTITE_MAX_DAMAGE = 40;

/** The fewest blocks Java counts a falling column as when it sizes the tip's damage. */
const STALACTITE_MIN_SIZE = 6;

/**
 * Brings down a stalactite that lost what held it, with every segment hanging from it down to
 * its tip, each as a falling block entity.
 *
 * Each entity carries the segment's states and says it breaks into its item where it lands,
 * since a falling stalactite has nothing above it to hang from there. The tip also hurts what
 * it lands in, by the column's length (at least six) for each block fallen, up to
 * {@link STALACTITE_MAX_DAMAGE}. A segment that still has its support stays put, since the
 * tick may be stale.
 *
 * @returns The number of segments that fell.
 * @javaSource SpeleothemBlock.tick
 */
export const fallStalactite = (world: WorldActions, block: HookBlock): number => {
    if (tipDirectionOf(block) !== 'down' || canDripstoneSurvive(world, block, 'down')) return 0;
    return spawnFallingStalactite(world, block);
};

/**
 * Brings down a stalactite from a segment, with every segment hanging from it down to its tip,
 * whether or not the segment still has its support.
 *
 * @returns The number of segments that fell.
 * @javaSource SpeleothemBlock.spawnFallingStalactite
 */
const spawnFallingStalactite = (world: WorldActions, block: HookBlock): number => {
    const fallen: HookBlock[] = [];
    let segment: HookBlock | undefined = block;
    while (isSegmentPointing(segment, 'down')) {
        const thickness = stateString(segment, DRIPSTONE_THICKNESS);
        const tip = thickness === 'tip' || thickness === 'merge';
        const size = Math.max(1 + block.position.y - segment.position.y, STALACTITE_MIN_SIZE);
        // Java's `FallingBlockEntity.fall` takes the block out and spawns the entity in the
        // middle of its cell; the neighbors hear about it once the whole column is out.
        world.setBlock(segment.position, AIR, undefined, false);
        const { x, y, z } = segment.position;
        world.spawnEntity({ x: x + 0.5, y, z: z + 0.5 }, FALLING_BLOCK, {
            block: segment.identifier,
            states: segment.states,
            breaks_on_landing: true,
            ...(tip ? { hurts: { per_block: size, max: STALACTITE_MAX_DAMAGE, cause: 'stalactite' } } : {})
        });
        fallen.push(segment);
        if (tip) break;
        segment = world.getBlock(offset(segment.position, 'down'));
    }
    for (const gone of fallen) world.notifyNeighbors(gone.position);
    return fallen.length;
};

/**
 * The steps a drip takes past its start, `findBlockVertical`'s 11 iterations counting the start:
 * the longest column a drip climbs to its root and the farthest a drop falls to a cauldron.
 */
const DRIP_STEPS = 10;

/**
 * The chance a random tick drips water from a stalactite under a water source, which 26.4 keeps in
 * the water's fluid properties and 26.3 in `PointedDripstoneBlock`.
 *
 * @javaSee Fluids.WATER
 */
export const WATER_DRIP_CHANCE = 0.17578125;

/**
 * The chance a random tick drips lava from a stalactite under a lava source, kept beside the
 * water's.
 *
 * @javaSee Fluids.LAVA
 */
export const LAVA_DRIP_CHANCE = 0.05859375;

/** The fluids that drip from a stalactite. */
export type DripFluid = 'water' | 'lava';

const isPointedDripstone = (block: HookBlock | undefined): block is HookBlock =>
    block !== undefined && bareName(block.identifier) === 'pointed_dripstone';

/** Whether a block is pointed dripstone hanging tip down. */
const isStalactite = (block: HookBlock | undefined): block is HookBlock =>
    isPointedDripstone(block) && tipDirectionOf(block) === 'down';

/**
 * The first block within {@link DRIP_STEPS} of a position, going up or down, that `found`
 * accepts, past blocks that `through` lets the walk go on through.
 *
 * @javaSource SpeleothemBlock.findBlockVertical
 */
const findVertical = (
    world: WorldActions,
    from: BlockPosition,
    direction: TipDirection,
    through: (block: HookBlock, at: BlockPosition) => boolean,
    found: (block: HookBlock) => boolean,
    steps = DRIP_STEPS
): BlockPosition | undefined => {
    for (let step = 1; step <= steps; step += 1) {
        const at = offset(from, direction, step);
        const block = world.getBlock(at);
        if (block === undefined) return undefined;
        if (found(block)) return at;
        if (!through(block, at)) return undefined;
    }
    return undefined;
};

/**
 * Whether a drop falls through a block: air, or a block that is not a full cube, holds no fluid
 * and leaves the middle of the block open.
 *
 * Java asks whether the block's collision shape meets a column four pixels wide down its middle.
 * The world reports no collision shapes, so a sturdy middle on the block's top or bottom face
 * stands in for a shape that meets the column.
 *
 * @javaSource PointedDripstoneBlock.canDripThrough
 */
const canDripThrough = (world: WorldActions, block: HookBlock, at: BlockPosition): boolean => {
    if (block.identifier === AIR) return true;
    if (world.isFullCube?.(block) ?? isSolidSupport(world, at)) return false;
    if (fluidAt(world, at) !== undefined) return false;
    return !(
        world.isFaceSturdy?.(block, 'up', 'center') === true || world.isFaceSturdy?.(block, 'down', 'center') === true
    );
};

/** The fluid a stalactite drips and where it comes from. */
interface DripSource {
    /** The block above the one the stalactite hangs from. */
    readonly at: BlockPosition;
    readonly fluid: DripFluid;
    /** Whether the water is mud's, which dries into clay. */
    readonly mud: boolean;
}

/**
 * What a stalactite drips: the source fluid in the block above the one it hangs from, or water
 * from mud there outside a dimension where water evaporates.
 *
 * @javaSource PointedDripstoneBlock.getFluidAboveStalactite
 * @javaSource PointedDripstoneBlock.findRootBlock
 */
const dripSourceOf = (world: WorldActions, stalactite: HookBlock): DripSource | undefined => {
    const root = findVertical(world, stalactite.position, 'up', isStalactite, (block) => !isPointedDripstone(block));
    if (root === undefined) return undefined;
    const at = offset(root, 'up');
    const above = world.getBlock(at);
    if (above !== undefined && bareName(above.identifier) === 'mud' && stalactite.dimension !== NETHER) {
        return { at, fluid: 'water', mud: true };
    }
    const fluid = fluidAt(world, at);
    return fluid?.source === true ? { at, fluid: fluid.kind, mud: false } : undefined;
};

/**
 * The tip of the stalactite a segment belongs to.
 *
 * @javaSource SpeleothemBlock.findTip
 */
const tipOf = (world: WorldActions, stalactite: HookBlock): BlockPosition | undefined => {
    const isTip = (block: HookBlock): boolean =>
        isPointedDripstone(block) && stateString(block, DRIPSTONE_THICKNESS, 'tip') === 'tip';
    if (isTip(stalactite)) return stalactite.position;
    return findVertical(world, stalactite.position, 'down', isStalactite, isTip);
};

/**
 * A cauldron as Java names it: an empty `cauldron`, or a `water_cauldron`, `lava_cauldron` or
 * `powder_snow_cauldron` with the level it holds. Bedrock keeps one block with a fill level and
 * a liquid, and the mapping knows which levels stand for which of Java's.
 */
export const javaCauldronOf = (block: Pick<HookBlock, 'identifier' | 'states'>): JavaBlockState | undefined => {
    if (bareName(block.identifier) !== 'cauldron') return undefined;
    // Each of Java's three levels is two of Bedrock's, so an odd level, which an older world or
    // another server may have saved, reads as the Java level it is part of rather than as empty.
    const fill = Number(block.states['fill_level'] ?? 0);
    const states = fill % 2 === 1 ? { ...block.states, fill_level: fill + 1 } : block.states;
    const java = bedrockBlockStateToJava(block.identifier, states);
    return java.kind === 'mapped' ? java.java : undefined;
};

/**
 * Whether a cauldron takes a drop of a fluid from a stalactite: an empty one takes water or lava,
 * and one holding water takes more water. Lava and powder snow take nothing.
 *
 * @javaSource CauldronBlock.canReceiveStalactiteDrip
 * @javaSource LayeredCauldronBlock.canReceiveStalactiteDrip
 */
export const cauldronTakesDrip = (block: HookBlock, fluid: DripFluid): boolean => {
    const java = javaCauldronOf(block);
    return java?.name === 'minecraft:cauldron' || (java?.name === 'minecraft:water_cauldron' && fluid === 'water');
};

/** What a stalactite's random tick dripped: mud it dried, or the cauldron it will fill. */
export type DripTransfer =
    | { readonly kind: 'clay'; readonly at: BlockPosition }
    | { readonly kind: 'cauldron'; readonly at: BlockPosition; readonly delay: number };

/**
 * A stalactite's random tick drips the fluid above it, at the chance of that fluid, from the
 * segment it hangs by. Mud dries into clay; otherwise a cauldron under the tip that takes the
 * fluid is given a tick 50 ticks plus its distance below the tip later, when the drop lands.
 *
 * @param roll - The random tick's draw in [0, 1).
 * @param takesDrip - Whether the block below the tip is a cauldron that takes the fluid.
 * @javaSource PointedDripstoneBlock.maybeTransferFluid
 * @javaSource PointedDripstoneBlock.findFillableCauldronBelowStalactiteTip
 */
export const transferDripstoneFluid = (
    world: WorldActions,
    stalactite: HookBlock,
    roll: number,
    takesDrip: (block: HookBlock, fluid: DripFluid) => boolean
): DripTransfer | undefined => {
    if (roll > WATER_DRIP_CHANCE) return undefined;
    if (!isStalactite(stalactite) || isPointedDripstone(world.getBlock(offset(stalactite.position, 'up')))) {
        return undefined;
    }
    const source = dripSourceOf(world, stalactite);
    if (source === undefined) return undefined;
    if (roll >= (source.fluid === 'water' ? WATER_DRIP_CHANCE : LAVA_DRIP_CHANCE)) return undefined;
    const tip = tipOf(world, stalactite);
    if (tip === undefined) return undefined;
    if (source.mud) {
        world.setBlock(source.at, 'minecraft:clay');
        world.notifyNeighbors(source.at);
        return { kind: 'clay', at: source.at };
    }
    const cauldron = findVertical(
        world,
        tip,
        'down',
        (block, at) => canDripThrough(world, block, at),
        (block) => takesDrip(block, source.fluid)
    );
    if (cauldron === undefined) return undefined;
    const delay = 50 + (tip.y - cauldron.y);
    world.scheduleTick(cauldron, delay);
    return { kind: 'cauldron', at: cauldron, delay };
};

/**
 * The fluid a stalactite over a cauldron drips into it: the fluid above the first free hanging
 * tip within ten blocks up, through blocks a drop falls through.
 *
 * @javaSource PointedDripstoneBlock.findStalactiteTipAboveCauldron
 * @javaSource PointedDripstoneBlock.getCauldronFillFluidType
 * @javaSource SpeleothemBlock.isFreeHangingStalactite
 */
export const dripOverCauldron = (world: WorldActions, cauldron: BlockPosition): DripFluid | undefined => {
    const tip = findVertical(
        world,
        cauldron,
        'up',
        (block, at) => canDripThrough(world, block, at),
        (block) =>
            isStalactite(block) &&
            stateString(block, DRIPSTONE_THICKNESS, 'tip') === 'tip' &&
            fluidAt(world, block.position) === undefined
    );
    const stalactite = tip === undefined ? undefined : world.getBlock(tip);
    return stalactite === undefined ? undefined : dripSourceOf(world, stalactite)?.fluid;
};

/**
 * The chance a random tick grows a speleothem.
 *
 * @javaSee SpeleothemBlock.randomTick
 */
export const SPELEOTHEM_GROWTH_CHANCE = 0.011377778;

/** How a kind of speleothem grows: the block it grows from, its longest stalactite, and its rules. */
interface SpeleothemGrowth {
    /** The Java block a stalactite must hang from to grow. */
    readonly base: string;
    /**
     * Java's growth length: the tip is looked for within this many blocks of the top, counting
     * the top, so a stalactite this long still grows one more.
     */
    readonly maxLength: number;
    /** Whether a water source must sit on top of the block it hangs from. */
    readonly needsWater: boolean;
    /** Whether a block stops the search for where a stalagmite grows below. */
    readonly blocksScan: (world: WorldActions, block: HookBlock, at: BlockPosition) => boolean;
    /**
     * Whether a stalagmite may grow under the tip, which Java's `getNaturalGrowthDirections` holds
     * as `UP` beside `DOWN`. A kind that only grows its stalactite draws no coin for the way.
     */
    readonly growsStalagmites: boolean;
    /** Whether a tip that grows into an opposing tip merges with it, Java's `shouldMergeTips`. */
    readonly mergesTips: boolean;
    /** A further rule the segment a stalactite hangs by has to meet to grow. */
    readonly canGrow?: (world: WorldActions, start: HookBlock) => boolean;
}

/** The block light above which an icicle melts. */
export const ICICLE_MELT_LIGHT = 4;

/** The Java block tag of the blocks that melt an icicle one or two blocks above them. */
export const MELTS_ICICLE_ABOVE_TAG = 'minecraft:melts_icicle_above';

/** Whether a block melts an icicle above it; a stack without the tag names magma, its only entry. */
const meltsIcicleAbove = (world: WorldActions, block: HookBlock | undefined): boolean =>
    block !== undefined &&
    (world.hasBlockTag?.(block, MELTS_ICICLE_ABOVE_TAG) ?? bareName(block.identifier) === 'magma');

/**
 * Whether an icicle at a position melts: water evaporates in its dimension, the block light at it
 * is above {@link ICICLE_MELT_LIGHT}, or a block one or two below it melts icicles.
 *
 * @javaSource IcicleBlock.wouldMelt
 * @javaSource IcicleBlock.isTooBright
 * @javaSource IcicleBlock.isAboveMeltingBlock
 */
export const icicleWouldMelt = (world: WorldActions, block: HookBlock): boolean => {
    const at = block.position;
    if (world.waterEvaporates?.() ?? block.dimension === NETHER) return true;
    if ((world.blockLight?.(at) ?? world.lightLevel(at)) > ICICLE_MELT_LIGHT) return true;
    return (
        meltsIcicleAbove(world, world.getBlock(offset(at, 'down'))) ||
        meltsIcicleAbove(world, world.getBlock(offset(at, 'down', 2)))
    );
};

/**
 * Melts an icicle segment that does not start its column where it would melt: a stalagmite, or a
 * tip with something under it, breaks with its drops, and any other stalactite segment brings
 * itself and everything hanging from it down as falling blocks.
 *
 * @returns Whether it melted, which ends the random tick before any growth.
 * @javaSource IcicleBlock.randomTick
 * @javaSource IcicleBlock.isStartPos
 */
export const meltIcicle = (world: WorldActions, block: HookBlock): boolean => {
    const tip = tipDirectionOf(block);
    if (startsColumn(world, block, tip) || !icicleWouldMelt(world, block)) return false;
    const thickness = stateString(block, DRIPSTONE_THICKNESS);
    const isTip = thickness === 'tip' || thickness === 'merge';
    const below = world.getBlock(offset(block.position, 'down'));
    if (tip === 'up' || (isTip && below !== undefined && below.identifier !== AIR)) {
        popBlock(world, block);
    } else {
        spawnFallingStalactite(world, block);
    }
    return true;
};

/**
 * Pointed dripstone grows from a dripstone block under water to seven blocks, its stalagmite search
 * stopped by what a drop does not fall through; a sulfur spike grows from sulfur to two. An icicle
 * grows from packed ice to four, only down, only where it would not melt, and stops at an opposing
 * tip instead of merging with it.
 *
 * @javaSource PointedDripstoneBlock.canGrow
 * @javaSource PointedDripstoneBlock.blocksStalagmiteScan
 * @javaSource SpeleothemBlock.getMaxGrowthLength
 * @javaSource SulfurSpikeBlock.getMaxGrowthLength
 * @javaSource IcicleBlock.getMaxGrowthLength
 * @javaSource IcicleBlock.getNaturalGrowthDirections
 * @javaSource IcicleBlock.shouldMergeTips
 * @javaSource IcicleBlock.canGrow
 */
const SPELEOTHEM_GROWTH: Readonly<Record<string, SpeleothemGrowth>> = {
    pointed_dripstone: {
        base: 'minecraft:dripstone_block',
        maxLength: 7,
        needsWater: true,
        blocksScan: (world, block, at) => !canDripThrough(world, block, at),
        growsStalagmites: true,
        mergesTips: true
    },
    sulfur_spike: {
        base: 'minecraft:sulfur',
        maxLength: 2,
        needsWater: false,
        blocksScan: () => false,
        growsStalagmites: true,
        mergesTips: true
    },
    icicle: {
        base: 'minecraft:packed_ice',
        maxLength: 4,
        needsWater: false,
        blocksScan: () => false,
        growsStalagmites: false,
        mergesTips: false,
        canGrow: (world, start) => !icicleWouldMelt(world, start)
    }
};

const javaNameOf = (block: HookBlock | undefined): string | undefined => {
    if (block === undefined) return undefined;
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    return java.kind === 'mapped' ? java.java.name : undefined;
};

/**
 * Whether a block is a tip, not a merged one, of a kind pointing a way.
 *
 * @javaSource SpeleothemBlock.isUnmergedTipWithDirection
 */
const isUnmergedTip = (block: HookBlock | undefined, kind: string, direction: TipDirection): boolean =>
    isSameSegmentPointing(block, kind, direction) && stateString(block, DRIPSTONE_THICKNESS, 'tip') === 'tip';

/**
 * Whether a tip may grow a way: into air, or into a tip of its kind pointing back, which it merges
 * with. A block holding fluid stops it.
 *
 * @javaSource SpeleothemBlock.canTipGrow
 */
const canTipGrow = (world: WorldActions, kind: string, tip: BlockPosition, direction: TipDirection): boolean => {
    const at = offset(tip, direction);
    if (fluidAt(world, at) !== undefined) return false;
    const block = world.getBlock(at);
    if (block === undefined) return false;
    return block.identifier === AIR || isUnmergedTip(block, kind, reverse(direction));
};

/**
 * Puts a segment of a kind at a position, waterlogged where water stood.
 *
 * @javaSource SpeleothemBlock.createSpeleothem
 */
const createSpeleothem = (
    world: WorldActions,
    kind: string,
    at: BlockPosition,
    direction: TipDirection,
    thickness: DripstoneThickness
): void => {
    const wet = fluidAt(world, at)?.kind === 'water';
    world.setBlock(at, kind, { hanging: direction === 'down', [DRIPSTONE_THICKNESS]: thickness });
    if (wet) world.setLiquid?.(at, 'minecraft:water', { liquid_depth: 0 });
    world.notifyNeighbors(at);
};

/**
 * Grows a tip a block a way: into a tip pointing back it merges, both becoming merged tips, when
 * its kind merges tips, and into air or water it adds a new tip.
 *
 * @javaSource SpeleothemBlock.grow
 * @javaSource SpeleothemBlock.createMergedTips
 */
const growTip = (
    world: WorldActions,
    kind: string,
    growth: SpeleothemGrowth,
    from: BlockPosition,
    direction: TipDirection
): void => {
    const at = offset(from, direction);
    const block = world.getBlock(at);
    if (block === undefined) return;
    if (growth.mergesTips && isUnmergedTip(block, kind, reverse(direction))) {
        // The tip met points back: a stalagmite under a stalactite growing down, and the other way.
        const stalactite = direction === 'down' ? offset(at, 'up') : at;
        createSpeleothem(world, kind, stalactite, 'down', 'merge');
        createSpeleothem(world, kind, offset(stalactite, 'down'), 'up', 'merge');
        return;
    }
    if (block.identifier === AIR || bareName(block.identifier) === 'water') {
        createSpeleothem(world, kind, at, direction, 'tip');
    }
};

/**
 * Grows a stalagmite under a stalactite's tip: down through up to ten blocks, the first stalagmite
 * tip that can grow grows up, or the first block with a stalagmite's support below and no water
 * under it takes a new one. Fluid, or a block the kind's scan stops at, ends the search.
 *
 * @javaSource SpeleothemBlock.growStalagmiteBelow
 * @javaSource SpeleothemBlock.isValidSpeleothemPlacement
 */
const growStalagmiteBelow = (world: WorldActions, kind: string, growth: SpeleothemGrowth, tip: BlockPosition): void => {
    for (let step = 1; step <= DRIP_STEPS; step += 1) {
        const at = offset(tip, 'down', step);
        if (fluidAt(world, at) !== undefined) return;
        const block = world.getBlock(at);
        if (block === undefined) return;
        if (isUnmergedTip(block, kind, 'up') && canTipGrow(world, kind, at, 'up')) {
            growTip(world, kind, growth, at, 'up');
            return;
        }
        const below = offset(at, 'down');
        const supported = isSolidSupport(world, below) || isSameSegmentPointing(world.getBlock(below), kind, 'up');
        if (supported && fluidAt(world, below)?.kind !== 'water') {
            growTip(world, kind, growth, below, 'up');
            return;
        }
        if (growth.blocksScan(world, block, at)) return;
    }
};

/**
 * A speleothem's random tick, from the segment a stalactite hangs by: at its chance, a stalactite
 * hanging from the block its kind grows on, with water on top of that for dripstone, shorter than
 * its longest and with a free tip, grows. A coin decides whether the tip grows down or a
 * stalagmite grows under it; a kind that grows no stalagmites always grows its tip.
 *
 * @param roll - The random tick's growth draw in [0, 1).
 * @param down - Tosses the coin, drawn only when it grows a kind that also grows stalagmites:
 *   true grows the stalactite's tip, false the stalagmite below.
 * @returns Whether it grew.
 * @javaSource SpeleothemBlock.randomTick
 * @javaSource SpeleothemBlock.growStalactiteOrStalagmiteIfPossible
 * @javaSource SpeleothemBlock.canGrow
 * @javaSource SpeleothemBlock.isStalactiteStartPos
 */
export const growSpeleothem = (world: WorldActions, block: HookBlock, roll: number, down: () => boolean): boolean => {
    const growth = SPELEOTHEM_GROWTH[bareName(block.identifier)];
    if (growth === undefined || roll >= SPELEOTHEM_GROWTH_CHANCE) return false;
    const kind = block.identifier;
    if (!isSameSegmentPointing(block, kind, 'down')) return false;
    const above = offset(block.position, 'up');
    if (isSameSegmentPointing(world.getBlock(above), kind, 'down')) return false;
    if (javaNameOf(world.getBlock(above)) !== growth.base) return false;
    if (growth.needsWater) {
        const water = fluidAt(world, offset(block.position, 'up', 2));
        if (water?.kind !== 'water' || !water.source) return false;
    }
    if (growth.canGrow !== undefined && !growth.canGrow(world, block)) return false;
    const isTip = (candidate: HookBlock): boolean =>
        candidate.identifier === kind && stateString(candidate, DRIPSTONE_THICKNESS, 'tip') === 'tip';
    const tip = isTip(block)
        ? block.position
        : findVertical(
              world,
              block.position,
              'down',
              (candidate) => isSameSegmentPointing(candidate, kind, 'down'),
              isTip,
              growth.maxLength - 1
          );
    if (tip === undefined || fluidAt(world, tip) !== undefined) return false;
    if (!isUnmergedTip(world.getBlock(tip), kind, 'down') || !canTipGrow(world, kind, tip, 'down')) return false;
    if (!growth.growsStalagmites || down()) growTip(world, kind, growth, tip, 'down');
    else growStalagmiteBelow(world, kind, growth, tip);
    return true;
};
