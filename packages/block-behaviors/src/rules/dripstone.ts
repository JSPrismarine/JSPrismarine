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
import { isSolidSupport } from './support';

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
 * @javaSource SpeleothemBlock.spawnFallingStalactite
 */
export const fallStalactite = (world: WorldActions, block: HookBlock): number => {
    if (tipDirectionOf(block) !== 'down' || canDripstoneSurvive(world, block, 'down')) return 0;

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
 * The chance a random tick drips water from a stalactite under a water source.
 *
 * @javaSee PointedDripstoneBlock.WATER_TRANSFER_PROBABILITY_PER_RANDOM_TICK
 */
export const WATER_DRIP_CHANCE = 0.17578125;

/**
 * The chance a random tick drips lava from a stalactite under a lava source.
 *
 * @javaSee PointedDripstoneBlock.LAVA_TRANSFER_PROBABILITY_PER_RANDOM_TICK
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
    found: (block: HookBlock) => boolean
): BlockPosition | undefined => {
    for (let step = 1; step <= DRIP_STEPS; step += 1) {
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
export const javaCauldronOf = (block: HookBlock): JavaBlockState | undefined => {
    if (bareName(block.identifier) !== 'cauldron') return undefined;
    const java = bedrockBlockStateToJava(block.identifier, block.states);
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
