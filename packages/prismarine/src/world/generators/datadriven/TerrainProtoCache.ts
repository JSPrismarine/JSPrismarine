/**
 * Bounded persistence for immutable terrain-status proto chunks.
 *
 * The record is a small JSON header followed by the bytes {@link tileToBytes} writes. The payload
 * checksum rejects partial or altered records before the generator adopts any buffers.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { hasErrorCode } from '../../../utils/hasErrorCode';
import type { GenerationRegionPayload } from './GenerationRegion';
import { tileFromBytes, tileToBytes } from './packedTile';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

const RECORD_MAGIC = 'jsprismarine-terrain-proto';
// Bump when the record header or serialized region shape changes. 2: a tile carries the fluid
// ticks its terrain marked, which a record written before had dropped. 3: its block states are runs.
const RECORD_SCHEMA_VERSION = 3;
// Bump when the terrain status algorithm changes without a record-shape change. 2: a carver
// leaves an aquifer barrier where it is, where a tile written before had opened it.
const GENERATOR_VERSION = 2;
const STATUS = 'terrain';
const CACHE_FILE = /^terrain-[a-f0-9]{64}\.bin$/;
// The share of the budget an eviction frees the cache down to. Evicting only what one write
// needed left a full cache full, so the next write was over budget again and listed and statted
// every record once more: a server whose cache had filled scanned its five thousand records for
// every tile it generated, which was an eighth of its main thread while players explored.
const EVICT_TO_SHARE = 0.75;
// The share of the budget written between two listings, which is what an eviction frees. Only a
// listing finds what another server writes into the same directory: when a cache waited until its
// own count was full, two servers filled the directory to twice the budget.
const LIST_EVERY_SHARE = 1 - EVICT_TO_SHARE;
// Files a scan stats together. One at a time, this thread and one of the pool that reads the disk
// went to sleep and woke again for every record.
const STATS_TOGETHER = 64;
// Text gathered before it is handed to the hash.
const HASH_CHUNK_CHARS = 1 << 16;

/** The chunk geometry a cached terrain tile must match before the generator can adopt it. */
export interface TerrainProtoIdentity {
    /** Chunk X coordinate. */
    readonly chunkX: number;
    /** Chunk Z coordinate. */
    readonly chunkZ: number;
    /** Lowest Y coordinate of the world dimension. */
    readonly minY: number;
    /** Number of Y levels in the world dimension. */
    readonly height: number;
}

/** Events from an opt-in terrain proto cache, suitable for workload measurements. */
export interface TerrainProtoCacheEvent {
    /** Whether the cache used, skipped, or removed a record. */
    readonly type: 'hit' | 'miss' | 'corrupt' | 'invalidate' | 'write' | 'skip' | 'evict' | 'scan';
    /** Record size for reads and writes, or file size for an eviction. */
    readonly bytes?: number;
}

/** Configuration for an opt-in disk cache of terrain-status proto chunks. */
export interface TerrainProtoCacheOptions {
    /** A dedicated directory for versioned cache records. */
    readonly directory: string;
    /** Maximum bytes held by cache records and temporary writes. */
    readonly maxBytes: number;
    /**
     * Identifies the code that builds the tiles, such as the server version.
     *
     * It becomes part of every record's key, so a build that generates different terrain never
     * reads what an older one wrote. The records left behind age out under `maxBytes`.
     */
    readonly codeVersion?: string;
    /**
     * A {@link terrainCacheCount} for the caches on several threads that write one directory, which
     * count its bytes together, so that one of them lists it for all.
     *
     * While one lists it, each of the others can have a record on its way that the listing misses,
     * and together they can pass `maxBytes` by that much. A cache without this counts for itself.
     * So does another server that writes the same directory, which can take it past `maxBytes` by
     * a quarter of that before one of the two lists it.
     */
    readonly held?: SharedArrayBuffer;
    /** Observe cache events without changing generation behavior. Observer errors are ignored. */
    readonly onEvent?: (event: TerrainProtoCacheEvent) => void;
}

interface CacheHeader {
    readonly magic: string;
    readonly schemaVersion: number;
    readonly generatorVersion: number;
    readonly v8Version: string;
    readonly status: string;
    readonly key: string;
    readonly payloadDigest: string;
}

interface CacheFile {
    readonly name: string;
    readonly path: string;
    readonly size: number;
    readonly modified: number;
}

/** The slot of a count that holds the bytes, and the one that says at how many to list the directory. */
const HELD = 0;
const LIST_AT = 1;

/** A count of one directory's bytes, for {@link TerrainProtoCacheOptions.held}. */
export const terrainCacheCount = (): SharedArrayBuffer => new SharedArrayBuffer(2 * BigInt64Array.BYTES_PER_ELEMENT);

/** Reads and writes validated terrain proto records under a fixed byte budget. */
export class TerrainProtoCache {
    private writeQueue: Promise<void> = Promise.resolve();
    private readonly accessOrder = new Map<string, number>();
    private nextAccessOrder = 1;
    /**
     * Bytes the directory held at the last listing plus every write since, or 0 before the first
     * one, and the bytes at which the next listing is due.
     */
    private readonly count: BigInt64Array;

    public constructor(private readonly options: TerrainProtoCacheOptions) {
        if (!Number.isSafeInteger(options.maxBytes) || options.maxBytes < 1) {
            throw new PrismarineGenerationErrors.InvalidTerrainCacheLimit();
        }
        this.count = new BigInt64Array(options.held ?? terrainCacheCount());
    }

    /**
     * Reads one record if its versions, checksum, and region geometry match.
     *
     * Invalid records are removed and reported as a miss so the caller can regenerate the tile.
     */
    public async read(key: string, expected: TerrainProtoIdentity): Promise<GenerationRegionPayload | undefined> {
        if (!isCacheKey(key)) return undefined;
        const path = this.pathFor(key);
        let bytes: Buffer;
        try {
            bytes = await readFile(path);
        } catch {
            this.emit('miss');
            return undefined;
        }
        if (bytes.byteLength > this.options.maxBytes) return this.reject(path, 'invalidate', bytes.byteLength);

        const separator = bytes.indexOf(10);
        if (separator < 1 || separator > 16) return this.reject(path, 'corrupt', bytes.byteLength);
        const headerLengthText = bytes.toString('ascii', 0, separator);
        const headerLength = Number(headerLengthText);
        const headerStart = separator + 1;
        const payloadStart = headerStart + headerLength + 1;
        if (
            !/^\d+$/.test(headerLengthText) ||
            !Number.isSafeInteger(headerLength) ||
            headerLength < 2 ||
            headerLength > 2048 ||
            payloadStart > bytes.byteLength ||
            bytes[headerStart + headerLength] !== 10
        ) {
            return this.reject(path, 'corrupt', bytes.byteLength);
        }

        let headerValue: unknown;
        try {
            headerValue = JSON.parse(bytes.toString('utf8', headerStart, headerStart + headerLength));
        } catch {
            return this.reject(path, 'corrupt', bytes.byteLength);
        }

        const payloadBytes = bytes.subarray(payloadStart);
        if (
            !isCacheHeader(headerValue) ||
            headerValue.magic !== RECORD_MAGIC ||
            headerValue.schemaVersion !== RECORD_SCHEMA_VERSION ||
            headerValue.generatorVersion !== GENERATOR_VERSION ||
            headerValue.v8Version !== process.versions.v8 ||
            headerValue.status !== STATUS ||
            headerValue.key !== key
        ) {
            return this.reject(path, 'invalidate', bytes.byteLength);
        }

        const payloadDigest = createHash('sha256').update(payloadBytes).digest('hex');
        if (payloadDigest !== headerValue.payloadDigest) return this.reject(path, 'corrupt', bytes.byteLength);

        let payload: GenerationRegionPayload | undefined;
        try {
            payload = tileFromBytes(payloadBytes);
        } catch {
            return this.reject(path, 'corrupt', bytes.byteLength);
        }

        if (payload === undefined || !matchesIdentity(payload, expected)) {
            return this.reject(path, 'invalidate', bytes.byteLength);
        }

        this.touch(path);
        this.emit('hit', bytes.byteLength);
        return payload;
    }

    /**
     * Writes a checksummed record by renaming a completed temporary file into place.
     *
     * The payload is serialized before this returns its promise, so a caller may transfer the
     * payload's buffers to another thread as soon as the call is made; only the disk work waits
     * its turn behind earlier writes.
     */
    public async write(key: string, payload: GenerationRegionPayload): Promise<void> {
        if (!isCacheKey(key)) return;

        let payloadBytes: Buffer;
        try {
            payloadBytes = tileToBytes(payload);
        } catch {
            this.emit('skip');
            return;
        }
        const write = this.writeQueue.then(() => this.writeQueued(key, payloadBytes));
        this.writeQueue = write.catch(() => undefined);
        await write;
    }

    /** Removes a record that failed region adoption and reports the invalidation. */
    public async invalidate(key: string): Promise<void> {
        if (!isCacheKey(key)) return;
        await this.remove(this.pathFor(key));
        this.emit('invalidate');
    }

    private async writeQueued(key: string, payloadBytes: Buffer): Promise<void> {
        const header: CacheHeader = {
            magic: RECORD_MAGIC,
            schemaVersion: RECORD_SCHEMA_VERSION,
            generatorVersion: GENERATOR_VERSION,
            v8Version: process.versions.v8,
            status: STATUS,
            key,
            payloadDigest: createHash('sha256').update(payloadBytes).digest('hex')
        };
        const headerBytes = Buffer.from(JSON.stringify(header));
        const bytes = Buffer.concat([
            Buffer.from(`${headerBytes.byteLength}\n`),
            headerBytes,
            Buffer.from('\n'),
            payloadBytes
        ]);
        if (bytes.byteLength > this.options.maxBytes) {
            this.emit('skip', bytes.byteLength);
            return;
        }

        try {
            const target = this.pathFor(key);
            if (!(await this.makeRoom(target, bytes.byteLength))) {
                this.emit('skip', bytes.byteLength);
                return;
            }

            const temporary = join(this.options.directory, `.terrain-${randomUUID()}.tmp`);
            try {
                await writeFile(temporary, bytes, { flag: 'wx' });
                await rename(temporary, target);
            } catch (error) {
                await this.remove(temporary);
                // Someone deleted the directory, which the next scan makes again.
                if (hasErrorCode(error, 'ENOENT')) Atomics.store(this.count, HELD, 0n);
                this.emit('skip', bytes.byteLength);
                return;
            }
            this.touch(target);
            this.emit('write', bytes.byteLength);
        } catch {
            this.emit('skip', bytes.byteLength);
        }
    }

    /**
     * Counts one more record into the directory, evicting older ones first when it has no room.
     *
     * When a cache on another thread changes the count in the meantime, this starts over from the
     * new count, so a scan never overwrites what the others added.
     *
     * @returns Whether the record fits.
     */
    private async makeRoom(target: string, incomingBytes: number): Promise<boolean> {
        const { maxBytes } = this.options;
        const incoming = BigInt(incomingBytes);
        for (;;) {
            const before = Atomics.load(this.count, HELD);
            // An overwrite counts its old record twice here, which only makes this lean toward a scan.
            let after = before + incoming;
            const list = before === 0n || after > Atomics.load(this.count, LIST_AT);
            if (list) {
                const kept = await this.evictFor(target, incomingBytes);
                if (kept === undefined) return false;
                after = BigInt(kept) + incoming;
            }
            if (Atomics.compareExchange(this.count, HELD, before, after) !== before) continue;
            if (list) {
                const next = Number(after) + Math.floor(maxBytes * LIST_EVERY_SHARE);
                Atomics.store(this.count, LIST_AT, BigInt(Math.min(maxBytes, next)));
            }
            return true;
        }
    }

    /**
     * Lists the directory and removes its oldest records when the incoming one does not fit.
     *
     * @returns The bytes the directory still holds, or undefined when the record does not fit.
     */
    private async evictFor(target: string, incomingBytes: number): Promise<number | undefined> {
        let files: CacheFile[];
        try {
            await mkdir(this.options.directory, { recursive: true });
            files = await this.files();
        } catch {
            return undefined;
        }
        this.emit('scan');

        let bytesHeld = files.reduce((total, file) => total + file.size, 0);
        // Over budget, evict down to the low-water mark so the writes after this one fit without
        // another scan; under it, evict nothing.
        const evictTo =
            bytesHeld + incomingBytes > this.options.maxBytes
                ? Math.floor(this.options.maxBytes * EVICT_TO_SHARE)
                : this.options.maxBytes;

        // Keep recency in memory so a cache hit never rewrites the record or its timestamp.
        const oldestFirst = files
            .filter((file) => file.path !== target && CACHE_FILE.test(file.name))
            .sort(
                (left, right) =>
                    (this.accessOrder.get(left.path) ?? 0) - (this.accessOrder.get(right.path) ?? 0) ||
                    left.modified - right.modified
            );
        for (const file of oldestFirst) {
            if (bytesHeld + incomingBytes <= evictTo) break;
            if (!(await this.remove(file.path))) return undefined;
            bytesHeld -= file.size;
            this.emit('evict', file.size);
        }

        return bytesHeld + incomingBytes > this.options.maxBytes ? undefined : bytesHeld;
    }

    private async files(): Promise<CacheFile[]> {
        const names = await readdir(this.options.directory);
        const files: CacheFile[] = [];
        const add = async (name: string): Promise<void> => {
            const path = join(this.options.directory, name);
            try {
                const file = await stat(path);
                if (file.isFile()) files.push({ name, path, size: file.size, modified: file.mtimeMs });
            } catch {
                // A concurrent removal does not affect the budget calculation.
            }
        };
        for (let index = 0; index < names.length; index += STATS_TOGETHER) {
            await Promise.all(names.slice(index, index + STATS_TOGETHER).map(add));
        }
        return files;
    }

    private pathFor(key: string): string {
        return join(this.options.directory, `terrain-${key}.bin`);
    }

    private async reject(path: string, type: 'corrupt' | 'invalidate', bytes: number): Promise<undefined> {
        await this.remove(path);
        this.emit(type, bytes);
        return undefined;
    }

    /** Deletes a file and returns whether it is gone, which another cache may have seen to first. */
    private async remove(path: string): Promise<boolean> {
        this.accessOrder.delete(path);
        try {
            await unlink(path);
            return true;
        } catch (error) {
            return hasErrorCode(error, 'ENOENT');
        }
    }

    private touch(path: string): void {
        this.accessOrder.set(path, this.nextAccessOrder);
        this.nextAccessOrder += 1;
    }

    private emit(type: TerrainProtoCacheEvent['type'], bytes?: number): void {
        try {
            this.options.onEvent?.({ type, ...(bytes === undefined ? {} : { bytes }) });
        } catch {
            // Observability hooks must not make world generation fail.
        }
    }
}

/**
 * A value already written in the canonical form {@link fingerprintWorldgenInput} hashes.
 *
 * Hashing one is byte-for-byte hashing the value it came from, so a large input that every key
 * repeats can be written once with {@link canonicalWorldgenInput} and reused.
 */
export class CanonicalWorldgenInput {
    public constructor(public readonly text: string) {}
}

/** Writes JSON values and string-keyed maps in canonical key order to `write`. */
const writeCanonical = (value: unknown, write: (text: string) => void): void => {
    const append = (entry: unknown): void => {
        if (entry instanceof CanonicalWorldgenInput) {
            write(entry.text);
            return;
        }
        if (entry === null) {
            write('null;');
            return;
        }
        if (typeof entry === 'string') {
            write(`string:${JSON.stringify(entry)};`);
            return;
        }
        if (typeof entry === 'boolean') {
            write(entry ? 'boolean:true;' : 'boolean:false;');
            return;
        }
        if (typeof entry === 'number') {
            if (!Number.isFinite(entry)) throw new PrismarineGenerationErrors.NonFiniteCacheInput();
            write(`number:${entry};`);
            return;
        }
        if (Array.isArray(entry)) {
            write('array:[');
            for (const item of entry) append(item);
            write(']array;');
            return;
        }
        if (entry instanceof Map) {
            const entries = [...entry];
            if (entries.some(([key]) => typeof key !== 'string')) {
                throw new PrismarineGenerationErrors.NonStringCacheKey();
            }
            write('map:{');
            for (const [key, item] of entries.sort(([left], [right]) => compareStrings(String(left), String(right)))) {
                append(key);
                append(item);
            }
            write('}map;');
            return;
        }
        if (typeof entry === 'object') {
            const prototype = Object.getPrototypeOf(entry);
            if (prototype !== Object.prototype && prototype !== null) {
                throw new PrismarineGenerationErrors.NonPlainCacheInput();
            }
            write('object:{');
            for (const [key, item] of Object.entries(entry).sort(([left], [right]) => compareStrings(left, right))) {
                append(key);
                append(item);
            }
            write('}object;');
            return;
        }

        throw new PrismarineGenerationErrors.UncacheableInput();
    };

    append(value);
};

/** Hashes JSON values and string-keyed maps in canonical key order. */
export const fingerprintWorldgenInput = (value: unknown): string => {
    const hash = createHash('sha256');
    // Each update crosses into native code, so the pieces go in as a few large writes.
    let pending = '';
    writeCanonical(value, (text) => {
        pending += text;
        if (pending.length < HASH_CHUNK_CHARS) return;
        hash.update(pending);
        pending = '';
    });
    hash.update(pending);
    return hash.digest('hex');
};

/** Writes a value in canonical form once, for reuse inside many {@link fingerprintWorldgenInput} calls. */
export const canonicalWorldgenInput = (value: unknown): CanonicalWorldgenInput => {
    let text = '';
    writeCanonical(value, (piece) => {
        text += piece;
    });
    return new CanonicalWorldgenInput(text);
};

/** Creates a cache key that changes with the record schema, generator version, or status. */
export const terrainProtoCacheKey = (input: unknown): string =>
    fingerprintWorldgenInput({
        schemaVersion: RECORD_SCHEMA_VERSION,
        generatorVersion: GENERATOR_VERSION,
        v8Version: process.versions.v8,
        status: STATUS,
        input
    });

const isCacheKey = (key: string): boolean => /^[a-f0-9]{64}$/.test(key);

const compareStrings = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0);

const isCacheHeader = (value: unknown): value is CacheHeader =>
    typeof value === 'object' &&
    value !== null &&
    'magic' in value &&
    typeof value.magic === 'string' &&
    'schemaVersion' in value &&
    typeof value.schemaVersion === 'number' &&
    'generatorVersion' in value &&
    typeof value.generatorVersion === 'number' &&
    'v8Version' in value &&
    typeof value.v8Version === 'string' &&
    'status' in value &&
    typeof value.status === 'string' &&
    'key' in value &&
    typeof value.key === 'string' &&
    'payloadDigest' in value &&
    typeof value.payloadDigest === 'string';

const matchesIdentity = (payload: GenerationRegionPayload, expected: TerrainProtoIdentity): boolean =>
    payload.chunkX === expected.chunkX &&
    payload.chunkZ === expected.chunkZ &&
    payload.minY === expected.minY &&
    payload.height === expected.height;
