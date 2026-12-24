import type { MissingBlobData } from '@jsprismarine/protocol/bedrock/packet/ClientCacheMissResponsePacket';

import type Chunk from '../../world/chunk/Chunk';
import type { ReadonlySubChunk } from '../../world/chunk/SubChunk';
import { translateChunkPayload } from '../../world/chunk/translateNetworkPalettes';
import { IDENTITY_BLOCK_TRANSLATION } from '../../network/codec/blockTranslation';
import type { BlockTranslation } from '../../network/codec/blockTranslation';
import { xxHash64 } from '../../network/xxHash64';

/** One content-addressed byte range named by a cached LevelChunk packet. */
export interface ClientBlob {
    /** XXHash64 content id written into the chunk packet. */
    readonly id: bigint;
    /** Exact subchunk or biome bytes covered by `id`. */
    readonly data: Buffer;
}

/** Cache-enabled and uncached payloads for one chunk revision. */
export interface PreparedClientChunkBlobs {
    /** The complete payload sent when blob caching is disabled. */
    readonly payload: Buffer;
    /** The border-and-block-entity tail sent in a cached LevelChunk packet. */
    readonly cachedPayload: Buffer;
    /** Subchunk blobs followed by the complete biome blob. */
    readonly blobs: readonly ClientBlob[];
    /** Blob ids in the same order as `blobs`. */
    readonly blobHashes: readonly bigint[];
}

interface CachedSubChunkBlob extends ClientBlob {
    readonly source: ReadonlySubChunk;
    readonly revision: number;
}

/** A requested sub chunk's terrain as a blob, with what travels beside its hash. */
export interface RequestSubChunkBlob extends ClientBlob {
    /** The sub chunk's block entities, which are not part of the blob. */
    readonly blockEntities: Buffer;
}

interface CachedRequestSubChunkBlob extends RequestSubChunkBlob {
    readonly revision: number;
}

interface CachedChunkBlobs extends PreparedClientChunkBlobs {
    readonly subChunks: readonly CachedSubChunkBlob[];
    readonly biomeIdentity: object;
    readonly biomeRevision: number;
    readonly biome: ClientBlob;
}

/** A request-mode chunk's biomes as a blob, with what its packet still carries. */
export interface RequestBiomesBlob extends ClientBlob {
    /** What follows the biomes in the chunk's payload: the border block count. */
    readonly tail: Buffer;
}

interface CachedRequestBiomesBlob extends RequestBiomesBlob {
    readonly skeleton: Buffer;
}

const cachedByChunk = new WeakMap<Chunk, CachedChunkBlobs>();
const requestBiomesByChunk = new WeakMap<Chunk, CachedRequestBiomesBlob>();
const requestBlobsByChunk = new WeakMap<Chunk, Map<number, CachedRequestSubChunkBlob>>();
/** A request blob's terrain as an older release writes it, built once per blob and translation. */
const translatedRequestBlobs = new WeakMap<RequestSubChunkBlob, Map<BlockTranslation, RequestSubChunkBlob>>();

/** Keeps missed chunk blobs for one connection until the client acknowledges them. */
export class ClientBlobCache {
    private readonly pending = new Map<bigint, Buffer>();
    private readonly found = new Set<bigint>();

    /** Total blob payload bytes held while waiting for client acknowledgments. */
    public get pendingBytes(): number {
        let bytes = 0;
        for (const data of this.pending.values()) bytes += data.byteLength;
        return bytes;
    }

    /**
     * Whether this client has confirmed it holds a subchunk blob.
     * @param blobId - The content hash reported by the client.
     */
    public hasClientBlob(blobId: bigint): boolean {
        return this.found.has(blobId);
    }

    /**
     * Hashes the biomes of a request-mode chunk, reusing an unchanged serialization. The chunk's
     * packet then names the biomes by this hash and carries only the border block count.
     * @param chunk - The chunk column being announced.
     */
    public prepareRequestBiomes(chunk: Chunk): RequestBiomesBlob {
        const skeleton = chunk.networkSerializeRequestSkeleton();
        const previous = requestBiomesByChunk.get(chunk);
        if (previous?.skeleton === skeleton) return previous;

        // The skeleton is the biomes followed by one byte, the border block count.
        const data = skeleton.subarray(0, skeleton.byteLength - 1);
        const blob: CachedRequestBiomesBlob = {
            id: xxHash64(data),
            data,
            tail: skeleton.subarray(skeleton.byteLength - 1),
            skeleton
        };
        requestBiomesByChunk.set(chunk, blob);
        return blob;
    }

    /**
     * Serializes one request-mode subchunk and hashes its terrain, reusing an unchanged revision.
     * The blob is the terrain alone: the block entities travel in the packet, as Bedrock
     * Dedicated Server sends them.
     * @param chunk - The requested chunk column.
     * @param y - Absolute subchunk index.
     */
    public prepareRequestSubChunk(
        chunk: Chunk,
        y: number,
        translation: BlockTranslation = IDENTITY_BLOCK_TRANSLATION
    ): RequestSubChunkBlob {
        const blob = this.prepareWorldRequestSubChunk(chunk, y);
        if (!translation.changes) return blob;

        // The terrain is hashed after translating, so the client caches each release's bytes
        // under their own id.
        let byTranslation = translatedRequestBlobs.get(blob);
        if (byTranslation === undefined) {
            byTranslation = new Map();
            translatedRequestBlobs.set(blob, byTranslation);
        }
        let translated = byTranslation.get(translation);
        if (translated === undefined) {
            const data = translateChunkPayload(blob.data, 1, translation.toClient);
            translated = data === blob.data ? blob : { ...blob, id: xxHash64(data), data };
            byTranslation.set(translation, translated);
        }
        return translated;
    }

    /** One requested sub chunk's terrain as the world holds it, shared by every session. */
    private prepareWorldRequestSubChunk(chunk: Chunk, y: number): RequestSubChunkBlob {
        let cachedByY = requestBlobsByChunk.get(chunk);
        if (cachedByY === undefined) {
            cachedByY = new Map();
            requestBlobsByChunk.set(chunk, cachedByY);
        }

        const revision = chunk.getNetworkRevision();
        const previous = cachedByY.get(y);
        if (previous?.revision === revision) return previous;

        const { terrain, blockEntities } = chunk.networkSerializeRequestSubChunkParts(y);
        // The chunk hands out the same terrain while only other sections change.
        const id = previous?.data === terrain ? previous.id : xxHash64(terrain);
        const blob: CachedRequestSubChunkBlob = { id, data: terrain, blockEntities, revision };
        cachedByY.set(y, blob);
        return blob;
    }

    /**
     * Returns per-subchunk and biome bytes for a chunk, reusing blobs whose source revisions match.
     *
     * @param chunk - The chunk revision being prepared for a client cache packet.
     */
    public prepareChunk(chunk: Chunk): PreparedClientChunkBlobs {
        const serialized = chunk.networkSerializeBlobs();
        const previous = cachedByChunk.get(chunk);
        if (previous?.blobs.length === serialized.subChunks.length + 1 && previous.payload === serialized.payload) {
            return previous;
        }

        const subChunks = serialized.subChunks.map((part, index): CachedSubChunkBlob => {
            const cached = previous?.subChunks[index];
            if (cached?.source === part.subChunk && cached.revision === part.revision) return cached;

            return {
                id: xxHash64(part.bytes),
                data: part.bytes,
                source: part.subChunk,
                revision: part.revision
            };
        });
        const cachedBiome = previous?.biome;
        const biome =
            previous?.biomeIdentity === serialized.biomes.identity &&
            previous.biomeRevision === serialized.biomes.revision &&
            cachedBiome !== undefined
                ? cachedBiome
                : { id: xxHash64(serialized.biomes.bytes), data: serialized.biomes.bytes };
        const blobs: ClientBlob[] = [...subChunks, biome];
        const result: CachedChunkBlobs = {
            payload: serialized.payload,
            cachedPayload: serialized.cachedPayload,
            blobs,
            blobHashes: blobs.map(({ id }) => id),
            subChunks,
            biomeIdentity: serialized.biomes.identity,
            biomeRevision: serialized.biomes.revision,
            biome
        };

        cachedByChunk.set(chunk, result);
        return result;
    }

    /** Adds the blobs named by a chunk packet before that packet enters the send chain. */
    public track(blobs: readonly ClientBlob[]): void {
        for (const blob of blobs) this.pending.set(blob.id, blob.data);
    }

    /** Drops this session's pending byte copies after cache use has been disabled. */
    public clear(): void {
        this.pending.clear();
        this.found.clear();
    }

    /**
     * Selects requested missing bytes and drops only hashes the client acknowledges as present.
     *
     * Missing wins if a malformed report lists the same id as both found and missing, since the
     * response data must remain available until the client confirms it stored the blob.
     *
     * @param missingIds - Blob ids the client needs in full.
     * @param foundIds - Blob ids the client confirms it already has.
     * @returns Requested blobs that this session still has bytes for.
     */
    public respond(missingIds: readonly bigint[], foundIds: readonly bigint[]): MissingBlobData[] {
        const missing = new Set(missingIds);
        const included = new Set<bigint>();
        const blobs: MissingBlobData[] = [];
        for (const blobId of missingIds) {
            const data = this.pending.get(blobId);
            if (data === undefined || included.has(blobId)) continue;

            included.add(blobId);
            blobs.push({ blobId, blobData: data });
        }

        for (const blobId of foundIds) {
            if (missing.has(blobId)) continue;
            this.pending.delete(blobId);
            this.found.add(blobId);
        }

        for (const blobId of missingIds) {
            this.found.delete(blobId);
        }

        return blobs;
    }
}
