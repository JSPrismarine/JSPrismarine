/**
 * Where an end gateway sends a traveler, as functions of what the End's chunks hold.
 *
 * Java's `TheEndGatewayBlockEntity` finds a gateway's exit on its first use: it walks out 1024
 * blocks from the gateway along its direction from the origin, steps back past islands and
 * forward past the void until it reaches the edge of the outer islands, picks the end stone in
 * that chunk nearest the origin or builds an island there, and puts the return gateway ten blocks
 * above the tallest block around it. Java reads every chunk it needs with `Level.getChunk`, which
 * loads and generates on the spot. These functions read through a lookup that answers undefined
 * for a chunk that is not loaded, so the caller can take a ticket on what is missing and ask again
 * at a later step, and never wait inside one.
 *
 * @javaSee TheEndGatewayBlockEntity.getPortalPosition
 */
import type { BlockPosition } from '@jsprismarine/blocks';

import type { ChunkCoordinate } from '../ChunkTickets';

/**
 * How long a gateway's beam shows after a use, and how long it refuses the next traveler.
 *
 * @javaSource TheEndGatewayBlockEntity.COOLDOWN_TIME
 */
export const GATEWAY_COOLDOWN_TICKS = 40;

/**
 * How far above the tallest block near the exit the return gateway stands.
 *
 * @javaSource TheEndGatewayBlockEntity.GATEWAY_HEIGHT_ABOVE_SURFACE
 */
export const GATEWAY_HEIGHT_ABOVE_SURFACE = 10;

/**
 * The block event a gateway raises when it is used, which a client draws as the beam: event 1,
 * value 0.
 *
 * @javaSee TheEndGatewayBlockEntity.triggerCooldown
 */
export const GATEWAY_BEAM_EVENT = { type: 1, value: 0 } as const;

/** `findExitPortalXZPosTentative`'s `sipush 1024`: how far out the walk starts. */
export const EXIT_SEARCH_DISTANCE = 1024;

/** The walk's step, one chunk's width (`ldc2_w double 16` and `-16`). */
const EXIT_SEARCH_STEP = 16;

/** How many steps each half of the walk may take (`bipush 16`). */
export const EXIT_SEARCH_STEPS = 16;

/** `findValidSpawnInChunk`'s `bipush 30`: the lowest end stone it lands on. */
export const MIN_SPAWN_Y = 30;

/** `findOrCreateValidTeleportPos`'s `ldc2_w double 75`: the height of an island it has to build. */
export const ISLAND_Y = 75;

/** `findOrCreateValidTeleportPos`'s `bipush 16`: the radius it looks for a taller block in. */
export const SPAWN_SEARCH_RADIUS = 16;

/** `findExitPosition`'s `iconst_5`: the radius around a known exit a traveler is set down in. */
export const EXIT_POSITION_RADIUS = 5;

/** `Vec3.normalize`'s threshold, `ldc2_w double 0.000009999999747378752`. */
const NORMALIZE_EPSILON = 0.000009999999747378752;

const END_STONE = 'minecraft:end_stone';
const BEDROCK = 'minecraft:bedrock';

/** A horizontal point, the walk's `Vec3` with its y left at 0. */
export interface HorizontalPoint {
    readonly x: number;
    readonly z: number;
}

/** A block as the search reads one. */
export interface GatewayBlock {
    readonly name: string;
    /** Java's `isCollisionShapeFullBlock`: whether the block's collision fills its cell. */
    readonly fullBlock: boolean;
}

/** The End as the search reads it. */
export interface GatewayTerrain {
    /** The lowest y of the dimension. */
    readonly minY: number;
    /**
     * The highest y of the dimension, inclusive: Java's `LevelHeightAccessor.getMaxY`.
     *
     * @javaSee LevelHeightAccessor.getMaxY
     */
    readonly maxY: number;
    /** The block at a position, or undefined where the chunk is not loaded. */
    blockAt(x: number, y: number, z: number): GatewayBlock | undefined;
    /**
     * One past the highest y a loaded column can hold a block at, which lets the scan for the
     * tallest block skip the air above it. Undefined where the chunk is not loaded.
     */
    columnTop(x: number, z: number): number | undefined;
    /**
     * Whether a loaded chunk holds nothing but air, Java's `getHighestFilledSectionIndex() == -1`,
     * or undefined for a chunk that is not loaded.
     */
    isChunkEmpty(x: number, z: number): boolean | undefined;
    /**
     * The top y of a loaded chunk's highest section that holds a block, Java's
     * `getHighestSectionPosition() + 16 - 1`, or undefined for a chunk that is not loaded. An
     * empty chunk answers the top of its lowest section, since Java's highest section position is
     * then the chunk's minimum y.
     */
    chunkTopY(x: number, z: number): number | undefined;
}

/** What a step of the search lacks: a chunk that has to be loaded before it can go on. */
export interface MissingChunk {
    readonly missing: ChunkCoordinate;
}

/** The chunk a walk position is in, Java's `getChunk(level, vec)`: `Mth.floor(x / 16)`. */
export const chunkOfPoint = ({ x, z }: HorizontalPoint): ChunkCoordinate => ({
    x: Math.floor(x / 16),
    z: Math.floor(z / 16)
});

/** `new Vec3(x, 0, z).normalize()`: the gateway's direction from the origin, or zero at the origin. */
const directionOf = (gateway: BlockPosition): HorizontalPoint => {
    const length = Math.sqrt(gateway.x * gateway.x + gateway.z * gateway.z);
    if (length < NORMALIZE_EPSILON) return { x: 0, z: 0 };
    return { x: gateway.x / length, z: gateway.z / length };
};

/** `vec.add(direction.scale(step))`, in the same order of operations so the sums round the same way. */
const stepAlong = (point: HorizontalPoint, direction: HorizontalPoint, step: number): HorizontalPoint => ({
    x: point.x + direction.x * step,
    z: point.z + direction.z * step
});

/**
 * Every chunk the walk out from a gateway can read, whatever the chunks hold.
 *
 * The walk goes back up to sixteen steps from 1024 blocks out, then forward up to sixteen from
 * wherever it stopped, so these are the chunks of each of those positions, summed the way the
 * walk sums them. Asking for all of them at once lets the walk run in one step once they are in,
 * rather than load one chunk per step.
 */
export const exitSearchChunks = (gateway: BlockPosition): ChunkCoordinate[] => {
    const direction = directionOf(gateway);
    const seen = new Map<string, ChunkCoordinate>();
    const add = (point: HorizontalPoint): void => {
        const chunk = chunkOfPoint(point);
        seen.set(`${chunk.x},${chunk.z}`, chunk);
    };

    let back: HorizontalPoint = { x: direction.x * EXIT_SEARCH_DISTANCE, z: direction.z * EXIT_SEARCH_DISTANCE };
    for (let backSteps = 0; backSteps <= EXIT_SEARCH_STEPS; backSteps += 1) {
        let forward = back;
        add(forward);
        for (let forwardSteps = 0; forwardSteps < EXIT_SEARCH_STEPS; forwardSteps += 1) {
            forward = stepAlong(forward, direction, EXIT_SEARCH_STEP);
            add(forward);
        }
        back = stepAlong(back, direction, -EXIT_SEARCH_STEP);
    }
    return [...seen.values()];
};

/**
 * Java's `findExitPortalXZPosTentative`: from 1024 blocks out along the gateway's direction,
 * steps back a chunk at a time while the chunk holds blocks, then forward while it holds none,
 * at most sixteen steps each way.
 *
 * @returns The point the walk stopped at, or the chunk it needs next when that chunk is not loaded.
 * @javaSource TheEndGatewayBlockEntity.findExitPortalXZPosTentative
 */
export const findExitPortalXZPosTentative = (
    terrain: Pick<GatewayTerrain, 'isChunkEmpty'>,
    gateway: BlockPosition
): HorizontalPoint | MissingChunk => {
    const direction = directionOf(gateway);
    let point: HorizontalPoint = { x: direction.x * EXIT_SEARCH_DISTANCE, z: direction.z * EXIT_SEARCH_DISTANCE };
    const emptyAt = (at: HorizontalPoint): boolean | MissingChunk => {
        const chunk = chunkOfPoint(at);
        return terrain.isChunkEmpty(chunk.x, chunk.z) ?? { missing: chunk };
    };

    for (let steps = EXIT_SEARCH_STEPS; ;) {
        const empty = emptyAt(point);
        if (typeof empty !== 'boolean') return empty;
        if (empty || steps-- <= 0) break;
        point = stepAlong(point, direction, -EXIT_SEARCH_STEP);
    }
    for (let steps = EXIT_SEARCH_STEPS; ;) {
        const empty = emptyAt(point);
        if (typeof empty !== 'boolean') return empty;
        if (!empty || steps-- <= 0) break;
        point = stepAlong(point, direction, EXIT_SEARCH_STEP);
    }
    return point;
};

/**
 * Java's `findValidSpawnInChunk`: the end stone block from y 30 up to the chunk's highest
 * section with two blocks of room above it that is nearest the origin. Ties go to the first in
 * `BlockPos.betweenClosed` order, which runs x fastest, then y, then z. `betweenClosed` takes the
 * smaller and the larger of each pair of corners, so a chunk whose blocks all lie below y 30 is
 * searched from its top section up to 30 instead.
 *
 * @param chunk - The chunk to search, which must be loaded.
 * @returns The block, or undefined when the chunk has none, as for a chunk of the void.
 * @javaSource TheEndGatewayBlockEntity.findValidSpawnInChunk
 */
export const findValidSpawnInChunk = (terrain: GatewayTerrain, chunk: ChunkCoordinate): BlockPosition | undefined => {
    const minX = chunk.x * 16;
    const minZ = chunk.z * 16;
    const topY = terrain.chunkTopY(chunk.x, chunk.z);
    if (topY === undefined) return undefined;

    const roomAt = (x: number, y: number, z: number): boolean => terrain.blockAt(x, y, z)?.fullBlock !== true;
    let best: BlockPosition | undefined;
    let bestDistance = 0;
    const fromY = Math.min(MIN_SPAWN_Y, topY);
    const toY = Math.max(MIN_SPAWN_Y, topY);
    for (let z = minZ; z <= minZ + 15; z += 1) {
        for (let y = fromY; y <= toY; y += 1) {
            for (let x = minX; x <= minX + 15; x += 1) {
                if (terrain.blockAt(x, y, z)?.name !== END_STONE) continue;
                if (!roomAt(x, y + 1, z) || !roomAt(x, y + 2, z)) continue;

                // `distToCenterSqr(0, 0, 0)`.
                const distance = (x + 0.5) ** 2 + (y + 0.5) ** 2 + (z + 0.5) ** 2;
                if (best !== undefined && distance >= bestDistance) continue;
                best = { x, y, z };
                bestDistance = distance;
            }
        }
    }
    return best;
};

/**
 * Java's `findTallestBlock`: the highest full block in the square of columns around a position,
 * the first one found winning a tie. The center column counts only when bedrock does.
 *
 * @param allowBedrock - Whether bedrock counts, and with it the center column.
 * @returns The block, or the position itself when no column holds a full block.
 * @javaSource TheEndGatewayBlockEntity.findTallestBlock
 */
export const findTallestBlock = (
    terrain: GatewayTerrain,
    around: BlockPosition,
    radius: number,
    allowBedrock: boolean
): BlockPosition => {
    let found: BlockPosition | undefined;
    for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
            if (dx === 0 && dz === 0 && !allowBedrock) continue;

            const x = around.x + dx;
            const z = around.z + dz;
            // Above the column's top everything is air, which no scan stops at.
            const top = Math.min(terrain.maxY, (terrain.columnTop(x, z) ?? terrain.maxY + 1) - 1);
            for (let y = top; y > (found?.y ?? terrain.minY); y -= 1) {
                const block = terrain.blockAt(x, y, z);
                if (block?.fullBlock !== true || (!allowBedrock && block.name === BEDROCK)) continue;
                found = { x, y, z };
                break;
            }
        }
    }
    return found ?? around;
};

/**
 * Java's `findExitPosition`: where a traveler through a gateway with a known exit stands, on the
 * tallest block within five columns of it that is not bedrock, which keeps them off the return
 * gateway's own frame.
 *
 * @javaSource TheEndGatewayBlockEntity.findExitPosition
 */
export const findExitPosition = (terrain: GatewayTerrain, exit: BlockPosition): BlockPosition => {
    const tallest = findTallestBlock(terrain, { x: exit.x, y: exit.y + 2, z: exit.z }, EXIT_POSITION_RADIUS, false);
    return { x: tallest.x, y: tallest.y + 1, z: tallest.z };
};

/** What the search decided for a gateway with no exit yet. */
export interface ExitPlan {
    /** Where an island has to be built first, when the chunk held no end stone to land on. */
    readonly island: BlockPosition | undefined;
    /** The block the return gateway is measured from: the end stone found, or the island's center. */
    readonly spawn: BlockPosition;
}

/**
 * The first half of Java's `findOrCreateValidTeleportPos`: the walk, then the spawn in the chunk
 * it stopped in, or the island it has to build at y 75 when there is none.
 *
 * @returns The plan, or the chunk the walk needs next.
 * @javaSource TheEndGatewayBlockEntity.findOrCreateValidTeleportPos
 */
export const planExit = (terrain: GatewayTerrain, gateway: BlockPosition): ExitPlan | MissingChunk => {
    const point = findExitPortalXZPosTentative(terrain, gateway);
    if ('missing' in point) return point;

    const chunk = chunkOfPoint(point);
    if (terrain.chunkTopY(chunk.x, chunk.z) === undefined) return { missing: chunk };
    const spawn = findValidSpawnInChunk(terrain, chunk);
    if (spawn !== undefined) return { island: undefined, spawn };

    // `BlockPos.containing(x + 0.5, 75, z + 0.5)`.
    const island = { x: Math.floor(point.x + 0.5), y: ISLAND_Y, z: Math.floor(point.z + 0.5) };
    return { island, spawn: island };
};

/** The radius around a plan's spawn that the rest of the exit search reads and writes. */
export const PLAN_RADIUS = SPAWN_SEARCH_RADIUS + 1;

/**
 * The second half of `findOrCreateValidTeleportPos` and the rest of `getPortalPosition`: the
 * tallest block within sixteen columns of the spawn, bedrock and the center column counted, and
 * the return gateway ten blocks above it.
 *
 * Read after the island is built, since the island is what the scan finds.
 *
 * @returns Where the return gateway stands, which is the source gateway's new exit.
 * @javaSource TheEndGatewayBlockEntity.getPortalPosition
 */
export const returnGatewayOf = (terrain: GatewayTerrain, plan: ExitPlan): BlockPosition => {
    const tallest = findTallestBlock(terrain, plan.spawn, SPAWN_SEARCH_RADIUS, true);
    return { x: tallest.x, y: tallest.y + GATEWAY_HEIGHT_ABOVE_SURFACE, z: tallest.z };
};

/**
 * Java's `BlockPos.asLong`: 26 bits of x from bit 38, 26 bits of z from bit 12 and 12 bits of y,
 * which Java seeds the island's random with.
 *
 * @javaSource BlockPos.asLong(III)J
 */
export const blockPosAsLong = ({ x, y, z }: BlockPosition): bigint =>
    BigInt.asIntN(64, ((BigInt(x) & 0x3ffffffn) << 38n) | (BigInt(y) & 0xfffn) | ((BigInt(z) & 0x3ffffffn) << 12n));
