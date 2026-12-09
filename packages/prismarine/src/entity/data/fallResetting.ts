/**
 * Which moves end a fall by passing through a block: one of `#minecraft:fall_damage_resetting`,
 * such as a ladder, a cobweb or a sweet berry bush, or one that holds the body, as a cobweb, a
 * sweet berry bush and powder snow do through `Entity.makeStuckInBlock`. Each block of the tag
 * resets a fall through its full cube, which is the shape Java tests in both releases.
 */
import type { EntityPosition } from '@jsprismarine/entities';
import { isRecord } from '@jsprismarine/entities';
import { readsSince } from '@jsprismarine/packs/javaDataTarget';

import type { ContentBlock, ContentPosition } from '../../content/world/adapter';
import { clipView } from '../../item/viewHit';
import { FULL_CUBE, clipShape } from '../../world/shapeClip';
import type { Axis, Point } from '../../world/shapeClip';
import type { DataEntity } from './DataEntity';
import { squaredDistance } from './DataEntity';
import type { EntityBox } from './facts';

/** The block tag whose blocks end a fall a body passes through. */
export const FALL_DAMAGE_RESETTING_TAG = 'minecraft:fall_damage_resetting';

/**
 * 26.4 resets a fall whenever the move's ray from the feet clips a block of
 * {@link FALL_DAMAGE_RESETTING_TAG} the body passes through, in `Entity.onInsideBlock`, and drops
 * the long-fall raycast 26.3's `Entity.move` makes. First measured in 26.4 Pre-Release 1, data
 * version 5131.
 *
 * @javaSee Entity.move
 */
export const SINCE_FALL_RESET_INSIDE_BLOCK = 5131;

/**
 * The squared length a 26.3 move needs before `Entity.move` casts its ray: one block a tick.
 *
 * @javaSource Entity.move
 */
const LONG_FALL_SQR = 1;

/**
 * How far 26.3's ray reaches along the move at most.
 *
 * @javaSource Entity.move
 */
const LONG_FALL_REACH = 8;

/**
 * How far inside its box `Entity.checkInsideBlocks` shrinks a body before it asks which blocks
 * the box passes, so a body standing on a block or against one is not inside it.
 *
 * @javaSource Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I
 */
const INSIDE_DEFLATE = 1e-5;

/** Bedrock's name for the cobweb. */
const COBWEB = 'minecraft:web';
const SWEET_BERRY_BUSH = 'minecraft:sweet_berry_bush';
const POWDER_SNOW = 'minecraft:powder_snow';

/**
 * The living bodies a sweet berry bush lets through without holding them.
 *
 * @javaSource SweetBerryBushBlock.entityInside
 */
const BERRY_BUSH_PASSERS: ReadonlySet<string> = new Set(['minecraft:fox', 'minecraft:bee']);

/**
 * The body no block holds: the wither's `makeStuckInBlock` does nothing.
 *
 * @javaSource WitherBoss.makeStuckInBlock
 */
const NEVER_STUCK = 'minecraft:wither';

/** The blocks a fall reads. */
export interface FallBlocks {
    /** The block in a cell, or undefined where the world is not loaded. */
    blockAt(cell: ContentPosition): ContentBlock | undefined;
    /** The liquid in a cell's second layer, where Bedrock keeps a waterlogged block's water. */
    liquidAt?(cell: ContentPosition): ContentBlock | undefined;
    /** Whether a block is in {@link FALL_DAMAGE_RESETTING_TAG}. */
    resetsFall(identifier: string): boolean;
}

/** The parts of a world {@link fallBlocksOf} reads. */
export interface FallWorld {
    get(at: ContentPosition): ContentBlock | undefined;
    liquid?(at: ContentPosition): ContentBlock | undefined;
}

/** The block tags {@link fallBlocksOf} reads, as the built content holds them. */
export interface FallTags {
    includes(kind: 'block', tag: string, identifier: string): boolean;
}

/**
 * The blocks a fall reads from a world and the content's block tags, which the runtime builds
 * once for its mobs and its store players.
 *
 * @param world - The world's blocks.
 * @param tags - The content's tags, read each time, since a reload replaces them.
 */
export const fallBlocksOf = (world: FallWorld, tags: () => FallTags): FallBlocks => ({
    blockAt: (cell) => world.get(cell),
    liquidAt: (cell) => world.liquid?.(cell),
    resetsFall: (identifier) => tags().includes('block', FALL_DAMAGE_RESETTING_TAG, identifier)
});

/** A body as the blocks that can hold it see it. */
export interface StuckBody {
    /** The entity type, such as `minecraft:fox`. */
    readonly identifier: string;
    /** The box, centered on the feet. */
    readonly box: EntityBox;
    /**
     * The blocks the type's `minecraft:block_movement_slowdown_immunity` lists, Bedrock's form of
     * the spider's and the frostbite's own `makeStuckInBlock`, which skip the cobweb and powder
     * snow.
     */
    readonly immuneTo: readonly string[];
    /** Whether the body is a player flying, which `Player.makeStuckInBlock` leaves alone. */
    readonly flying: boolean;
}

/**
 * The blocks an entity's `minecraft:block_movement_slowdown_immunity` lists, which no such block
 * slows or holds.
 */
export const slowdownImmunitiesOf = (entity: Pick<DataEntity, 'instance'>): readonly string[] => {
    const immunity = entity.instance.componentParams('minecraft:block_movement_slowdown_immunity');
    if (!isRecord(immunity) || !Array.isArray(immunity.blocks)) return [];
    return immunity.blocks.filter((block): block is string => typeof block === 'string');
};

/**
 * An entity as the blocks that can hold it see it, for {@link insideBlocksReset}.
 *
 * @param entity - The entity.
 * @param flying - Whether it is a player flying.
 */
export const stuckBodyOf = (
    entity: Pick<DataEntity, 'identifier' | 'facts' | 'instance'>,
    flying = false
): StuckBody => ({
    identifier: entity.identifier,
    box: entity.facts.box,
    immuneTo: slowdownImmunitiesOf(entity),
    flying
});

/**
 * Whether a block that a living body's box passes holds the body, as the block's `entityInside`
 * calls `Entity.makeStuckInBlock`: a cobweb holds every body, a sweet berry bush every one but a
 * fox and a bee, and powder snow one whose feet end the move in powder snow. A type whose
 * slowdown immunity lists the block, the wither and a flying player are never held.
 *
 * @param block - The block the box passes.
 * @param body - The body.
 * @param feetBlock - The block the feet end the move in, Java's `getInBlockState`.
 * @javaSource WebBlock.entityInside
 * @javaSource SweetBerryBushBlock.entityInside
 * @javaSource PowderSnowBlock.entityInside
 * @javaSource Player.makeStuckInBlock
 */
const holds = (block: string, body: StuckBody, feetBlock: string | undefined): boolean => {
    if (body.flying || body.identifier === NEVER_STUCK || body.immuneTo.includes(block)) return false;
    if (block === COBWEB) return true;
    if (block === SWEET_BERRY_BUSH) return !BERRY_BUSH_PASSERS.has(body.identifier);
    return block === POWDER_SNOW && feetBlock === POWDER_SNOW;
};

/**
 * The legs `Entity.checkInsideBlocks` walks a move in: one along each axis the move went, the
 * vertical one first, then the horizontal one the body meant to go further along first, so a
 * diagonal move tests the blocks of an L rather than of the straight line. A move that went
 * nowhere is one leg that stays put.
 *
 * @param from - Where the feet were before the move.
 * @param to - Where the move put them.
 * @param wanted - The movement the body asked for before collisions, Java's
 *   `axisDependentOriginalMovement`; the move itself when left out.
 * @javaSource Entity.checkInsideBlocks(Ljava/util/List;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;)V
 * @javaSource Direction.axisStepOrder
 */
export const insideLegsOf = (
    from: EntityPosition,
    to: EntityPosition,
    wanted: Point = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }
): [from: EntityPosition, to: EntityPosition][] => {
    if (squaredDistance(from, to) <= 0) return [[from, to]];
    const order: readonly Axis[] = Math.abs(wanted.x) < Math.abs(wanted.z) ? ['y', 'z', 'x'] : ['y', 'x', 'z'];
    const legs: [EntityPosition, EntityPosition][] = [];
    let at = from;
    for (const axis of order) {
        const step = to[axis] - from[axis];
        if (step === 0) continue;
        const next = { ...at, [axis]: at[axis] + step };
        legs.push([at, next]);
        at = next;
    }
    return legs;
};

/**
 * The cells a box passes on one leg, as `BlockGetter.forEachBlockIntersectedBetween` visits them
 * for a box shrunk by {@link INSIDE_DEFLATE}. A leg runs along one axis, so the box sweeps a box.
 */
const cellsPassed = (from: EntityPosition, to: EntityPosition, box: EntityBox): ContentPosition[] => {
    const half = box.width / 2;
    const lowX = Math.floor(Math.min(from.x, to.x) - half + INSIDE_DEFLATE);
    const highX = Math.floor(Math.max(from.x, to.x) + half - INSIDE_DEFLATE);
    const lowY = Math.floor(Math.min(from.y, to.y) + INSIDE_DEFLATE);
    const highY = Math.floor(Math.max(from.y, to.y) + box.height - INSIDE_DEFLATE);
    const lowZ = Math.floor(Math.min(from.z, to.z) - half + INSIDE_DEFLATE);
    const highZ = Math.floor(Math.max(from.z, to.z) + half - INSIDE_DEFLATE);
    const cells: ContentPosition[] = [];
    for (let x = lowX; x <= highX; x += 1)
        for (let y = lowY; y <= highY; y += 1) for (let z = lowZ; z <= highZ; z += 1) cells.push({ x, y, z });
    return cells;
};

/**
 * Whether 26.3's `Entity.move` resets a fall before the move counts: a body already falling that
 * moves a block or more in a tick casts a ray from its feet along the move, up to eight blocks,
 * and a block of {@link FALL_DAMAGE_RESETTING_TAG} or water on the ray ends the fall. The ray
 * meets water at its surface, as `ClipContext.Fluid.WATER` asks. From
 * {@link SINCE_FALL_RESET_INSIDE_BLOCK} on, the move casts no such ray.
 *
 * @param from - Where the feet were before the move.
 * @param to - Where the move put them.
 * @param falling - Whether the body had a fall in progress before the move.
 * @param blocks - The blocks the ray reads.
 * @param dataVersion - The data version of the Java release the world runs; undefined runs 26.3's.
 * @javaSource Entity.move
 */
export const longFallResets = (
    from: EntityPosition,
    to: EntityPosition,
    falling: boolean,
    blocks: FallBlocks,
    dataVersion: number | undefined
): boolean => {
    if (readsSince(dataVersion, SINCE_FALL_RESET_INSIDE_BLOCK) || !falling) return false;
    const squared = squaredDistance(from, to);
    if (squared < LONG_FALL_SQR) return false;
    const length = Math.sqrt(squared);
    const reach = Math.min(length, LONG_FALL_REACH) / length;
    const end = {
        x: from.x + (to.x - from.x) * reach,
        y: from.y + (to.y - from.y) * reach,
        z: from.z + (to.z - from.z) * reach
    };
    const hit = clipView(
        from,
        end,
        {
            // `ClipContext.Block.FALLDAMAGE_RESETTING`: a block of the tag is a full cube, any
            // other block nothing.
            blockAt: (cell) => {
                const block = blocks.blockAt(cell);
                return block && { ...block, shape: blocks.resetsFall(block.identifier) ? FULL_CUBE : [] };
            },
            liquidAt: (cell) => blocks.liquidAt?.(cell)
        },
        'water'
    );
    return hit !== undefined;
};

/**
 * Whether the blocks a living body passes in a move end its fall, as `Entity.checkInsideBlocks`
 * walks them after the move: each cell the box passes is asked once, on the first leg of
 * {@link insideLegsOf} that reaches it. A block that holds the body ends the fall in both
 * releases, as `Entity.makeStuckInBlock` calls `resetFallDistance`. From
 * {@link SINCE_FALL_RESET_INSIDE_BLOCK} on, `Entity.onInsideBlock` also ends it at a block of
 * {@link FALL_DAMAGE_RESETTING_TAG} the leg's ray from the feet clips; before it,
 * `onInsideBlock` does nothing.
 *
 * @param from - Where the feet were before the move.
 * @param to - Where the move put them.
 * @param body - The body that moved.
 * @param blocks - The blocks the body passes.
 * @param dataVersion - The data version of the Java release the world runs; undefined runs 26.3's.
 * @param wanted - The movement the body asked for before collisions; the move itself when left out.
 * @javaSource Entity.onInsideBlock
 * @javaSee Entity.makeStuckInBlock
 */
export const insideBlocksReset = (
    from: EntityPosition,
    to: EntityPosition,
    body: StuckBody,
    blocks: FallBlocks,
    dataVersion: number | undefined,
    wanted?: Point
): boolean => {
    const clips = readsSince(dataVersion, SINCE_FALL_RESET_INSIDE_BLOCK);
    const feetBlock = blocks.blockAt({ x: Math.floor(to.x), y: Math.floor(to.y), z: Math.floor(to.z) })?.identifier;
    const visited = new Set<string>();
    for (const [legFrom, legTo] of insideLegsOf(from, to, wanted)) {
        for (const cell of cellsPassed(legFrom, legTo, body.box)) {
            const key = `${cell.x},${cell.y},${cell.z}`;
            if (visited.has(key)) continue;
            visited.add(key);
            const block = blocks.blockAt(cell)?.identifier;
            if (block === undefined) continue;
            if (holds(block, body, feetBlock)) return true;
            if (clips && blocks.resetsFall(block) && clipShape(legFrom, legTo, cell, FULL_CUBE) !== undefined)
                return true;
        }
    }
    return false;
};
