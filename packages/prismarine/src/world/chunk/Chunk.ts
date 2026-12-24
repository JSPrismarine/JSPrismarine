import { RandomTickSections } from '@jsprismarine/engine-systems';
import type { ChunkLight } from '@jsprismarine/lighting';

import type { ChunkGeneration } from './ChunkGeneration';
import { CURRENT_GENERATION } from './ChunkGeneration';
import type { BlockState } from '../../block/state/BlockState';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockStateSchemas } from '../../block/state/BlockStateSchema';

import BinaryStream from '@jsprismarine/binaryutils';
import { Vector3 } from '@jsprismarine/math';
import { ByteOrder, NBTWriter } from '@jsprismarine/nbt';
import type { NBTTagCompound } from '@jsprismarine/nbt';
import SubChunkHeightmapData, {
    HeightMapDataType
} from '@jsprismarine/protocol/bedrock/structure/SubChunkHeightmapData';
import type { Block } from '../../block/Block';
import type { BlockEntity } from '../../blockentity/BlockEntity';
import { BrewingStand, Furnace, Hopper, MobSpawner } from '../../blockentity/BlockEntities';
import { Dimensions } from '../DimensionType';
import { maxSubChunk, maxY, minSubChunk, subChunkCount } from '../Dimension';
import type { DimensionType } from '../DimensionType';
import type { EntitySpawn } from '../EntitySpawn';
import { ChunkBiomes } from './ChunkBiomes';
import type { ReadonlyChunkBiomes } from './ChunkBiomes';
import BlockStorage, { BlockWriteCounter } from './BlockStorage';
import SubChunk from './SubChunk';
import type { ReadonlySubChunk } from './SubChunk';
import { TickableKind } from './TickableKind';
import { PrismarineWorldErrors } from '@jsprismarine/errors/prismarine/world';

/**
 * The vertical range the client gives a dimension id, which is the range a chunk payload has to
 * cover whatever shape the server's own definition has. A vanilla type shallower than the
 * client's range, such as the 0..255 Overworld the server once had, owes it padding below; the
 * Nether and the End are not padded and carry 8 and 16 biome sections rather than the
 * Overworld's 24. A custom type has no
 * built-in range: `DimensionData` told the client the type's own bounds, so those are the range.
 */
const clientRangeOf = (dimension: DimensionType): DimensionType => {
    if (dimension.custom) return dimension;
    return (
        [Dimensions.Overworld, Dimensions.Nether, Dimensions.TheEnd].find(
            (candidate) => candidate.bedrockId === dimension.bedrockId
        ) ?? Dimensions.Overworld
    );
};

/** How many bits of each chunk axis a packed key carries. See {@link Chunk.packXZ}. */
const CHUNK_KEY_BITS = 22;
const CHUNK_KEY_MASK = (1 << CHUNK_KEY_BITS) - 1;
const CHUNK_KEY_STRIDE = 1 << CHUNK_KEY_BITS;

/** Reads one packed axis back as the signed coordinate it was. */
const signExtendChunkAxis = (axis: number): number => (axis << (32 - CHUNK_KEY_BITS)) >> (32 - CHUNK_KEY_BITS);

/** A fluid tick a chunk carries until a world schedules it; see {@link Chunk.getPendingFluidTicks}. */
export interface PendingFluidTick {
    /** World x of the fluid. */
    readonly x: number;
    readonly y: number;
    /** World z of the fluid. */
    readonly z: number;
    /** How many game ticks after the chunk enters a world the tick fires: 0 for one generation asked for. */
    readonly delay: number;
}

/** A block tick a chunk was saved with, carried until a world schedules it; see {@link Chunk.getPendingBlockTicks}. */
export interface PendingBlockTick {
    /** World x of the block. */
    readonly x: number;
    readonly y: number;
    /** World z of the block. */
    readonly z: number;
    /** How many game ticks after the chunk enters a world the tick fires. */
    readonly delay: number;
    /** The block the tick was scheduled for, which it runs only while that block still stands. */
    readonly type: string;
}

/**
 * A block a chunk carries until a world settles it against its neighbors; see
 * {@link Chunk.getPendingShapeUpdates}.
 */
export interface PendingShapeUpdate {
    /** World x of the block. */
    readonly x: number;
    readonly y: number;
    /** World z of the block. */
    readonly z: number;
}

/** The persisted parts a chunk write needs to update. */
export interface ChunkPersistenceChanges {
    /** This chunk has never been written to its provider. */
    readonly initial: boolean;
    /** Changed sub chunks, with whether the corresponding database key should exist. */
    readonly subChunks: readonly {
        readonly index: number;
        readonly subChunk: ReadonlySubChunk | null;
        readonly stored: boolean;
    }[];
    /** Whether heightmap or biome data changed. */
    readonly data3D: boolean;
    /** Whether the chunk's block-entity record changed. */
    readonly blockEntities: boolean;
    /** Whether tracked actor membership or location changed. */
    readonly entities: boolean;
}

/**
 * What a chunk's last save wrote, which {@link Chunk.getPersistenceChanges} compares against.
 *
 * A value rather than fields set by the write, because a save that cuts at one tick and commits
 * at a later one has to mark the chunk saved as it was at the cut (ADR 0018).
 */
export interface ChunkPersistedState {
    /** Each sub chunk's revision. */
    readonly subChunkRevisions: ReadonlyMap<number, number>;
    /** The sub chunk keys the save holds. */
    readonly subChunkKeys: ReadonlySet<number>;
    readonly biomeEpoch: number;
    readonly biomeRevision: number;
    readonly blockEntityRevision: number;
    readonly entityRevision: number;
    /** Whether the save holds a block entity record. */
    readonly blockEntitiesPresent: boolean;
    /** How many changes the chunk had seen, so a change after the state was taken keeps it dirty. */
    readonly changes: number;
}

/**
 * What a save cut asks of a chunk whose content it holds but has not encoded yet (ADR 0018).
 *
 * The cut encodes the chunk's changed sub chunks over later ticks. A write that is about to
 * reach one of them, or the heightmap they are encoded with, runs the hook first, so the cut
 * encodes the content it saw.
 */
export interface ChunkSaveCutHook {
    /** Runs before a write reaches the sub chunk at `index`, which may also move the heightmap. */
    beforeSubChunkWrite(index: number): void;
    /** Runs before the biomes are replaced. */
    beforeBiomeWrite(): void;
    /** Encodes everything the cut still holds of the chunk, before another save writes it. */
    finish(): void;
}

/** The serialized bytes and source revision for one chunk blob. */
export interface ChunkNetworkBlobPart {
    /** The sub chunk whose network revision identifies these bytes. */
    readonly subChunk: ReadonlySubChunk;
    /** Revision sampled when the bytes were written. */
    readonly revision: number;
    /** The exact byte range written into an uncached LevelChunk payload. */
    readonly bytes: Buffer;
}

/** A chunk payload split into the client-cache blobs and the uncached packet tail. */
export interface ChunkNetworkBlobs {
    /** Chunk revision sampled when all payload bytes were written. */
    readonly revision: number;
    /** The ordinary, uncached LevelChunk payload. */
    readonly payload: Buffer;
    /** Border blocks and block entities, which remain in a cached LevelChunk payload. */
    readonly cachedPayload: Buffer;
    /** Serialized sub chunks in the order they appear in `payload`. */
    readonly subChunks: readonly ChunkNetworkBlobPart[];
    /** The biome palette and section revisions used by the final blob. */
    readonly biomes: {
        readonly identity: ChunkBiomes;
        readonly revision: number;
        readonly bytes: Buffer;
    };
}

/** One requested sub chunk as it was last written, and what it was written from. */
interface SerializedRequestSubChunk {
    /** The chunk's network revision, which covers the block entities too. */
    readonly revision: number;
    readonly subChunk: SubChunk;
    /** The sub chunk's own revision, which the terrain alone depends on. */
    readonly subChunkRevision: number;
    readonly terrain: Buffer;
    /** The terrain and the block entities behind it, or `terrain` itself when there are none. */
    readonly bytes: Buffer;
}

/** The top of each column of a chunk, and what that says about each sub chunk. */
interface NetworkSurface {
    /** The chunk's network revision. */
    readonly revision: number;
    /** One past each column's highest block, from the dimension's floor and 0 for an empty column, indexed `x * 16 + z`. */
    readonly tops: Uint16Array;
    /** The lowest and the highest of `tops`. */
    readonly lowest: number;
    readonly highest: number;
    /** The sub chunks described so far, each shared by every client that asks for it. */
    readonly subChunks: Map<number, SubChunkHeightmapData>;
}

/** How often a chunk's inhabited time marks it changed, in ticks: once a minute. */
const INHABITED_SAVE_TICKS = 1200;

export default class Chunk {
    /**
     * Moves when any chunk in the process comes to hold its first block entity of a
     * {@link TickableKind} or loses its last, so what was read of {@link tickableKinds} holds while
     * it stands still.
     */
    public static tickableEpoch = 0;

    private x: number;
    private z: number;
    private hasChanged: boolean;
    /** Counts every change that makes the chunk dirty; see {@link ChunkPersistedState.changes}. */
    private changes = 0;
    /** The save cut that still has to encode some of this chunk, or null. */
    private saveCut: ChunkSaveCutHook | null = null;
    private readonly dimension: DimensionType;
    private readonly minSubChunkY: number;
    private readonly subChunks: Array<SubChunk | undefined>;
    private readonly subChunkOrder: number[] = [];
    private storedSubChunkCount = 0;
    /** Counts writes to this chunk's own storages, which its sub chunks hand on to them. */
    private readonly blockWrites = new BlockWriteCounter();
    /** The block revision and the write counts and layout it was summed under. */
    private readonly blockRevisionCache = { epoch: -1, writes: -1, layout: -1, total: 0 };
    private subChunkLayoutRevision = 0;
    /** The last answer of {@link getRandomTickSections}, until the chunk gets another section or biome. */
    private cachedRandomTickSections: RandomTickSections | undefined;
    /** The block schema revision that answer was made under. */
    private cachedRandomTickSchemaRevision = -1;
    /** {@link BlockStorage.randomTickEpoch} as it was made. */
    private cachedRandomTickEpoch = -1;
    /** How many moves of the epoch had come from this chunk's own storages by then. */
    private cachedRandomTickChanges = -1;

    /**
     * The chests, signs and furnaces standing in this chunk, keyed by position.
     *
     * Held here rather than in the world so that saving a chunk saves what is in it - a chest and
     * its contents travel together, and a chunk that was never loaded cannot lose them.
     */
    private readonly blockEntities: Map<number, BlockEntity> = new Map();
    /** Stable insertion positions keep filtered tick indexes in the Map's iteration order. */
    private readonly blockEntityOrder = new Map<number, number>();
    private nextBlockEntityOrder = 0;
    /** The filing order each removed block entity had, so an undo can put it back in its place. */
    private readonly removedBlockEntityOrder = new Map<number, number>();
    private readonly furnaces: Array<{ readonly index: number; readonly order: number; readonly entity: Furnace }> = [];
    private readonly brewingStands: Array<{
        readonly index: number;
        readonly order: number;
        readonly entity: BrewingStand;
    }> = [];
    private readonly mobSpawners: Array<{
        readonly index: number;
        readonly order: number;
        readonly entity: MobSpawner;
    }> = [];
    private readonly hoppers: Array<{ readonly index: number; readonly order: number; readonly entity: Hopper }> = [];
    private cachedFurnaces: readonly Furnace[] | undefined;
    private cachedHoppers: readonly Hopper[] | undefined;
    private cachedBrewingStands: readonly BrewingStand[] | undefined;
    private cachedMobSpawners: readonly MobSpawner[] | undefined;
    /** What {@link tickableKinds} answers. */
    private heldTickableKinds = 0;
    private blockEntityRevision = 0;

    /** Actor changes are separate from block state, so moving one never dirties its block records. */
    private entityRevision = 0;

    /**
     * Which biome each block is in.
     *
     * Part of the chunk rather than of the generator's output, because it has to survive a save
     * and a reload: the client colors grass, tints the sky and picks ambient sound from it, and
     * the spawn rules read it through `has_biome_tag`.
     */
    private biomes: ChunkBiomes;
    private biomesEpoch = 0;

    /**
     * Which generator made this chunk, and whether that makes it old generation.
     *
     * A chunk starts with this server's own stamp; a provider that reads one from disk replaces
     * it with what the save says. See {@link ChunkGeneration}.
     */
    private generation: ChunkGeneration = CURRENT_GENERATION;

    /**
     * Ticks players have spent near this chunk, Java's `ChunkAccess.inhabitedTime`, which ramps
     * the regional difficulty here and is saved with the chunk.
     *
     * @javaSee ChunkAccess.inhabitedTime
     */
    private inhabitedTime = 0;

    /** Entity NBT read from disk, waiting for the world to restore it. */
    private readonly storedEntities: NBTTagCompound[] = [];

    /**
     * Mobs world generation put here, waiting for a world to create them in.
     *
     * Not saved and not part of the chunk's contents: it is a handover between the generator, which
     * has no world, and the world, which drains it the first time the chunk is loaded. A chunk read
     * back from disk has none, because by then its villagers are ordinary saved entities.
     */
    private readonly entitySpawns: EntitySpawn[] = [];

    /**
     * Fluid ticks waiting for a world to schedule them, in world coordinates.
     *
     * A handover like {@link entitySpawns}: generation leaves the positions Java would tick after
     * post-processing, and a provider leaves the ticks a chunk was saved with. The world drains it
     * when the chunk enters and schedules each tick where fluid still stands.
     */
    private readonly pendingFluidTicks: PendingFluidTick[] = [];
    /**
     * Blocks waiting for a world to settle them against their neighbors, in world coordinates.
     *
     * The other half of Java's `LevelChunk.postProcessGeneration`: generation leaves the
     * positions Java marks for post-processing here as well as in {@link pendingFluidTicks}, and
     * the world runs the shape update on each when the chunk enters. Neither Bedrock's format nor
     * this server keeps the list on disk.
     *
     * @javaSource LevelChunk.postProcessGeneration
     */
    private readonly pendingShapeUpdates: PendingShapeUpdate[] = [];
    /** The block ticks the chunk was saved with, in world coordinates, until a world schedules them. */
    private readonly pendingBlockTicks: PendingBlockTick[] = [];
    /** Whether the stored `PendingTicks` record holds ticks; see {@link Chunk.hasStoredTicks}. */
    private storedTicks = false;
    /** Save passes holding a `PendingTicks` record with ticks for the chunk, not yet committed. */
    private outstandingTickRecords = 0;

    /**
     * Set by a provider that generated this chunk rather than reading it, and taken by the world
     * the chunk enters: a freshly generated chunk settles, see `World.settlingChunks`.
     */
    private freshlyGenerated = false;

    /**
     * The first light the generation worker computed for this chunk, and the block revision it
     * was computed at, until the world takes it in; see {@link takeFirstLight}. A block write
     * through the chunk drops it, since it no longer matches; the revision check catches a write
     * that reached a sub chunk directly.
     */
    private firstLight: { readonly light: ChunkLight; readonly blockRevision: number } | undefined;

    /**
     * The serialized form, kept until blocks, block entities, or biomes change.
     *
     * Ten players standing in the same area used to cost ten identical serialisations of
     * the same chunk, at ~0.3 ms each. The saving grows with the number of players, which
     * is exactly the case that has to hold up.
     */
    private serialized: Buffer | null = null;

    /** What {@link getNetworkRevision} read when {@link serialized} was built. */
    private serializedAt = -1;
    /** The same network revision split into client-cache blobs when a client asks for them. */
    private serializedNetworkBlobs: ChunkNetworkBlobs | null = null;
    private serializedRequestSkeleton: Buffer | null = null;
    private serializedRequestSkeletonAt = -1;
    private readonly serializedRequestSubChunks = new Map<number, SerializedRequestSubChunk>();
    private networkSurface: NetworkSurface | null = null;
    private networkRevision = 0;
    private observedSubChunkRevisions: number[] = [];
    private observedStoredSubChunkCount = -1;
    private observedBiomesEpoch = -1;
    private observedBiomeRevision = -1;
    private observedBlockEntityRevision = -1;
    private persistenceInitialized = false;
    private persistedSubChunkRevisions = new Map<number, number>();
    private persistedSubChunkKeys = new Set<number>();
    private persistedBiomeEpoch = -1;
    private persistedBiomeRevision = -1;
    private persistedBlockEntityRevision = -1;
    private persistedEntityRevision = -1;
    private persistedBlockEntitiesPresent = false;
    /** {@link ChunkPersistedState.changes} of the state the save holds, or -1 before one. */
    private persistedChanges = -1;
    private static readonly EMPTY_SUBCHUNK = new SubChunk();

    /**
     * @param subChunks - The sub chunks the chunk starts with, which it takes over. A generator or
     *   a provider builds them and hands them in before the chunk is in a world, and keeps no
     *   reference: a write through one would land without the save cut hearing of it.
     */
    public constructor(
        chunkX = 0,
        chunkZ = 0,
        subChunks: Map<number, SubChunk> = new Map(),
        dimension: DimensionType = Dimensions.Overworld
    ) {
        this.x = chunkX;
        this.z = chunkZ;
        this.hasChanged = false;
        this.dimension = dimension;
        this.minSubChunkY = minSubChunk(dimension);
        this.subChunks = new Array(subChunkCount(dimension));
        this.biomes = new ChunkBiomes(dimension);

        // The argument used to be ignored, so every chunk read back from disk came out empty and
        // the provider silently regenerated terrain on each load.
        for (const [index, subChunk] of subChunks) this.setSubChunk(index, subChunk);
    }

    /**
     * The biome of every block in this chunk, to read. A write goes through {@link setBiome},
     * {@link fillBiomeColumn} or {@link setBiomes}, so a save cut hears of it first.
     */
    public getBiomes(): ReadonlyChunkBiomes {
        return this.biomes;
    }

    /**
     * Replaces the whole biome column, which is what reading one back from disk does, and how a
     * generator hands over the column it built.
     *
     * The chunk takes `biomes` over: the caller keeps no reference and writes nothing through it
     * afterward, since such a write would land without the save cut hearing of it.
     *
     * The payload revision tracks the palette itself, while the epoch distinguishes replacing a
     * palette with another instance at the same revision.
     */
    public setBiomes(biomes: ChunkBiomes): void {
        this.saveCut?.beforeBiomeWrite();
        this.biomes = biomes;
        this.biomesEpoch++;
        this.relistRandomTicks();
        this.markChanged();
        this.invalidateNetworkSerialization();
    }

    /** Replaces the biome at a position, with x and z in world coordinates. */
    public setBiome(x: number, y: number, z: number, biome: number): void {
        this.saveCut?.beforeBiomeWrite();
        this.biomes.set(x & 0xf, y, z & 0xf, biome);
        this.relistRandomTicks();
        this.markChanged();
        this.invalidateNetworkSerialization();
    }

    /** Puts one biome through a whole column, floor to ceiling, with x and z in world coordinates. */
    public fillBiomeColumn(x: number, z: number, biome: number): void {
        this.saveCut?.beforeBiomeWrite();
        this.biomes.fillColumn(x & 0xf, z & 0xf, biome);
        this.relistRandomTicks();
        this.markChanged();
        this.invalidateNetworkSerialization();
    }

    /** The biome at a position, with x and z in world coordinates. */
    public getBiome(x: number, y: number, z: number): number {
        return this.biomes.get(x & 0xf, y, z & 0xf);
    }

    /**
     * The `Data3D` heightmap: one past the highest non-air block of each column, measured from
     * the dimension floor so it stays unsigned, indexed `x * 16 + z`.
     */
    public heightmap(): Uint16Array {
        return new Uint16Array(this.surfaceForNetwork().tops);
    }

    /** Writes the biome-and-border tail required by a request-mode LevelChunk. */
    public networkSerializeRequestSkeleton(): Buffer {
        const revision = this.getNetworkRevision();
        if (this.serializedRequestSkeleton !== null && this.serializedRequestSkeletonAt === revision) {
            return this.serializedRequestSkeleton;
        }

        const stream = new BinaryStream();
        const client = clientRangeOf(this.dimension);
        this.biomes.networkSerialize(stream, subChunkCount(client), minSubChunk(client));

        // Request-mode LevelChunk packets carry no block entities; each one travels with its
        // requested sub chunk so the client never sees an actor beside an unreceived block.
        stream.writeByte(0);

        this.serializedRequestSkeleton = stream.getBuffer();
        this.serializedRequestSkeletonAt = revision;
        return this.serializedRequestSkeleton;
    }

    /**
     * Serializes one requested sub chunk and only the block entities that belong to it.
     * @param y - Absolute subchunk index, including client padding for a shallow vanilla dimension.
     */
    public networkSerializeRequestSubChunk(y: number): Buffer {
        return this.serializeRequestSubChunk(y).bytes;
    }

    /**
     * One requested sub chunk in the two parts a client with the blob cache on is sent: the
     * terrain, which it caches under a hash, and the block entities that belong to the sub chunk,
     * which travel in the packet beside the hash.
     * @param y - Absolute subchunk index, including client padding for a shallow vanilla dimension.
     */
    public networkSerializeRequestSubChunkParts(y: number): { terrain: Buffer; blockEntities: Buffer } {
        const { bytes, terrain } = this.serializeRequestSubChunk(y);
        return { terrain, blockEntities: bytes.subarray(terrain.byteLength) };
    }

    private serializeRequestSubChunk(y: number): SerializedRequestSubChunk {
        const client = clientRangeOf(this.dimension);
        if (!Number.isInteger(y) || y < minSubChunk(client) || y > maxSubChunk(client)) {
            throw new PrismarineWorldErrors.InvalidSubchunkHeight({ y });
        }

        const revision = this.getNetworkRevision();
        const cached = this.serializedRequestSubChunks.get(y);
        if (cached?.revision === revision) return cached;

        // A write in another section moves the chunk's revision and leaves this section's terrain
        // as it was, so only its block entities are written again.
        const subChunk = this.subChunkAtIndex(y) ?? Chunk.EMPTY_SUBCHUNK;
        const subChunkRevision = subChunk.getRevision();
        let terrain = cached?.terrain;
        if (terrain === undefined || cached?.subChunk !== subChunk || cached.subChunkRevision !== subChunkRevision) {
            const stream = new BinaryStream();
            subChunk.networkSerialize(stream);
            terrain = stream.getBuffer();
        }

        const serialized: SerializedRequestSubChunk = {
            revision,
            subChunk,
            subChunkRevision,
            terrain,
            bytes: this.withBlockEntitiesOf(y, terrain)
        };
        this.serializedRequestSubChunks.set(y, serialized);
        return serialized;
    }

    /** A sub chunk's terrain with the block entities that stand in it, or the terrain itself when none does. */
    private withBlockEntitiesOf(y: number, terrain: Buffer): Buffer {
        let stream: BinaryStream | undefined;
        let writer: NBTWriter | undefined;
        for (const blockEntity of this.blockEntities.values()) {
            if (blockEntity.getPosition().getY() >> 4 !== y) continue;
            if (stream === undefined || writer === undefined) {
                stream = new BinaryStream();
                stream.write(terrain);
                writer = new NBTWriter(stream, ByteOrder.LITTLE_ENDIAN);
                writer.setUseVarint(true);
            }
            writer.writeCompound(blockEntity.toNBT());
        }
        return stream?.getBuffer() ?? terrain;
    }

    /**
     * Describes how this sub chunk contributes to the regular and render heightmaps.
     * @param y - Absolute subchunk index.
     */
    public networkSubChunkHeightmaps(y: number): SubChunkHeightmapData {
        const client = clientRangeOf(this.dimension);
        if (!Number.isInteger(y) || y < minSubChunk(client) || y > maxSubChunk(client)) {
            throw new PrismarineWorldErrors.InvalidSubchunkHeight({ y });
        }

        // A dimension under a ceiling has no surface the sky reaches: protocol 2225's pinned BDS
        // answers every sub chunk of the Nether ALL_TOO_HIGH for both maps, the one under the
        // bedrock roof too. A heightmap with the roof in it lit nothing there but fire and lava.
        if (this.dimension.java.hasCeiling) {
            return new SubChunkHeightmapData(HeightMapDataType.ALL_TOO_HIGH, undefined, HeightMapDataType.ALL_TOO_HIGH);
        }

        const surface = this.surfaceForNetwork();
        const described = surface.subChunks.get(y);
        if (described !== undefined) return described;

        // A column's top is one past its highest block, counted from the dimension's floor. An empty
        // column's is 0, which is below every sub chunk, the client's padding under the floor too.
        const base = y * 16 - this.dimension.minY;
        const tooLow = Math.max(base, 0);
        const tooHigh = Math.max(base + 16, 0);
        const heightMapType =
            surface.lowest > tooHigh
                ? HeightMapDataType.ALL_TOO_HIGH
                : surface.highest <= tooLow
                  ? HeightMapDataType.ALL_TOO_LOW
                  : HeightMapDataType.HAS_DATA;
        let heightMap: number[][] | undefined;
        if (heightMapType === HeightMapDataType.HAS_DATA) {
            heightMap = [];
            for (let z = 0; z < 16; z++) {
                const row: number[] = [];
                for (let x = 0; x < 16; x++) {
                    const top = surface.tops[x * 16 + z]!;
                    row.push(top <= tooLow ? -1 : top > tooHigh ? 16 : top - 1 - base);
                }
                heightMap.push(row);
            }
        }

        // The render height map is the same one. Protocol 2225's pinned Bedrock Dedicated Server
        // says so with ALL_COPIED when there is data to copy, and repeats the type when there is
        // none: an all-air section above the ground is ALL_TOO_LOW twice in its answers. ALL_COPIED
        // for every section is not what it sends. ALL_TOO_HIGH is repeated by the same reading and
        // was not in the capture.
        const renderType = heightMapType === HeightMapDataType.HAS_DATA ? HeightMapDataType.ALL_COPIED : heightMapType;
        const description = new SubChunkHeightmapData(heightMapType, heightMap, renderType);
        surface.subChunks.set(y, description);
        return description;
    }

    /**
     * How many sub chunks, counted up from the bottom of the client range, a client in request
     * mode may fetch with `SubChunkRequestPacket`.
     *
     * A count and not the index of the last one, which is how a 2225 client reads it: a column
     * that only fills its lowest sub chunk, like a flat world, must say 1, as an index it is 0
     * and that client requests nothing, so it never gets the floor under it and falls out of the
     * world. A 2193 client is still sent the index; `PlayerSession` makes that adjustment per client.
     */
    public getNetworkSubChunkRequestLimit(): number {
        return this.getNetworkSubChunkCount();
    }

    /** The chunk's surface, found again once anything in the chunk changed. */
    private surfaceForNetwork(): NetworkSurface {
        const revision = this.getNetworkRevision();
        if (this.networkSurface?.revision === revision) return this.networkSurface;

        const tops = new Uint16Array(256);
        let open = tops.length;
        for (let index = this.getTopEmpty() - 1; open > 0 && index >= this.minSubChunkY; index--) {
            const storage = this.subChunkAtIndex(index)?.getBlockStorage();
            if (storage !== undefined) open -= storage.fillColumnTops(tops, index * 16 - this.dimension.minY);
        }

        let lowest = tops[0]!;
        let highest = lowest;
        for (let column = 1; column < tops.length; column++) {
            const top = tops[column]!;
            if (top < lowest) lowest = top;
            if (top > highest) highest = top;
        }

        this.networkSurface = { revision, tops, lowest, highest, subChunks: new Map() };
        return this.networkSurface;
    }

    public getX(): number {
        return this.x;
    }

    public getZ(): number {
        return this.z;
    }

    /** Which generator made this chunk; see {@link ChunkGeneration}. */
    public getGeneration(): ChunkGeneration {
        return this.generation;
    }

    /**
     * Records which generator made this chunk. The stamp is saved with the chunk, so a new one
     * marks the chunk dirty; a provider reading a chunk sets it before
     * {@link Chunk.markLoadedFromDisk}, which clears that again.
     */
    public setGeneration(generation: ChunkGeneration): void {
        if (generation === this.generation) return;
        this.generation = generation;
        this.markChanged();
    }

    /** Ticks players have spent near this chunk; see {@link Chunk.incrementInhabitedTime}. */
    public getInhabitedTime(): number {
        return this.inhabitedTime;
    }

    /** Restores the inhabited time a save held, which leaves the chunk as clean as it was. */
    public setInhabitedTime(ticks: number): void {
        this.inhabitedTime = ticks;
    }

    /**
     * Counts one more tick a player spent near this chunk, Java's `incrementInhabitedTime`. Every
     * `INHABITED_SAVE_TICKS` ticks it marks the chunk changed, so a chunk nothing else changes
     * still saves its count before it unloads, losing at most that many ticks.
     */
    public incrementInhabitedTime(): void {
        this.inhabitedTime += 1;
        if (this.inhabitedTime % INHABITED_SAVE_TICKS === 0) this.markChanged();
    }

    public getHasChanged(): boolean {
        return this.hasChanged;
    }

    /**
     * How many changes the chunk has had, a count that only grows. Two readings that match say
     * nothing changed between them, which is how a fresh chunk queued for a write of its own is
     * told apart from one gameplay touched since (ADR 0018).
     */
    public changeCount(): number {
        return this.changes;
    }

    /**
     * Records that this chunk now matches what is on disk.
     *
     * Without it `hasChanged` only ever goes true, so every chunk a player has walked through is
     * rewritten on every save for the rest of the session - and a chunk that was only *read* from
     * disk would be written straight back out.
     */
    public markSaved(): void {
        this.markSavedAs(this.persistedStateNow());
    }

    /**
     * What a save of this chunk as it is now writes, for {@link Chunk.markSavedAs} once the
     * save is on disk.
     */
    public persistedStateNow(): ChunkPersistedState {
        const subChunkKeys = new Set<number>();
        for (const index of this.subChunkOrder) {
            const subChunk = this.subChunkAtIndex(index);
            if (
                subChunk !== null &&
                (!subChunk.isEmpty() ||
                    (this.persistedSubChunkKeys.has(index) &&
                        this.persistedSubChunkRevisions.get(index) === subChunk.getRevision()))
            ) {
                subChunkKeys.add(index);
            }
        }
        const blockEntitiesPresent =
            this.blockEntities.size > 0 ||
            (this.persistedBlockEntitiesPresent && this.persistedBlockEntityRevision === this.blockEntityRevision);
        return this.stateWith(subChunkKeys, blockEntitiesPresent);
    }

    /**
     * Records that the save holds this chunk as it was when `state` was taken. The chunk stays
     * dirty if it changed since, so the next save writes the change.
     */
    public markSavedAs(state: ChunkPersistedState): void {
        // A pass that cut the chunk can commit after a later write of it was held, such as the
        // unload pass's (ADR 0018). That write lands after the pass, so the save holds the newer
        // state, and taking the older one back would mark a saved chunk dirty again.
        if (state.changes < this.persistedChanges) return;
        this.recordPersistedState(state);
        this.hasChanged = this.changes !== state.changes;
    }

    /** Marks this chunk dirty when a non-block change needs to be written. */
    public markChanged(): void {
        this.hasChanged = true;
        this.changes++;
    }

    /** Marks an actor-only edit, without marking block, biome, or block-entity data dirty. */
    public markEntitiesChanged(): void {
        this.markChanged();
        this.entityRevision++;
    }

    /** Records the exact sub chunk keys found when a provider loads this chunk. */
    public markLoadedFromDisk(subChunkKeys: Iterable<number>, blockEntitiesPresent: boolean): void {
        this.recordPersistedState(this.stateWith(new Set(subChunkKeys), blockEntitiesPresent));
        this.hasChanged = false;
    }

    /**
     * Hands the chunk to a save cut that has not finished encoding it, or takes it back with
     * null. See {@link ChunkSaveCutHook}.
     */
    public setSaveCut(hook: ChunkSaveCutHook | null): void {
        this.saveCut = hook;
    }

    /** Has the save cut that still holds part of this chunk encode it now; see {@link ChunkSaveCutHook.finish}. */
    public finishSaveCut(): void {
        this.saveCut?.finish();
    }

    /** The provider's section-level write plan, derived from the last successful save. */
    public getPersistenceChanges(): ChunkPersistenceChanges {
        const initial = !this.persistenceInitialized;
        const indices = new Set([...this.persistedSubChunkRevisions.keys(), ...this.subChunkOrder]);
        const subChunks: Array<{ index: number; subChunk: SubChunk | null; stored: boolean }> = [];

        for (const index of indices) {
            const subChunk = this.subChunkAtIndex(index);
            const revision = subChunk?.getRevision() ?? -1;
            const wasStored = this.persistedSubChunkKeys.has(index);
            const wasChanged = initial || this.persistedSubChunkRevisions.get(index) !== revision;
            const shouldBeStored = subChunk === null ? false : wasChanged ? !subChunk.isEmpty() : wasStored;
            if (wasChanged || shouldBeStored !== wasStored) {
                if (shouldBeStored || wasStored) subChunks.push({ index, subChunk, stored: shouldBeStored });
            }
        }

        const biomeRevision = this.biomes.getRevision();
        const data3D =
            initial || this.persistedBiomeEpoch !== this.biomesEpoch || this.persistedBiomeRevision !== biomeRevision;
        const blockEntities =
            initial ||
            this.persistedBlockEntityRevision !== this.blockEntityRevision ||
            this.persistedBlockEntitiesPresent !== this.blockEntities.size > 0;
        const entities = initial || this.persistedEntityRevision !== this.entityRevision;

        return { initial, subChunks, data3D: data3D || subChunks.length > 0, blockEntities, entities };
    }

    /** This chunk's revisions now, with the keys and block entity record a save holds. */
    private stateWith(subChunkKeys: ReadonlySet<number>, blockEntitiesPresent: boolean): ChunkPersistedState {
        return {
            subChunkRevisions: new Map(
                this.subChunkOrder.map((index) => [index, this.subChunkAtIndex(index)?.getRevision() ?? -1])
            ),
            subChunkKeys,
            biomeEpoch: this.biomesEpoch,
            biomeRevision: this.biomes.getRevision(),
            blockEntityRevision: this.blockEntityRevision,
            entityRevision: this.entityRevision,
            blockEntitiesPresent,
            changes: this.changes
        };
    }

    private recordPersistedState(state: ChunkPersistedState): void {
        this.persistenceInitialized = true;
        this.persistedSubChunkRevisions = new Map(state.subChunkRevisions);
        this.persistedSubChunkKeys = new Set(state.subChunkKeys);
        this.persistedBiomeEpoch = state.biomeEpoch;
        this.persistedBiomeRevision = state.biomeRevision;
        this.persistedBlockEntityRevision = state.blockEntityRevision;
        this.persistedEntityRevision = state.entityRevision;
        this.persistedBlockEntitiesPresent = state.blockEntitiesPresent;
        this.persistedChanges = state.changes;
    }

    /** Holds an actor read from disk until the world can create it. */
    public addStoredEntity(entity: NBTTagCompound): void {
        this.storedEntities.push(entity);
    }

    /** Hands off actors read from disk and forgets them. */
    public takeStoredEntities(): NBTTagCompound[] {
        return this.storedEntities.splice(0, this.storedEntities.length);
    }

    public getDimension(): DimensionType {
        return this.dimension;
    }

    public getMinY(): number {
        return this.dimension.minY;
    }

    public getMaxY(): number {
        return maxY(this.dimension);
    }

    public getHeight(): number {
        return this.storedSubChunkCount;
    }

    /**
     * The index one above the highest sub chunk holding anything, so empty ones off the top are
     * not sent.
     *
     * Absolute, and so negative for a column that is empty above the floor - callers wanting a
     * count want {@link getSubChunkCount}.
     */
    public getTopEmpty(): number {
        const floor = minSubChunk(this.dimension);
        let topEmpty = maxSubChunk(this.dimension);

        while (topEmpty >= floor && (this.subChunkAtIndex(topEmpty)?.isEmpty() ?? true)) {
            topEmpty--;
        }

        return topEmpty + 1;
    }

    /** How many sub chunks the network payload carries, counting up from the dimension floor. */
    public getSubChunkCount(): number {
        return this.getTopEmpty() - minSubChunk(this.dimension);
    }

    /**
     * One past the highest y this chunk stores a block for.
     *
     * Everything above it is air, because {@link getBlock} answers with air for a y no sub chunk
     * covers. The light engine reads it to start a fresh chunk's column scan below the open sky
     * rather than at the world ceiling, which is most of the blocks it would otherwise read.
     *
     * Sub chunk resolution rather than per column, and deliberately not {@link getTopEmpty}: a
     * sub chunk that exists is counted whether or not it holds anything, because "its palette has
     * one entry" is not the same statement as "it is all air", and this answer has to be an upper
     * bound that no block sits above.
     * @returns {number} One past the highest stored y, or the dimension floor for a chunk that
     * holds no sub chunk at all.
     */
    public getTopStoredY(): number {
        let top = this.dimension.minY;
        for (const index of this.subChunkOrder) {
            const above = (index + 1) * 16;
            if (above > top) top = above;
        }

        return top;
    }

    /**
     * Returns the Chunk slice at the given index, which is signed - the Overworld's floor is -4.
     *
     * Read-only: a block write goes through {@link setBlockRuntimeId}, {@link setBlock} or
     * {@link fillColumn}, which tell a save cut holding the sub chunk before the write lands.
     * @param {number} y - The sub chunk index to get.
     */
    public getSubChunk(y: number): ReadonlySubChunk | null {
        if (y < minSubChunk(this.dimension) || y > maxSubChunk(this.dimension)) {
            throw new PrismarineWorldErrors.SubChunkOutOfRange({ y });
        }

        return this.subChunkAtIndex(y);
    }

    /**
     * Packs section indices after generation or loading completes.
     *
     * @internal The world calls this once the provider has finished every write to the chunk.
     */
    public packBlockStorage(): void {
        for (const index of this.subChunkOrder) {
            for (const storage of this.subChunkAtIndex(index)!.getStorages()) storage.pack();
        }
        this.invalidateNetworkSerialization();
    }

    /**
     * The sub chunk at `y`, created empty when there is none, to read. Creating one writes no
     * block, so the chunk is not marked changed.
     * @param {number} y - The sub chunk index, signed.
     */
    public getOrCreateSubChunk(y: number): ReadonlySubChunk {
        return this.subChunkAtIndex(y) ?? this.createSubChunk(y);
    }

    /** Puts an empty sub chunk at `index`, for a write that is about to reach it. */
    private createSubChunk(index: number): SubChunk {
        this.saveCut?.beforeSubChunkWrite(index);
        const subChunk = new SubChunk();
        this.setSubChunk(index, subChunk);
        return subChunk;
    }

    /** Iterates stored sub chunks in insertion order without allocating a Map view. */
    public *getSubChunkEntries(): IterableIterator<[number, ReadonlySubChunk]> {
        for (const index of this.subChunkOrder) {
            yield [index, this.subChunks[index - this.minSubChunkY]!];
        }
    }

    /** Returns a Map snapshot of stored sub chunks in insertion order. */
    public getSubChunks(): Map<number, ReadonlySubChunk> {
        return new Map(this.getSubChunkEntries());
    }

    private subChunkAtIndex(index: number): SubChunk | null {
        const offset = index - this.minSubChunkY;
        if (offset < 0 || offset >= this.subChunks.length) return null;
        return this.subChunks[offset] ?? null;
    }

    private setSubChunk(index: number, subChunk: SubChunk): void {
        const offset = index - this.minSubChunkY;
        if (offset < 0 || offset >= this.subChunks.length) {
            throw new PrismarineWorldErrors.SubChunkOutOfRange({ y: index });
        }

        if (this.subChunks[offset] === undefined) {
            this.subChunkOrder.push(index);
            this.storedSubChunkCount++;
        }
        if (this.subChunks[offset] !== subChunk) {
            this.subChunkLayoutRevision++;
            // A read that kept the section it last read from must not answer from the old one.
            BlockStorage.writeEpoch++;
            this.relistRandomTicks();
        }
        this.subChunks[offset] = subChunk;
        subChunk.attachWriteCounter(this.blockWrites);
    }

    /**
     * The sections a random tick draws positions in, each with the live mask of its blocks that
     * take one, in the order the sub chunks were stored.
     *
     * The answer is the same list until a section gets its first block that takes one, the chunk
     * gets another section or a biome of it is written. {@link BlockStorage.randomTickEpoch} moves
     * then, so who made something from the list knows when to ask again.
     */
    public getRandomTickSections(): RandomTickSections {
        const schemaRevision = BlockStateSchemas.getRevision();
        if (
            this.cachedRandomTickSections !== undefined &&
            this.cachedRandomTickSchemaRevision === schemaRevision &&
            // Another chunk may have moved the epoch, which this one's own count tells.
            (this.cachedRandomTickEpoch === BlockStorage.randomTickEpoch ||
                (!this.blockWrites.shared && this.cachedRandomTickChanges === this.blockWrites.randomTickChanges))
        )
            return this.cachedRandomTickSections;

        const sections = new RandomTickSections();
        for (const index of this.subChunkOrder) {
            const mask = this.subChunks[index - this.minSubChunkY]!.getRandomTickMask();
            if (mask !== undefined) sections.add(this.x * 16, index * 16, this.z * 16, mask);
        }

        this.cachedRandomTickSchemaRevision = schemaRevision;
        this.cachedRandomTickEpoch = BlockStorage.randomTickEpoch;
        this.cachedRandomTickChanges = this.blockWrites.randomTickChanges;
        this.cachedRandomTickSections = sections;
        return sections;
    }

    /** Has who asked for {@link getRandomTickSections} ask again, and get another list. */
    private relistRandomTicks(): void {
        if (this.cachedRandomTickSections === undefined) return;

        this.cachedRandomTickSections = undefined;
        BlockStorage.randomTickEpoch++;
    }

    /**
     * Whether no block of this chunk was written since a check that saw these counts. A write
     * anywhere moves the process-wide epoch, so the chunk's own count answers more often; it is
     * trusted only while no sub chunk or storage of the chunk was also handed to another.
     */
    private blocksUnwrittenSince(epoch: number, writes: number): boolean {
        return epoch === BlockStorage.writeEpoch || (!this.blockWrites.shared && writes === this.blockWrites.count);
    }

    /**
     * The index a block entity is filed under.
     *
     * The y offset is taken from the dimension floor so the whole 384 block range is a positive
     * number, which keeps the key a plain integer rather than something that has to encode a sign.
     */
    private blockEntityIndex(x: number, y: number, z: number): number {
        return (((y - this.dimension.minY) & 0x1ff) << 8) | ((x & 0xf) << 4) | (z & 0xf);
    }

    public getBlockEntity(x: number, y: number, z: number): BlockEntity | null {
        return this.blockEntities.get(this.blockEntityIndex(x, y, z)) ?? null;
    }

    /** Files a block entity at its own position, which it carries in world coordinates. */
    public setBlockEntity(blockEntity: BlockEntity): void {
        const position = blockEntity.getPosition();
        const index = this.blockEntityIndex(position.getX(), position.getY(), position.getZ());
        const previous = this.blockEntities.get(index);
        let order = this.blockEntityOrder.get(index);
        if (order === undefined) {
            order = this.nextBlockEntityOrder++;
            this.blockEntityOrder.set(index, order);
            this.removedBlockEntityOrder.delete(index);
        } else if (previous instanceof Furnace) {
            this.removeIndexedBlockEntity(this.furnaces, index);
        } else if (previous instanceof BrewingStand) {
            this.removeIndexedBlockEntity(this.brewingStands, index);
        } else if (previous instanceof MobSpawner) {
            this.removeIndexedBlockEntity(this.mobSpawners, index);
        } else if (previous instanceof Hopper) {
            this.removeIndexedBlockEntity(this.hoppers, index);
        }

        if (previous instanceof Furnace || blockEntity instanceof Furnace) this.cachedFurnaces = undefined;
        if (previous instanceof BrewingStand || blockEntity instanceof BrewingStand)
            this.cachedBrewingStands = undefined;
        if (previous instanceof MobSpawner || blockEntity instanceof MobSpawner) this.cachedMobSpawners = undefined;
        if (previous instanceof Hopper || blockEntity instanceof Hopper) this.cachedHoppers = undefined;
        this.blockEntities.set(index, blockEntity);
        if (blockEntity instanceof Furnace)
            this.insertIndexedBlockEntity(this.furnaces, { index, order, entity: blockEntity });
        else if (blockEntity instanceof BrewingStand)
            this.insertIndexedBlockEntity(this.brewingStands, { index, order, entity: blockEntity });
        else if (blockEntity instanceof MobSpawner)
            this.insertIndexedBlockEntity(this.mobSpawners, { index, order, entity: blockEntity });
        else if (blockEntity instanceof Hopper)
            this.insertIndexedBlockEntity(this.hoppers, { index, order, entity: blockEntity });
        this.noteTickableKinds();

        this.markChanged();
        this.blockEntityRevision++;
        this.invalidateNetworkSerialization();
    }

    /**
     * Files a removed block entity again in the place it held among this chunk's block entities,
     * which is how the change log undoes its removal: the chunk serializes them in that order.
     * One that was never removed here is filed as {@link setBlockEntity} files it.
     */
    public restoreBlockEntity(blockEntity: BlockEntity): void {
        const position = blockEntity.getPosition();
        const index = this.blockEntityIndex(position.getX(), position.getY(), position.getZ());
        const order = this.removedBlockEntityOrder.get(index);
        if (order === undefined || this.blockEntityOrder.has(index)) {
            this.setBlockEntity(blockEntity);
            return;
        }

        this.removedBlockEntityOrder.delete(index);
        this.blockEntityOrder.set(index, order);
        this.setBlockEntity(blockEntity);
        const filed = [...this.blockEntities].sort(
            ([left], [right]) => this.blockEntityOrder.get(left)! - this.blockEntityOrder.get(right)!
        );
        this.blockEntities.clear();
        for (const [key, entity] of filed) this.blockEntities.set(key, entity);
    }

    public removeBlockEntity(x: number, y: number, z: number): boolean {
        const index = this.blockEntityIndex(x, y, z);
        const removedEntity = this.blockEntities.get(index);
        const removed = this.blockEntities.delete(index);
        if (removed) {
            const order = this.blockEntityOrder.get(index);
            if (order !== undefined) this.removedBlockEntityOrder.set(index, order);
            this.blockEntityOrder.delete(index);
            if (removedEntity instanceof Furnace) {
                this.removeIndexedBlockEntity(this.furnaces, index);
                this.cachedFurnaces = undefined;
            } else if (removedEntity instanceof BrewingStand) {
                this.removeIndexedBlockEntity(this.brewingStands, index);
                this.cachedBrewingStands = undefined;
            } else if (removedEntity instanceof MobSpawner) {
                this.removeIndexedBlockEntity(this.mobSpawners, index);
                this.cachedMobSpawners = undefined;
            } else if (removedEntity instanceof Hopper) {
                this.removeIndexedBlockEntity(this.hoppers, index);
                this.cachedHoppers = undefined;
            }
            this.noteTickableKinds();
            this.markChanged();
            this.blockEntityRevision++;
            this.invalidateNetworkSerialization();
        }

        return removed;
    }

    /**
     * The mob spawn list, live, for a generation pass to append to.
     * @returns {EntitySpawn[]} The list itself, not a copy.
     */
    public getEntitySpawns(): EntitySpawn[] {
        return this.entitySpawns;
    }

    /**
     * Hands over the mobs generation left here and forgets them.
     *
     * Draining rather than reading is what makes this safe to call on every load: a chunk that has
     * already had its villagers created has nothing left to hand over, so unloading and reloading
     * the area cannot breed a second village worth of them.
     * @returns {EntitySpawn[]} What was waiting, which may be nothing.
     */
    public takeEntitySpawns(): EntitySpawn[] {
        return this.entitySpawns.splice(0, this.entitySpawns.length);
    }

    /**
     * The fluid ticks waiting for a world, live, for a generator or a provider to append to.
     * @returns {PendingFluidTick[]} The list itself, not a copy.
     */
    public getPendingFluidTicks(): PendingFluidTick[] {
        return this.pendingFluidTicks;
    }

    /**
     * Hands over the fluid ticks waiting for a world and forgets them, so a chunk that stays in
     * memory across an unload and a reload does not schedule them twice.
     * @returns {PendingFluidTick[]} What was waiting, which may be nothing.
     */
    public takePendingFluidTicks(): PendingFluidTick[] {
        return this.pendingFluidTicks.splice(0, this.pendingFluidTicks.length);
    }

    /**
     * The block ticks the chunk was saved with, live, for a provider to append to.
     * @returns {PendingBlockTick[]} The list itself, not a copy.
     */
    public getPendingBlockTicks(): PendingBlockTick[] {
        return this.pendingBlockTicks;
    }

    /**
     * Hands over the block ticks waiting for a world and forgets them, as
     * {@link Chunk.takePendingFluidTicks} does the fluid ones.
     * @returns {PendingBlockTick[]} What was waiting, which may be nothing.
     */
    public takePendingBlockTicks(): PendingBlockTick[] {
        return this.pendingBlockTicks.splice(0, this.pendingBlockTicks.length);
    }

    /**
     * The blocks waiting for a world to settle them against their neighbors, live, for a generator
     * to append to and for the world to keep the ones it could not settle yet.
     * @returns {PendingShapeUpdate[]} The list itself, not a copy.
     */
    public getPendingShapeUpdates(): PendingShapeUpdate[] {
        return this.pendingShapeUpdates;
    }

    /**
     * Hands over the blocks waiting for a shape update and forgets them.
     * @returns {PendingShapeUpdate[]} What was waiting, which may be nothing.
     */
    public takePendingShapeUpdates(): PendingShapeUpdate[] {
        return this.pendingShapeUpdates.splice(0, this.pendingShapeUpdates.length);
    }

    /**
     * Whether the chunk's stored record holds block or fluid ticks, or a save pass not yet committed
     * is writing one that does. Such a chunk is saved again even when nothing in it changed, so a
     * record whose ticks have run without moving a block is cleared rather than scheduling them a
     * second time on the next load.
     */
    public hasStoredTicks(): boolean {
        return this.storedTicks || this.outstandingTickRecords > 0;
    }

    /**
     * Records whether the chunk's stored record holds ticks, as a provider read it or a save pass
     * committed it.
     * @internal
     */
    public setStoredTicks(stored: boolean): void {
        this.storedTicks = stored;
    }

    /**
     * Counts a save pass that has put a `PendingTicks` record with ticks in its batch, until it
     * commits or is abandoned: until then the database may yet hold those ticks.
     * @param outstanding - True when the pass puts the record, false when it settles.
     * @internal
     */
    public setTickRecordOutstanding(outstanding: boolean): void {
        this.outstandingTickRecords = Math.max(0, this.outstandingTickRecords + (outstanding ? 1 : -1));
    }

    /** Records that a provider generated this chunk rather than reading it from storage. */
    public markFreshlyGenerated(): void {
        this.freshlyGenerated = true;
    }

    /**
     * Whether a provider generated this chunk for the load that is entering it, and forgets it, so
     * a chunk object that stays in memory across an unload and a reload settles once.
     * @returns {boolean} True the first time it is asked after {@link markFreshlyGenerated}.
     */
    public takeFreshlyGenerated(): boolean {
        const generated = this.freshlyGenerated;
        this.freshlyGenerated = false;
        return generated;
    }

    /**
     * Keeps the light a generation worker computed for this chunk alone, for the world's light
     * model to adopt instead of scanning the chunk.
     * @param light - The chunk's light, computed from the blocks it holds now.
     */
    public setFirstLight(light: ChunkLight): void {
        this.firstLight = { light, blockRevision: this.getBlockRevision() };
    }

    /**
     * The first light kept with {@link setFirstLight}, and forgets it. Undefined when there is none,
     * or when a block changed since it was computed, which leaves the world to scan the chunk.
     */
    public takeFirstLight(): ChunkLight | undefined {
        const kept = this.firstLight;
        this.firstLight = undefined;
        if (kept === undefined || kept.blockRevision !== this.getBlockRevision()) return undefined;
        return kept.light;
    }

    public getBlockEntities(): IterableIterator<BlockEntity> {
        return this.blockEntities.values();
    }

    /** Furnaces in their original insertion order, without scanning unrelated entities. */
    public getFurnaces(): IterableIterator<Furnace> {
        const snapshot = (this.cachedFurnaces ??= this.furnaces.map(({ entity }) => entity));
        return snapshot[Symbol.iterator]();
    }

    /** Brewing stands in their original insertion order, without scanning unrelated entities. */
    public getBrewingStands(): IterableIterator<BrewingStand> {
        const snapshot = (this.cachedBrewingStands ??= this.brewingStands.map(({ entity }) => entity));
        return snapshot[Symbol.iterator]();
    }

    /** Spawners in their original insertion order, without scanning unrelated entities. */
    public getMobSpawners(): IterableIterator<MobSpawner> {
        const snapshot = (this.cachedMobSpawners ??= this.mobSpawners.map(({ entity }) => entity));
        return snapshot[Symbol.iterator]();
    }

    /** Hoppers in their original insertion order, without scanning unrelated entities. */
    public getHoppers(): IterableIterator<Hopper> {
        const snapshot = (this.cachedHoppers ??= this.hoppers.map(({ entity }) => entity));
        return snapshot[Symbol.iterator]();
    }

    /** Number of block entities with a per-tick update. */
    public getTickableBlockEntityCount(): number {
        return this.furnaces.length + this.brewingStands.length + this.mobSpawners.length + this.hoppers.length;
    }

    /** Which kinds of block entity with a per-tick update the chunk holds, as {@link TickableKind} bits. */
    public tickableKinds(): number {
        return this.heldTickableKinds;
    }

    /** Reads {@link tickableKinds} from the lists, after one of them changed. */
    private noteTickableKinds(): void {
        const kinds =
            (this.furnaces.length > 0 ? TickableKind.Furnace : 0) |
            (this.brewingStands.length > 0 ? TickableKind.BrewingStand : 0) |
            (this.mobSpawners.length > 0 ? TickableKind.MobSpawner : 0) |
            (this.hoppers.length > 0 ? TickableKind.Hopper : 0);
        if (kinds === this.heldTickableKinds) return;
        this.heldTickableKinds = kinds;
        Chunk.tickableEpoch++;
    }

    private insertIndexedBlockEntity<T extends BlockEntity>(
        entries: Array<{ readonly index: number; readonly order: number; readonly entity: T }>,
        entry: { readonly index: number; readonly order: number; readonly entity: T }
    ): void {
        let low = 0;
        let high = entries.length;
        while (low < high) {
            const middle = (low + high) >>> 1;
            if (entries[middle]!.order < entry.order) low = middle + 1;
            else high = middle;
        }
        entries.splice(low, 0, entry);
    }

    private removeIndexedBlockEntity<T extends BlockEntity>(
        entries: Array<{ readonly index: number; readonly order: number; readonly entity: T }>,
        index: number
    ): void {
        const entryIndex = entries.findIndex((entry) => entry.index === index);
        if (entryIndex !== -1) entries.splice(entryIndex, 1);
    }

    /**
     * The height of the topmost block that is not air, or null for an empty column.
     *
     * Used to find ground to stand on. It walks down from the highest sub chunk that holds
     * anything rather than from the world ceiling, so an ordinary column costs a handful of
     * reads instead of the full height.
     *
     * Null rather than -1: with a floor below zero, -1 is a real height a real block can sit at.
     */
    public getHighestBlockAt(x: number, z: number): number | null {
        const air = BlockRuntimeIds.getByName('minecraft:air');

        for (let y = this.getTopEmpty() * 16 - 1; y >= this.dimension.minY; y--) {
            if (this.getBlockRuntimeId(x & 0xf, y, z & 0xf) !== air) return y;
        }

        return null;
    }

    /**
     * Returns block legacy id (DATA) in the corresponding sub chunk.
     * Use world to get the actual block instance (this is to keep code clean).
     * @param {Vector3 | number} x - block x.
     * @param {number} [y=0] - block y.
     * @param {number} [z=0] - block z.
     * @param {number} [layer=0] - block storage layer (0 for blocks, 1 for liquids).
     */
    public getBlock(x: Vector3 | number, y: number = 0, z: number = 0, layer = 0): BlockState {
        if (x instanceof Vector3) {
            return this.getBlock(x.getX(), x.getY(), x.getZ(), layer);
        }

        const subChunk = this.subChunkAt(y);
        if (!subChunk) return BlockStateSchemas.get('minecraft:air')!.getDefaultState();
        return subChunk.getBlock(x, y & 0xf, z, layer);
    }

    /**
     * The sub chunk holding `y`, or null when there is none - including when `y` is outside the
     * dimension entirely. Reading past the floor or the ceiling is air, not an error; only the
     * structural {@link getSubChunk} is strict about its index.
     */
    private subChunkAt(y: number): SubChunk | null {
        if (y < this.dimension.minY || y > maxY(this.dimension)) return null;

        // `>> 4` floors towards negative infinity, which is what a floor below zero needs.
        // The y guard also guarantees this offset is inside the dimension-sized array.
        return this.subChunks[(y >> 4) - this.minSubChunkY] ?? null;
    }

    /**
     * Sets a block into the chunk, in the state the block carries.
     * @param {number} x - block x
     * @param {number} y - block y
     * @param {number} z - block z
     * @param {Block} block - block to set
     * @param {number} [layer=0] - block storage layer (0 for blocks, 1 for liquids)
     * @throws when this server has no such block, or the block carries a state its schema rejects.
     */
    public setBlock(x: number, y: number, z: number, block: Block, layer = 0): void {
        const name = block.getStateName();
        const runtimeId = BlockRuntimeIds.tryGetByState(name, block.states);
        if (runtimeId === null) {
            throw new PrismarineWorldErrors.UnknownBlockState({ name, states: JSON.stringify(block.states) });
        }

        this.setBlockRuntimeId(x, y, z, runtimeId, layer);
    }

    /**
     * The runtime id at a position, or air's where no sub chunk has been created.
     *
     * The counterpart to {@link setBlockRuntimeId}, for decoration passes that only need
     * to know what is already there.
     */
    public getBlockRuntimeId(x: number, y: number, z: number, layer = 0): number {
        const subChunk = this.subChunkAt(y);
        if (!subChunk) return BlockRuntimeIds.getByName('minecraft:air');

        return subChunk.getBlockRuntimeId(x, y & 0xf, z, layer);
    }

    /**
     * Places an already resolved runtime id.
     *
     * World generation uses a handful of blocks for tens of thousands of placements, so
     * resolving the id once and calling this is much cheaper than handing {@link setBlock}
     * a `Block` and having it resolve the same id every time.
     */
    public setBlockRuntimeId(x: number, y: number, z: number, runtimeId: number, layer = 0): void {
        // Strict on the way in: a write outside the dimension is a caller bug, and silently
        // dropping it would show up much later as a hole in the terrain.
        const index = this.requireSubChunkIndex(y);
        this.saveCut?.beforeSubChunkWrite(index);
        const subChunk = this.subChunkAtIndex(index) ?? this.createSubChunk(index);
        subChunk.setBlock(x, y & 0xf, z, runtimeId, layer);

        // Whatever block entity stood here belonged to the block that just went away. Leaving it
        // behind would write an orphan tile the game complains about, at a position where there
        // is no longer anything to own it.
        if (layer === 0 && this.blockEntities.size > 0) this.removeBlockEntity(x, y, z);

        this.markChanged();
        this.invalidateNetworkSerialization();
        this.firstLight = undefined;
    }

    /**
     * Puts a logged block back, which is how the change log undoes a block write.
     *
     * {@link setBlockRuntimeId} without clearing the block entity: the log records a block entity
     * of its own, and the undo puts it back itself.
     */
    public restoreBlockRuntimeId(x: number, y: number, z: number, runtimeId: number, layer = 0): void {
        const index = this.requireSubChunkIndex(y);
        this.saveCut?.beforeSubChunkWrite(index);
        const subChunk = this.subChunkAtIndex(index) ?? this.createSubChunk(index);
        subChunk.setBlock(x, y & 0xf, z, runtimeId, layer);
        this.markChanged();
        this.invalidateNetworkSerialization();
        this.firstLight = undefined;
    }

    private requireSubChunkIndex(y: number): number {
        if (y < this.dimension.minY || y > maxY(this.dimension)) {
            throw new PrismarineWorldErrors.BlockOutsideHeightRange({
                y,
                name: this.dimension.name,
                minY: this.dimension.minY,
                maxY: maxY(this.dimension)
            });
        }

        return y >> 4;
    }

    /**
     * Fills a vertical run of one block, inclusive at both ends.
     *
     * Terrain is built in columns, and a column is a few long runs of the same material.
     * Going through {@link setBlockRuntimeId} per block would look the sub chunk up for
     * every one of them; this looks it up once per 16 block span instead.
     */
    public fillColumn(x: number, z: number, fromY: number, toY: number, runtimeId: number, layer = 0): void {
        if (toY < fromY) return;

        for (let y = fromY; y <= toY;) {
            const index = this.requireSubChunkIndex(y);
            this.saveCut?.beforeSubChunkWrite(index);
            const subChunk = this.subChunkAtIndex(index) ?? this.createSubChunk(index);

            // Stop at whichever comes first: the end of the run, or the sub chunk boundary.
            const spanEnd = Math.min(toY, (index + 1) * 16 - 1);
            for (; y <= spanEnd; y++) {
                subChunk.setBlock(x, y & 0xf, z, runtimeId, layer);
            }
        }

        this.markChanged();
        this.invalidateNetworkSerialization();
        this.firstLight = undefined;
    }

    /**
     * Both chunk coordinates as one number, which is how a map of loaded chunks is keyed.
     *
     * Twenty-two bits an axis, so a key is at most 2^44 and stays an exact integer in a double.
     * That covers chunks from -2097152 to 2097151 on each axis, against a world border at
     * 30000000 blocks - 1875000 chunks - so every coordinate the game can reach has its own key.
     *
     * A number rather than the 64 bit `bigint` this used to return. The light engine asks the
     * world for a block's chunk once per block it scans, and a BigInt key allocates on every
     * call and hashes slower; packing and looking up a chunk is about twice as fast this way,
     * which was 37% of the self time of a start region preload.
     * @param {number} chunkX - Target Chunk X coordinate.
     * @param {number} chunkZ - Target Chunk Z coordinate.
     * @returns {number} An exact integer holding both coordinates.
     */
    public static packXZ(chunkX: number, chunkZ: number): number {
        return (chunkX & CHUNK_KEY_MASK) * CHUNK_KEY_STRIDE + (chunkZ & CHUNK_KEY_MASK);
    }

    /**
     * The two chunk coordinates a key was packed from.
     * @param {number} packed - Target Chunk coordinate hash.
     * @returns {number[]} An array containing decoded Chunk X and Z coordinates.
     */
    public static unpackXZ(packed: number): number[] {
        const x = Math.floor(packed / CHUNK_KEY_STRIDE);
        return [signExtendChunkAxis(x), signExtendChunkAxis(packed - x * CHUNK_KEY_STRIDE)];
    }

    /**
     * Revision of everything included in a LevelChunk payload.
     *
     * Whoever built a sub chunk or a biome column can still write through it, and so can a plugin
     * the compiler never checked, so their revisions are sampled here instead of relying on the
     * chunk's write methods to invalidate a network cache. The
     * sampled values are retained in place so checking them does not allocate on each send.
     * @returns A per-chunk revision that changes when the serialized contents change.
     */
    public getNetworkRevision(): number {
        let changed =
            this.storedSubChunkCount !== this.observedStoredSubChunkCount ||
            this.biomesEpoch !== this.observedBiomesEpoch ||
            this.biomes.getRevision() !== this.observedBiomeRevision ||
            this.blockEntityRevision !== this.observedBlockEntityRevision ||
            this.subChunkOrder.length !== this.observedSubChunkRevisions.length;
        for (let index = 0; index < this.subChunkOrder.length; index++) {
            const revision = this.subChunkAtIndex(this.subChunkOrder[index]!)!.getRevision();
            if (revision !== this.observedSubChunkRevisions[index]) changed = true;
            this.observedSubChunkRevisions[index] = revision;
        }

        if (changed) {
            this.observedStoredSubChunkCount = this.storedSubChunkCount;
            this.observedBiomesEpoch = this.biomesEpoch;
            this.observedBiomeRevision = this.biomes.getRevision();
            this.observedBlockEntityRevision = this.blockEntityRevision;
            this.networkRevision++;
        }

        return this.networkRevision;
    }

    /**
     * The block-state revision used to keep per-chunk navigation reads valid.
     * Subchunk revisions also cover column fills and a write that reached a sub chunk directly.
     */
    public getBlockRevision(): number {
        const cache = this.blockRevisionCache;
        if (cache.layout === this.subChunkLayoutRevision && this.blocksUnwrittenSince(cache.epoch, cache.writes))
            return cache.total;

        let total = this.storedSubChunkCount;
        for (const index of this.subChunkOrder) total += this.subChunkAtIndex(index)!.getRevision();
        cache.epoch = BlockStorage.writeEpoch;
        cache.writes = this.blockWrites.count;
        cache.layout = this.subChunkLayoutRevision;
        cache.total = total;
        return total;
    }

    public networkSerialize(): Buffer {
        // Asking the sub chunks rather than trusting a flag set by the two methods here that
        // happen to remember to. `getSubChunk` hands out the real, mutable sub chunk - the
        // cave carver writes through it - so a chunk could be serialized, changed, and
        // serialised again to the same stale bytes, while reads showed the new block. The
        // terrain the client got was simply wrong, with nothing to suggest it.
        const mutations = this.getNetworkRevision();
        if (this.serialized && this.serializedAt === mutations) return this.serialized;
        this.serializedNetworkBlobs = null;

        const stream = new BinaryStream();
        const floor = minSubChunk(this.dimension);
        const client = clientRangeOf(this.dimension);

        // The client's floor for this dimension id is fixed, -64 in the Overworld whatever we
        // think, so a dimension whose floor is above it has to make up the difference in empty sub
        // chunks. For the real Overworld, the Nether and the End the loop below is the whole story
        // and this writes nothing.
        for (let y = minSubChunk(client); y < floor; ++y) {
            Chunk.EMPTY_SUBCHUNK.networkSerialize(stream);
        }

        for (let y = floor; y < this.getTopEmpty(); ++y) {
            (this.subChunkAtIndex(y) ?? Chunk.EMPTY_SUBCHUNK).networkSerialize(stream);
        }

        // One biome section per sub chunk of the client's column, which is the client's full
        // height for this dimension id rather than the sub chunk count written above - 24 for the
        // Overworld, 8 for the Nether, 16 for the End, the same range the padding loop pads to.
        this.biomes.networkSerialize(stream, subChunkCount(client), minSubChunk(client));

        // Border Blocks: a byte count, then one packed position per border block. Only Education
        // Edition sets any, so the count is always zero.
        stream.writeByte(0);

        // Block entities: one network NBT compound each, little endian with varint lengths, from
        // here to the end of the payload with no count in front. The compound is the one a world
        // file holds, `id`, `x`, `y`, `z` and the rest, which is also what `BlockActorDataPacket`
        // carries for a single block.
        if (this.blockEntities.size > 0) {
            const writer = new NBTWriter(stream, ByteOrder.LITTLE_ENDIAN);
            writer.setUseVarint(true);
            for (const blockEntity of this.blockEntities.values()) writer.writeCompound(blockEntity.toNBT());
        }

        this.serialized = stream.getBuffer();
        this.serializedAt = mutations;
        return this.serialized;
    }

    /**
     * Serializes the LevelChunk payload with byte ranges for each sub chunk and the biome blob.
     *
     * The ranges point into the same payload buffer, so an uncached packet and a cache-enabled
     * packet reconstruct the same bytes without serializing each section a second time.
     */
    public networkSerializeBlobs(): ChunkNetworkBlobs {
        const revision = this.getNetworkRevision();
        if (this.serializedNetworkBlobs?.revision === revision) return this.serializedNetworkBlobs;

        const stream = new BinaryStream();
        const floor = minSubChunk(this.dimension);
        const client = clientRangeOf(this.dimension);
        const subChunkRanges: Array<{ subChunk: SubChunk; revision: number; start: number; end: number }> = [];
        let currentOffset = 0;
        const writeSubChunk = (subChunk: SubChunk): void => {
            subChunk.networkSerialize(stream);
            const end = stream.getWriteBuffer().byteLength;
            subChunkRanges.push({
                subChunk,
                revision: subChunk.getRevision(),
                start: currentOffset,
                end
            });
            currentOffset = end;
        };

        for (let y = minSubChunk(client); y < floor; ++y) writeSubChunk(Chunk.EMPTY_SUBCHUNK);

        for (let y = floor; y < this.getTopEmpty(); ++y) {
            writeSubChunk(this.subChunkAtIndex(y) ?? Chunk.EMPTY_SUBCHUNK);
        }

        const biomeIdentity = this.biomes;
        const biomeRevision = biomeIdentity.getRevision();
        const biomeStart = currentOffset;
        biomeIdentity.networkSerialize(stream, subChunkCount(client), minSubChunk(client));
        const biomeEnd = stream.getWriteBuffer().byteLength;

        // The client keeps this border-and-actor tail in LevelChunk even while terrain and
        // biome bytes are supplied as separate cache blobs.
        stream.writeByte(0);
        if (this.blockEntities.size > 0) {
            const writer = new NBTWriter(stream, ByteOrder.LITTLE_ENDIAN);
            writer.setUseVarint(true);
            for (const blockEntity of this.blockEntities.values()) writer.writeCompound(blockEntity.toNBT());
        }

        const payload = stream.getWriteBuffer();
        const result: ChunkNetworkBlobs = {
            revision,
            payload,
            cachedPayload: payload.subarray(biomeEnd),
            subChunks: subChunkRanges.map(({ subChunk, revision: subChunkRevision, start, end }) => ({
                subChunk,
                revision: subChunkRevision,
                bytes: payload.subarray(start, end)
            })),
            biomes: {
                identity: biomeIdentity,
                revision: biomeRevision,
                bytes: payload.subarray(biomeStart, biomeEnd)
            }
        };

        this.serialized = payload;
        this.serializedAt = revision;
        this.serializedNetworkBlobs = result;
        return result;
    }

    private invalidateNetworkSerialization(): void {
        this.serialized = null;
        this.serializedNetworkBlobs = null;
    }

    /**
     * How many sub chunks {@link networkSerialize} writes, which is what `LevelChunkPacket` has to
     * declare. Counts from the client's floor for this dimension id rather than the dimension's,
     * so it includes the padding sub chunks a shallow dimension needs.
     */
    public getNetworkSubChunkCount(): number {
        return this.getTopEmpty() - minSubChunk(clientRangeOf(this.dimension));
    }

    /**
     * Deserialize network stream into chunk
     * useful for client applications reading what the server put on the wire
     * @param {BinaryStream} stream - the network stream
     * @param {number} [x] - the chunk x coordinate
     * @param {number} [z] - the chunk z coordinate
     * @param {number} [subChunkCountSent] - how many sub chunks the payload carries
     * @param {DimensionType} [dimension] - the dimension the chunk belongs to
     */
    public static networkDeserialize(
        stream: BinaryStream,
        x?: number,
        z?: number,
        subChunkCountSent?: number,
        dimension: DimensionType = Dimensions.Overworld
    ): Chunk {
        const clientFloor = minSubChunk(clientRangeOf(dimension));
        const floor = minSubChunk(dimension);
        const sent = subChunkCountSent ?? maxSubChunk(dimension) + 1 - clientFloor;

        const subChunks: Map<number, SubChunk> = new Map();
        for (let i = 0; i < sent; i++) {
            const index = clientFloor + i;
            const subChunk = SubChunk.networkDeserialize(stream);

            // The padding sub chunks below a shallow dimension's floor are read to keep the cursor
            // in step, then dropped - they hold nothing and have no index to live at.
            if (index >= floor) subChunks.set(index, subChunk);
        }

        return new Chunk(x, z, subChunks, dimension);
    }
}
