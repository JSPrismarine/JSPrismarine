/**
 * The seams a structure is laid out against and placed through.
 *
 * Java splits structure generation in two, and the split is what makes it work at all. Deciding
 * where a structure sits and what pieces it has happens against the bare noise terrain, with no
 * chunk loaded, so the answer is the same whichever chunk asks; writing the pieces happens once
 * per chunk, clipped to that chunk, so a village that spans nine chunks is laid out once and
 * written nine times.
 *
 * {@link StructureLevel} is the first half and {@link StructureWriter} is the second.
 * A {@link StructurePiece} is the join: it is built from a level and it writes into a writer.
 */
import type { BlockEntityRequest, BlockState, HeightmapType } from '@jsprismarine/features';
import type { BedrockBlockState, BoundingBox, JigsawJunction, RandomSource } from '@jsprismarine/structures';
import type { PlacedFeatureReference } from '@jsprismarine/structures/jigsaw';

import type { StructureTemplateStore } from './javaStructureTemplatePiece';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/** What laying a structure out needs to know about the world, before any chunk exists. */
export interface StructureLevel {
    /** The lowest y the dimension generates. */
    readonly minY: number;
    /** How many y levels the dimension generates. */
    readonly height: number;
    readonly seaLevel: number;
    /**
     * Java's `ChunkGenerator.getFirstFreeHeight`: the first y above the topmost block of the bare
     * noise terrain that matches the heightmap, with nothing decorated and no surface rule run.
     *
     * @javaSee ChunkGenerator.getFirstFreeHeight
     */
    baseHeight(x: number, z: number, heightmap: HeightmapType): number;
    /**
     * Java's `ChunkGenerator.getBaseColumn`, read one block at a time.
     *
     * @javaSee ChunkGenerator.getBaseColumn
     */
    baseBlock(x: number, y: number, z: number): BlockState;
    /**
     * The biome source's own answer at a quart position, which is the 4-block cell Java stores
     * biomes in. The structure biome check reads this rather than the fuzzed per-block lookup.
     */
    noiseBiome(quartX: number, quartY: number, quartZ: number): string;
    /**
     * Java's `Biome.coldEnoughToSnow(pos)`, which the ruined portal reads to decide whether its
     * lava is lava. Optional, because it needs the biome registry rather than the noise; a level
     * that cannot answer is treated as warm, which is the common case.
     *
     * @javaSee Biome.coldEnoughToSnow
     */
    coldEnoughToSnow?(x: number, y: number, z: number): boolean;
}

/** Where a piece writes the blocks it decided on. Writes outside the chunk are dropped. */
export interface StructureWriter {
    /** The level the structure was laid out against, for a piece that settles as it writes. */
    readonly level: StructureLevel;
    /** The world seed, which a `capped` processor forks its draws from. Absent in a test. */
    readonly seed?: bigint;
    /**
     * Java's `WorldGenRegion.getRandom`: the stream the chunk being decorated hands a piece
     * that asks its level for one, which a desert pyramid's cellar draws from. Absent in a test,
     * where a piece draws from its own random instead.
     *
     * @javaSee WorldGenRegion.getRandom
     */
    readonly regionRandom?: RandomSource;
    /** The box of the chunk being written, Java's `postProcess` chunk box. Absent in a test. */
    readonly chunkBox?: BoundingBox;
    /**
     * A writer whose writes reach a box as well as the chunk, Java's `chunkBB.encapsulate`,
     * for a piece that places itself whole from one chunk as a ruined portal does. A box past
     * the chunks around this one still drops what lands outside them.
     */
    widened?(box: BoundingBox): StructureWriter;
    /** The state already at a position. */
    blockAt(x: number, y: number, z: number): BlockState;
    /** Writes a Java state. Returns whether it landed. */
    setBlock(x: number, y: number, z: number, state: BlockState): boolean;
    /**
     * Writes a Bedrock state, which is what a structure template resolves to.
     *
     * @param waterlogged - Whether the block holds water, which Bedrock keeps on its second layer
     *   and Java in the block's `waterlogged` property. Ignored for a block that cannot hold it.
     */
    setBedrockBlock(x: number, y: number, z: number, state: BedrockBlockState, waterlogged?: boolean): boolean;
    /** Attaches block entity data to the block at a position. */
    setBlockEntity(x: number, y: number, z: number, request: BlockEntityRequest): void;
    /**
     * Records an entity a piece builds around, such as an igloo's villager.
     *
     * The position is the entity's own, not the block's: a mob stands in the middle of its
     * block and a structure template saves fractional coordinates, so a caller naming a block
     * passes its center.
     */
    spawnEntity(type: string, x: number, y: number, z: number, yaw: number): void;
    /** The current surface of a column, which is the chunk's heightmap inside it. */
    heightAt(heightmap: HeightmapType, x: number, z: number): number;
    /** Whether a block identifier is in a Java block tag. */
    hasTag(identifier: string, tag: string): boolean;
    /**
     * Whether a state has a sturdy face toward a side, Java's `isFaceSturdy`, which a fence, a
     * pane or a wall reads to join it. Absent answers no face as sturdy.
     */
    isFaceSturdy?(state: BlockState, face: 'north' | 'east' | 'south' | 'west' | 'up' | 'down'): boolean;
    /**
     * Runs a placed feature from a position, the way a jigsaw feature element grows a village's
     * trees and hay bales. The feature writes where any feature may, which reaches past the
     * chunk the piece is placed in.
     *
     * Absent from a writer that has no features to run, such as a test's.
     *
     * @returns Whether the feature placed anything.
     */
    placeFeature?(feature: PlacedFeatureReference, x: number, y: number, z: number): boolean;
}

/** One part of a structure: a box and the blocks it writes inside it. */
export interface StructurePiece {
    /** Where the piece sits, which decides the chunks it is written into. */
    readonly boundingBox: BoundingBox;
    /**
     * How far above the piece's floor its ground sits, Java's `getGroundLevelDelta`.
     *
     * Only a jigsaw pool piece has one, and only the terrain adaptation reads it. Absent is 0,
     * which is what Java answers for every other kind of piece.
     */
    readonly groundLevelDelta?: number;
    /**
     * Whether the terrain adaptation leaves this piece alone.
     *
     * Java beards only the `rigid` pool elements of a jigsaw structure, because a
     * `terrain_matching` one is already following the ground it stands on.
     */
    readonly ignoresTerrainAdaptation?: boolean;
    /** The source positions Java's beardifier reads from this jigsaw piece's junctions. */
    readonly junctions?: readonly JigsawJunction[];
    /**
     * Writes the piece.
     *
     * The executable piece is rebuilt on the destination worker from a cloneable layout plan.
     * Each destination chunk gives it a different writer and structure random, so neither belongs
     * in that plan.
     *
     * @param random - The chunk's structure random, reseeded per chunk the way Java reseeds it,
     *   so a piece that spans two chunks draws two streams exactly as Java does.
     */
    place(writer: StructureWriter, random: RandomSource): void;
}

/** Worker-local resources needed to rebuild executable pieces from a shared layout plan. */
export interface StructurePieceTransferContext {
    /** A receiving worker's own template store. */
    readonly templates: StructureTemplateStore;
}

/** Cloneable layout data for one piece; executable methods and destination state stay local. */
export interface StructurePiecePlan {
    /** Stable codec name registered by the module that owns the piece class. */
    readonly type: string;
    /** Cloneable fields captured when the structure was laid out. */
    readonly data: unknown;
}

/** How one structure piece class crosses a worker boundary: its type id, prototype, encoder and decoder. */
export interface StructurePieceTransferCodec<T extends StructurePiece> {
    readonly type: string;
    readonly prototype: object;
    readonly encode: (piece: T) => unknown;
    readonly decode: (data: unknown, context: StructurePieceTransferContext) => T;
}

interface RegisteredStructurePieceTransferCodec {
    readonly type: string;
    readonly prototype: object;
    readonly encode: (piece: StructurePiece) => unknown;
    readonly decode: (data: unknown, context: StructurePieceTransferContext) => StructurePiece;
}

const pieceCodecsByType = new Map<string, RegisteredStructurePieceTransferCodec>();
const pieceCodecsByPrototype = new Map<object, RegisteredStructurePieceTransferCodec>();

/**
 * Freezes cloneable plan records so the broker cannot accidentally cache placement mutations.
 * @param value - The cloneable plan value to freeze recursively.
 */
export const freezeStructurePlanData = (value: unknown): void => {
    const seen = new WeakSet<object>();
    const freeze = (current: unknown): void => {
        if (typeof current !== 'object' || current === null || seen.has(current)) return;
        if (ArrayBuffer.isView(current) || current instanceof ArrayBuffer) return;
        seen.add(current);
        for (const child of Object.values(current)) freeze(child);
        Object.freeze(current);
    };
    freeze(value);
};

/**
 * Registers the data codec for one piece implementation.
 *
 * Each worker has its own class prototype and template store. Only encoded fields cross the
 * boundary, then the receiver rebuilds a local piece that gets its writer and random stream only
 * when {@link StructurePiece.place} runs for a destination chunk.
 * @param codec - The stable type, exact prototype, and plain-data encoder and decoder.
 */
export const registerStructurePieceTransferCodec = <T extends StructurePiece>(
    codec: StructurePieceTransferCodec<T>
): void => {
    if (pieceCodecsByType.has(codec.type) || pieceCodecsByPrototype.has(codec.prototype)) {
        throw new PrismarineGenerationErrors.DuplicatePieceCodec({ type: codec.type });
    }

    // Each codec is selected by its exact prototype, then held in one erased registry for lookup.
    // These wrappers are the type boundary that connects that runtime identity back to T.
    const registered: RegisteredStructurePieceTransferCodec = {
        type: codec.type,
        prototype: codec.prototype,
        encode: (piece) => codec.encode(piece as T),
        decode: (data, context) => codec.decode(data, context)
    };
    pieceCodecsByType.set(codec.type, registered);
    pieceCodecsByPrototype.set(codec.prototype, registered);
};

/**
 * Registers the codec used by pieces whose own fields are all cloneable layout data.
 * @param type - Stable piece codec name.
 * @param prototype - Exact runtime prototype used to select the codec.
 */
export const registerStructurePieceFieldsCodec = <T extends StructurePiece>(type: string, prototype: object): void => {
    registerStructurePieceTransferCodec<T>({
        type,
        prototype,
        encode: (piece) => Object.fromEntries(Object.entries(piece)),
        decode: (data) => {
            if (typeof data !== 'object' || data === null || Array.isArray(data)) {
                throw new PrismarineGenerationErrors.PiecePlanWithoutFields({ type });
            }

            // The decoder restores a registered prototype over the cloneable fields. This is the
            // only class boundary in the plan: constructors are deliberately not run, because
            // they draw layout randomness and would shift Java's stream a second time.
            return Object.assign(Object.create(prototype), data);
        }
    });
};

/**
 * Copies one executable piece into its immutable, structured-clone-safe layout form.
 * @param piece - The piece built during structure layout.
 * @returns A cloneable plan that contains no writer or random state.
 */
export const structurePiecePlanOf = (piece: StructurePiece): StructurePiecePlan => {
    const prototype = Object.getPrototypeOf(piece) as object | null;
    const codec = prototype === null ? undefined : pieceCodecsByPrototype.get(prototype);
    if (codec === undefined) throw new PrismarineGenerationErrors.NoTransferCodec({ name: piece.constructor.name });

    // The codec registry is keyed by the exact runtime prototype, so this cast only restores the
    // generic type erased by that registry. Any non-cloneable state fails here before a worker
    // task is queued instead of disappearing silently in structured clone.
    const data = structuredClone(codec.encode(piece));
    freezeStructurePlanData(data);
    return Object.freeze({ type: codec.type, data });
};

/**
 * Rebuilds a piece with the receiving worker's class code and world-local template store.
 * @param plan - The cloneable layout data for the piece.
 * @param context - Worker-local resources needed by the piece.
 * @returns An executable piece with no destination writer or random stream attached.
 */
export const structurePieceFromPlan = (
    plan: StructurePiecePlan,
    context: StructurePieceTransferContext
): StructurePiece => {
    const codec = pieceCodecsByType.get(plan.type);
    if (codec === undefined) throw new PrismarineGenerationErrors.NoTransferCodec({ name: plan.type });
    return codec.decode(plan.data, context);
};

/**
 * Java's `ChunkGenerator.getFirstOccupiedHeight`: the topmost block a heightmap stops above, one
 * below {@link StructureLevel.baseHeight}. A structure that stands on the chunk's middle takes
 * its generation point here, which is where its biome is read.
 *
 * @javaSource ChunkGenerator.getFirstOccupiedHeight
 */
export const firstOccupiedHeight = (level: StructureLevel, x: number, z: number, heightmap: HeightmapType): number =>
    level.baseHeight(x, z, heightmap) - 1;

/** A box holding nothing, which an empty piece list collapses to. */
export const EMPTY_BOX: BoundingBox = {
    minX: 0,
    minY: 0,
    minZ: 0,
    maxX: -1,
    maxY: -1,
    maxZ: -1
};

/** The smallest box holding every piece, or {@link EMPTY_BOX} for no pieces. */
export const unionOf = (pieces: readonly StructurePiece[]): BoundingBox => {
    const first = pieces[0];
    if (first === undefined) return EMPTY_BOX;

    let box = first.boundingBox;
    for (const piece of pieces.slice(1)) {
        box = {
            minX: Math.min(box.minX, piece.boundingBox.minX),
            minY: Math.min(box.minY, piece.boundingBox.minY),
            minZ: Math.min(box.minZ, piece.boundingBox.minZ),
            maxX: Math.max(box.maxX, piece.boundingBox.maxX),
            maxY: Math.max(box.maxY, piece.boundingBox.maxY),
            maxZ: Math.max(box.maxZ, piece.boundingBox.maxZ)
        };
    }

    return box;
};

/** Whether a box covers any block of a chunk, ignoring y. */
export const boxTouchesChunk = (box: BoundingBox, chunkX: number, chunkZ: number): boolean =>
    box.minX <= chunkX * 16 + 15 && box.maxX >= chunkX * 16 && box.minZ <= chunkZ * 16 + 15 && box.maxZ >= chunkZ * 16;

/** A box grown outward by the same amount on every horizontal side. */
export const inflated = (box: BoundingBox, amount: number): BoundingBox => ({
    minX: box.minX - amount,
    minY: box.minY,
    minZ: box.minZ - amount,
    maxX: box.maxX + amount,
    maxY: box.maxY,
    maxZ: box.maxZ + amount
});

/**
 * Java's `BoundingBox.getCenter`: the block half way along each axis, rounded up from the middle
 * of an even span.
 *
 * @javaSource BoundingBox.getCenter
 */
export const boxCenter = (box: BoundingBox): readonly [number, number, number] => [
    box.minX + Math.trunc((box.maxX - box.minX + 1) / 2),
    box.minY + Math.trunc((box.maxY - box.minY + 1) / 2),
    box.minZ + Math.trunc((box.maxZ - box.minZ + 1) / 2)
];

/** A box from a corner and an extent. */
export const boxFromSize = (
    x: number,
    y: number,
    z: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number
): BoundingBox => ({
    minX: x,
    minY: y,
    minZ: z,
    maxX: x + sizeX - 1,
    maxY: y + sizeY - 1,
    maxZ: z + sizeZ - 1
});

/** Whether a position sits inside an inclusive box. */
export const boxContains = (box: BoundingBox, x: number, y: number, z: number): boolean =>
    x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY && z >= box.minZ && z <= box.maxZ;

/** A box moved by a delta. */
export const movedBox = (box: BoundingBox, dx: number, dy: number, dz: number): BoundingBox => ({
    minX: box.minX + dx,
    minY: box.minY + dy,
    minZ: box.minZ + dz,
    maxX: box.maxX + dx,
    maxY: box.maxY + dy,
    maxZ: box.maxZ + dz
});
