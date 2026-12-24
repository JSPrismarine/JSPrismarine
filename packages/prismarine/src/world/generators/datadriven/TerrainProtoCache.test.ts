import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseNoiseGeneratorSettings } from '@jsprismarine/worldgen';
import { afterEach, describe, expect, it } from 'vitest';

import type { GenerationRegionPayload } from './GenerationRegion';
import {
    canonicalWorldgenInput,
    fingerprintWorldgenInput,
    terrainCacheCount,
    TerrainProtoCache,
    terrainProtoCacheKey
} from './TerrainProtoCache';

const directories: string[] = [];

afterEach(() => {
    for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

const directory = (): string => {
    const created = mkdtempSync(join(tmpdir(), 'jsp-terrain-proto-cache-'));
    directories.push(created);
    return created;
};

const payload = (chunkX: number, chunkZ: number): GenerationRegionPayload => ({
    chunkX,
    chunkZ,
    minY: -64,
    height: 384,
    radius: 0,
    palette: [{ java: { name: 'minecraft:air', properties: {} } }],
    states: new ArrayBuffer(16 * 16 * 384 * Uint16Array.BYTES_PER_ELEMENT),
    highest: new ArrayBuffer(16 * 16 * Int32Array.BYTES_PER_ELEMENT),
    blockEntities: [],
    entitySpawns: []
});

const identity = (chunkX: number, chunkZ: number) => ({ chunkX, chunkZ, minY: -64, height: 384 });

const key = (chunkX: number): string => terrainProtoCacheKey({ seed: '1234', chunkX });

const bytesIn = (root: string): number =>
    readdirSync(root).reduce((total, file) => total + statSync(join(root, file)).size, 0);

describe('TerrainProtoCache', () => {
    it('writes an atomic versioned record and reads the same region', async () => {
        const root = directory();
        const events: string[] = [];
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes: 1024 * 1024,
            onEvent: ({ type }) => events.push(type)
        });
        const region = payload(3, -4);

        await cache.write(key(3), region);

        const files = readdirSync(root);
        expect(files).toHaveLength(1);
        expect(files[0]).toMatch(/^terrain-[a-f0-9]{64}\.bin$/);
        expect(events).toContain('write');
        await expect(cache.read(key(3), identity(3, -4))).resolves.toMatchObject({
            chunkX: 3,
            chunkZ: -4,
            minY: -64,
            height: 384,
            radius: 0,
            palette: region.palette
        });
        expect(events).toContain('hit');
    });

    it('makes its directory again when someone removed it', async () => {
        const root = join(directory(), 'terrain');
        const events: string[] = [];
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes: 1024 * 1024,
            onEvent: ({ type }) => events.push(type)
        });
        await cache.write(key(1), payload(1, 0));
        rmSync(root, { recursive: true });

        await cache.write(key(2), payload(2, 0));
        await cache.write(key(3), payload(3, 0));

        expect(events).toEqual(['scan', 'write', 'skip', 'scan', 'write']);
        await expect(cache.read(key(3), identity(3, 0))).resolves.toMatchObject({ chunkX: 3 });
    });

    it('keeps the biome cells a tile sampled, so a cache hit does not search the climate again', async () => {
        const cache = new TerrainProtoCache({ directory: directory(), maxBytes: 1024 * 1024 });
        const indices = new Uint16Array((384 >> 2) * 16).fill(1);
        await cache.write(key(3), {
            ...payload(3, -4),
            biomeCells: { palette: ['minecraft:plains', 'minecraft:forest'], indices: indices.buffer }
        });

        const read = await cache.read(key(3), identity(3, -4));
        expect(read?.biomeCells?.palette).toEqual(['minecraft:plains', 'minecraft:forest']);
        expect(new Uint16Array(read?.biomeCells?.indices ?? new ArrayBuffer(0))).toEqual(indices);
    });

    it('rejects a corrupt record and deletes it for clean regeneration', async () => {
        const root = directory();
        const events: string[] = [];
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes: 1024 * 1024,
            onEvent: ({ type }) => events.push(type)
        });
        const recordKey = key(3);
        await cache.write(recordKey, payload(3, -4));

        const path = join(root, readdirSync(root)[0]!);
        const bytes = readFileSync(path);
        const finalByte = bytes.at(-1);
        if (finalByte === undefined) throw new Error('Terrain cache record is empty');
        bytes[bytes.length - 1] = finalByte ^ 1;
        writeFileSync(path, bytes);

        await expect(cache.read(recordKey, identity(3, -4))).resolves.toBeUndefined();
        expect(events).toContain('corrupt');
        expect(readdirSync(root)).toEqual([]);
    });

    it('invalidates records whose chunk geometry no longer matches', async () => {
        const root = directory();
        const events: string[] = [];
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes: 1024 * 1024,
            onEvent: ({ type }) => events.push(type)
        });
        const recordKey = key(3);
        await cache.write(recordKey, payload(3, -4));

        await expect(cache.read(recordKey, identity(4, -4))).resolves.toBeUndefined();
        expect(events).toContain('invalidate');
        expect(readdirSync(root)).toEqual([]);
    });

    it('keeps record bytes within its budget and evicts older records', async () => {
        const root = directory();
        const calibration = new TerrainProtoCache({ directory: root, maxBytes: 1024 * 1024 });
        await calibration.write(key(1), payload(1, 0));
        const firstSize = statSync(join(root, readdirSync(root)[0]!)).size;
        const events: string[] = [];
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes: firstSize * 2,
            onEvent: ({ type }) => events.push(type)
        });

        await cache.write(key(2), payload(2, 0));
        await cache.write(key(3), payload(3, 0));

        const files = readdirSync(root);
        const heldBytes = files.reduce((total, file) => total + statSync(join(root, file)).size, 0);
        expect(heldBytes).toBeLessThanOrEqual(firstSize * 2);
        // The eviction frees the budget down to three quarters, which here holds one record: the newest.
        expect(files).toHaveLength(1);
        expect(events).toContain('evict');
        await expect(cache.read(key(3), identity(3, 0))).resolves.toMatchObject({ chunkX: 3 });
    });

    it('stays within its budget across many writes between directory scans', async () => {
        const root = directory();
        const calibration = new TerrainProtoCache({ directory: root, maxBytes: 1024 * 1024 });
        await calibration.write(key(0), payload(0, 0));
        const recordSize = statSync(join(root, readdirSync(root)[0]!)).size;
        const cache = new TerrainProtoCache({ directory: root, maxBytes: recordSize * 3 });

        for (let chunkX = 1; chunkX <= 8; chunkX++) await cache.write(key(chunkX), payload(chunkX, 0));

        const files = readdirSync(root);
        const heldBytes = files.reduce((total, file) => total + statSync(join(root, file)).size, 0);
        expect(heldBytes).toBeLessThanOrEqual(recordSize * 3);
        await expect(cache.read(key(8), identity(8, 0))).resolves.toMatchObject({ chunkX: 8 });
    });

    it('frees room for many writes once full, rather than scanning the directory for each', async () => {
        const root = directory();
        const calibration = new TerrainProtoCache({ directory: root, maxBytes: 1024 * 1024 });
        await calibration.write(key(0), payload(0, 0));
        const recordSize = statSync(join(root, readdirSync(root)[0]!)).size;
        let scans = 0;
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes: recordSize * 20,
            onEvent: ({ type }) => {
                if (type === 'scan') scans += 1;
            }
        });

        // Twenty records fill the budget; the forty after it each need room.
        for (let chunkX = 1; chunkX <= 60; chunkX++) await cache.write(key(chunkX), payload(chunkX, 0));

        // One scan for the first record, and one for each quarter of the budget written after it.
        // Evicting only one record's room scanned once for every write past the budget.
        expect(scans).toBeLessThanOrEqual(1 + 60 / 5);
        const heldBytes = readdirSync(root).reduce((total, file) => total + statSync(join(root, file)).size, 0);
        expect(heldBytes).toBeLessThanOrEqual(recordSize * 20);
        await expect(cache.read(key(60), identity(60, 0))).resolves.toMatchObject({ chunkX: 60 });
    });

    it('lists the directory no more often for several caches that share a count than for one', async () => {
        const scansOf = async (count: number): Promise<number> => {
            const root = directory();
            const calibration = new TerrainProtoCache({ directory: root, maxBytes: 1024 * 1024 });
            await calibration.write(key(0), payload(0, 0));
            const recordSize = bytesIn(root);
            const held = terrainCacheCount();
            let scans = 0;
            const caches = Array.from(
                { length: count },
                () =>
                    new TerrainProtoCache({
                        directory: root,
                        maxBytes: recordSize * 20,
                        held,
                        onEvent: ({ type }) => {
                            if (type === 'scan') scans += 1;
                        }
                    })
            );
            const write = (chunkX: number) => caches[chunkX % count]!.write(key(chunkX), payload(chunkX, 0));

            for (let chunkX = 1; chunkX < 20; chunkX++) await write(chunkX);
            expect(new BigInt64Array(held)[0]).toBe(BigInt(recordSize * 20));

            for (let chunkX = 20; chunkX < 60; chunkX++) await write(chunkX);
            expect(new BigInt64Array(held)[0]).toBe(BigInt(bytesIn(root)));
            expect(bytesIn(root)).toBeLessThanOrEqual(recordSize * 20);
            return scans;
        };

        const alone = await scansOf(1);
        // A quarter of the budget is five records.
        expect(alone).toBeLessThanOrEqual(1 + 60 / 5);
        expect(await scansOf(3)).toBe(alone);
    });

    it('finds what another server writes into the same directory before its own count is full', async () => {
        const root = directory();
        const calibration = new TerrainProtoCache({ directory: root, maxBytes: 1024 * 1024 });
        await calibration.write(key(0), payload(0, 0));
        const recordSize = bytesIn(root);
        // Two servers with one working directory each count only what they write themselves.
        const servers = Array.from(
            { length: 2 },
            () => new TerrainProtoCache({ directory: root, maxBytes: recordSize * 40 })
        );

        let most = 0;
        for (let chunkX = 1; chunkX <= 160; chunkX++) {
            await servers[chunkX % 2]!.write(key(chunkX), payload(chunkX, 0));
            most = Math.max(most, bytesIn(root));
        }

        // Ten records are a quarter of the budget, and one more is the write that finds it full.
        expect(most).toBeLessThanOrEqual(recordSize * (40 + 10 + 1));
    });

    it('keeps the budget while several caches fill the directory at once', async () => {
        const root = directory();
        const calibration = new TerrainProtoCache({ directory: root, maxBytes: 1024 * 1024 });
        await calibration.write(key(0), payload(0, 0));
        const recordSize = bytesIn(root);
        const held = terrainCacheCount();
        const events: string[] = [];
        const writers = Array.from({ length: 3 }, async (_, writer) => {
            const cache = new TerrainProtoCache({
                directory: root,
                maxBytes: recordSize * 20,
                held,
                onEvent: ({ type }) => events.push(type)
            });
            for (let chunkX = 1; chunkX <= 40; chunkX++) {
                await cache.write(key(writer * 100 + chunkX), payload(writer * 100 + chunkX, 0));
            }
        });
        await Promise.all(writers);

        // A record that another cache evicted first is no reason to skip a write, and while one
        // cache scans, each of the other two can have a record on its way.
        expect(events.filter((type) => type === 'write')).toHaveLength(120);
        expect(bytesIn(root)).toBeLessThanOrEqual(recordSize * 22);
    });

    it('lists the directory again when the count it shares says it is full', async () => {
        const root = directory();
        const maxBytes = 1024 * 1024;
        // What a worker leaves that stopped before it had evicted anything.
        const held = terrainCacheCount();
        new BigInt64Array(held)[0] = BigInt(maxBytes);
        const events: string[] = [];
        const cache = new TerrainProtoCache({
            directory: root,
            maxBytes,
            held,
            onEvent: ({ type }) => events.push(type)
        });

        await cache.write(key(1), payload(1, 0));
        await cache.write(key(2), payload(2, 0));

        expect(events).toEqual(['scan', 'write', 'write']);
        expect(new BigInt64Array(held)[0]).toBe(BigInt(bytesIn(root)));
    });

    it('hashes a large input the same as its pieces written one at a time', () => {
        const large = { rows: Array.from({ length: 20000 }, (_, index) => ({ index, name: `row:${index}` })) };
        const reference = createHash('sha256');
        const write = (text: string): void => void reference.update(text);
        write('object:{');
        write(`string:${JSON.stringify('rows')};`);
        write('array:[');
        for (const row of large.rows) {
            write('object:{');
            write(`string:${JSON.stringify('index')};`);
            write(`number:${row.index};`);
            write(`string:${JSON.stringify('name')};`);
            write(`string:${JSON.stringify(row.name)};`);
            write('}object;');
        }
        write(']array;');
        write('}object;');

        expect(fingerprintWorldgenInput(large)).toBe(reference.digest('hex'));
    });

    it('hashes a pre-serialized input exactly like the value it came from', () => {
        const dimension = { id: 'minecraft:overworld', minY: -64, height: 384 };
        const settings = new Map<string, unknown>([
            ['seaLevel', 63],
            ['noise', { sizeHorizontal: 1, tags: ['a', 'b'], legacy: null, lava: true }]
        ]);

        expect(
            fingerprintWorldgenInput({
                dimension: canonicalWorldgenInput(dimension),
                settings: canonicalWorldgenInput(settings),
                chunk: { x: 3, z: -4 }
            })
        ).toBe(fingerprintWorldgenInput({ dimension, settings, chunk: { x: 3, z: -4 } }));
    });

    it('fingerprints registry maps independent of insertion order and separates changed inputs', () => {
        expect(
            fingerprintWorldgenInput(
                new Map([
                    ['b', 2],
                    ['a', 1]
                ])
            )
        ).toBe(
            fingerprintWorldgenInput(
                new Map([
                    ['a', 1],
                    ['b', 2]
                ])
            )
        );
        expect(fingerprintWorldgenInput({ settings: { seaLevel: 63 } })).not.toBe(
            fingerprintWorldgenInput({ settings: { seaLevel: 64 } })
        );

        const input = {
            seed: '1234',
            dimension: { id: 'minecraft:overworld', minY: -64, height: 384 },
            settings: { seaLevel: 63 },
            effectiveDataPackRegistryFingerprint: 'packs-and-registries-a',
            templateFingerprint: 'templates-a',
            chunk: { x: 3, z: -4 }
        };
        const changed = [
            { ...input, seed: '1235' },
            { ...input, dimension: { ...input.dimension, height: 256 } },
            { ...input, settings: { seaLevel: 64 } },
            { ...input, effectiveDataPackRegistryFingerprint: 'packs-and-registries-b' },
            { ...input, templateFingerprint: 'templates-b' },
            { ...input, chunk: { x: 4, z: -4 } }
        ];
        for (const value of changed) expect(terrainProtoCacheKey(value)).not.toBe(terrainProtoCacheKey(input));
    });

    it('fingerprints the settings of a dimension without aquifers', () => {
        // The Nether and the End name no `aquifers`, and their terrain cache keys hash the settings.
        const routerSlots = [
            'temperature',
            'vegetation',
            'continents',
            'erosion',
            'depth',
            'ridges',
            'chunk_surface_level',
            'final_density'
        ];
        const settings = parseNoiseGeneratorSettings(
            {
                noise: { min_y: 0, height: 128 },
                default_block: { Name: 'minecraft:end_stone' },
                default_fluid: { Name: 'minecraft:air' },
                noise_router: Object.fromEntries(routerSlots.map((slot) => [slot, 0])),
                material_rule: 'minecraft:end',
                sea_level: 0,
                disable_mob_generation: true,
                legacy_random_source: true
            },
            (id) => {
                throw new TypeError(`no reference expected, got ${id}`);
            }
        );

        expect(settings.aquifers).toBeUndefined();
        expect(() => fingerprintWorldgenInput({ seed: '1', settings })).not.toThrow();
    });
});
