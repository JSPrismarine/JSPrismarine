/**
 * Captures `goldens/java-structure-blocks.json`: the blocks Java's own generator places for a
 * handful of structure starts, for one seed.
 *
 * It runs the release's server jar in a scratch directory with the seed, force-loads every chunk
 * the chosen structures reach so the server generates them to the end, saves the world, and reads
 * the blocks back out of the region files the server wrote. For each structure it keeps the
 * blocks inside the structure's piece boxes that are not natural terrain, which is what the
 * structure placed.
 *
 * The structures are the ones `CAPTURED_OVERWORLD_STRUCTURES` names, each at the Java start
 * nearest the origin in `java-structure-starts.json`, and the Nether fossils nearest the
 * origin. The piece boxes come from this server's own layout of the same start, so a start this
 * server lays out differently still reads Java's blocks over the area this server builds on.
 *
 * Run it on a Java version bump, and commit the result:
 *
 * ```sh
 * pnpm --filter @jsprismarine/bedrock-data run ensure:java-server
 * pnpm --filter @jsprismarine/bedrock-data run fetch:sources
 * pnpm --filter @jsprismarine/bedrock-data run datagen:java
 * pnpm --filter @jsprismarine/parity run capture:java-structure-blocks
 * ```
 *
 * It needs a JDK the jar can run on, and takes a few minutes.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer as createNetServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, inflateSync } from 'node:zlib';

import { javaServerCacheFolder } from '@jsprismarine/bedrock-data/sources';
import { createServer } from 'vite';

import { findJdkHome, jdkBinaryPath } from '../../bedrock-data/utils/java/jdk.ts';
import { readJarVersion } from '../../bedrock-data/utils/java/release.ts';
import type { BlockBox, CapturedStructure, JavaStructureBlocks } from '../src/javaStructureBlocks.ts';
import {
    CAPTURED_NETHER_FOSSILS,
    CAPTURED_OVERWORLD_STRUCTURES,
    isNaturalJavaBlock,
    javaStateKey,
    positionsOf
} from '../src/javaStructureBlocks.ts';
import { loadJavaStructureStarts } from '../src/javaStructureStarts.ts';
import { JAVA_STRUCTURE_BLOCKS_PATH } from '../src/references.ts';

/** The seed the whole capture is of, the one `java-structure-starts.json` is of. */
const SEED = 1234;

/**
 * How far above and below a piece box the capture reads.
 *
 * A `terrain_matching` piece, a village street, drops each block onto the ground, which can be
 * well above or below the box the piece was laid out in.
 */
const VERTICAL_MARGIN = 6;

const NETHER = 'minecraft:the_nether';

/** The repository root as a filesystem path; a URL's path keeps a space as `%20`. */
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const jar = join(repoRoot, 'node_modules/.cache/jsprismarine/java', javaServerCacheFolder, 'server.jar');
if (!existsSync(jar)) {
    throw new Error(`${jar} is missing; run pnpm --filter @jsprismarine/bedrock-data run ensure:java-server`);
}
const { java_version: jdk } = await readJarVersion(jar);
const java = jdkBinaryPath(findJdkHome({ minimumMajor: jdk }), 'java');

/** A port nothing listens on, for the Java server to take. */
const freePort = await new Promise<number>((done) => {
    const probe = createNetServer().listen(0, '127.0.0.1', () => {
        const address = probe.address();
        probe.close(() => done(typeof address === 'object' && address !== null ? address.port : 0));
    });
});

const vite = await createServer({
    configFile: false,
    root: repoRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    // As in `capture-corpus.ts`: the workspace packages are TypeScript source Vite has to transform.
    ssr: { noExternal: [/@jsprismarine\//] }
});

/** One structure the capture reads: where it starts and the boxes its pieces cover. */
interface Target {
    readonly structure: string;
    readonly dimension: string;
    readonly chunkX: number;
    readonly chunkZ: number;
    readonly pieces: readonly BlockBox[];
}

/** The structures to read, laid out by this server so their piece boxes are known. */
const targets = async (): Promise<Target[]> => {
    // Vite's SSR loader returns an untyped namespace; `typeof import` is each module's real type.
    const load = async <T>(path: string): Promise<T> => (await vite.ssrLoadModule(path)) as T;
    const sources = await load<
        typeof import('../../prismarine/src/world/generators/datadriven/javaWorldgenSources.ts')
    >('/packages/prismarine/src/world/generators/datadriven/javaWorldgenSources.ts');
    const data = await load<typeof import('../../prismarine/src/world/generators/datadriven/javaWorldgenData.ts')>(
        '/packages/prismarine/src/world/generators/datadriven/javaWorldgenData.ts'
    );
    const templates = await load<
        typeof import('../../prismarine/src/world/generators/datadriven/javaStructureTemplates.ts')
    >('/packages/prismarine/src/world/generators/datadriven/javaStructureTemplates.ts');
    const generators = await load<
        typeof import('../../prismarine/src/world/generators/datadriven/DataDrivenGenerator.ts')
    >('/packages/prismarine/src/world/generators/datadriven/DataDrivenGenerator.ts');
    const worldgen = await load<typeof import('../../worldgen/src/dimension/WorldPreset.ts')>(
        '/packages/worldgen/src/dimension/WorldPreset.ts'
    );
    const dimensions = await load<typeof import('../../prismarine/src/world/DimensionType.ts')>(
        '/packages/prismarine/src/world/DimensionType.ts'
    );

    const found = sources.findJavaWorldgenSources();
    if (found === undefined) {
        throw new Error(
            'No Java world generation data in this checkout. Run `pnpm --filter @jsprismarine/bedrock-data run ' +
                'fetch:sources` and `pnpm --filter @jsprismarine/bedrock-data run datagen:java` first.'
        );
    }
    const registries = data.loadJavaWorldgenRegistries(found);
    const generator = new generators.DataDrivenGenerator({
        registries,
        templates: templates.findJavaTemplateSource(sources.cacheRoot(), registries.processorLists)
    });
    const seed = BigInt(SEED);

    const boxesOf = (
        pieces: ReadonlyArray<{
            readonly boundingBox: {
                readonly minX: number;
                readonly minY: number;
                readonly minZ: number;
                readonly maxX: number;
                readonly maxY: number;
                readonly maxZ: number;
            };
        }>
    ): BlockBox[] =>
        pieces.map(({ boundingBox: box }) => [
            box.minX,
            box.minY - VERTICAL_MARGIN,
            box.minZ,
            box.maxX,
            box.maxY + VERTICAL_MARGIN,
            box.maxZ
        ]);

    const chosen: Target[] = [];
    const javaStarts = loadJavaStructureStarts().starts;
    for (const structure of CAPTURED_OVERWORLD_STRUCTURES) {
        const nearest = javaStarts
            .filter((start) => start.structure === structure)
            .sort((a, b) => a.chunkX ** 2 + a.chunkZ ** 2 - (b.chunkX ** 2 + b.chunkZ ** 2))[0];
        if (nearest === undefined) throw new Error(`Java starts no ${structure} in java-structure-starts.json`);

        const start = generator
            .structureStartsAt(nearest.chunkX, nearest.chunkZ, seed)
            .find(
                (candidate) =>
                    candidate.structure === structure &&
                    candidate.chunkX === nearest.chunkX &&
                    candidate.chunkZ === nearest.chunkZ
            );
        if (start === undefined) throw new Error(`This server starts no ${structure} where Java does`);
        chosen.push({
            structure,
            dimension: 'minecraft:overworld',
            chunkX: nearest.chunkX,
            chunkZ: nearest.chunkZ,
            pieces: boxesOf(start.pieces)
        });
    }

    const preset = worldgen.parseWorldPreset(registries.worldPresets.get('minecraft:normal'));
    const stem = preset.dimensions.get(NETHER);
    if (stem === undefined || !('biomeSource' in stem.generator) || typeof stem.generator.settings !== 'string') {
        throw new Error('The normal preset has no noise Nether');
    }
    const dimension = dimensions.dimensionByName(stem.type);
    if (dimension === undefined) throw new Error(`No dimension named ${stem.type}`);
    const nether = generator.forStem({
        noiseSettings: stem.generator.settings,
        biomeSource: stem.generator.biomeSource,
        dimension
    });
    const seen = new Set<string>();
    while (seen.size < CAPTURED_NETHER_FOSSILS) {
        const fossil = nether.locate?.({
            x: 0,
            z: 0,
            radius: 16,
            seed,
            wanted: (structure) => structure === 'minecraft:nether_fossil',
            skip: (_structure, chunkX, chunkZ) => seen.has(`${chunkX},${chunkZ}`)
        });
        if (fossil?.startChunk === undefined) throw new Error('No Nether fossil near the origin');
        seen.add(`${fossil.startChunk.x},${fossil.startChunk.z}`);
        // A fossil is one template of at most a dozen blocks a side, standing at its origin, so
        // the start chunk and a chunk round it hold it whichever way it turned.
        const { x, y, z } = fossil.origin;
        chosen.push({
            structure: 'minecraft:nether_fossil',
            dimension: NETHER,
            chunkX: fossil.startChunk.x,
            chunkZ: fossil.startChunk.z,
            pieces: [
                [
                    (x >> 4) * 16 - 16,
                    y - VERTICAL_MARGIN,
                    (z >> 4) * 16 - 16,
                    (x >> 4) * 16 + 31,
                    y + 16,
                    (z >> 4) * 16 + 31
                ]
            ]
        });
    }
    generator.stopGenerating();
    return chosen;
};

/** The chunks a target's piece boxes cover. */
const chunksOf = (target: Target): Array<readonly [number, number]> => {
    const chunks = new Map<string, readonly [number, number]>();
    for (const [minX, , minZ, maxX, , maxZ] of target.pieces) {
        for (let chunkX = minX >> 4; chunkX <= maxX >> 4; chunkX++) {
            for (let chunkZ = minZ >> 4; chunkZ <= maxZ >> 4; chunkZ++)
                chunks.set(`${chunkX},${chunkZ}`, [chunkX, chunkZ]);
        }
    }
    return [...chunks.values()];
};

/** A running Java server that answers one console command at a time. */
const startServer = async (dir: string) => {
    const server = spawn(java, ['-Xmx4G', '-jar', jar, 'nogui'], { cwd: dir, stdio: ['pipe', 'pipe', 'inherit'] });
    let pending:
        | { readonly match: RegExp; readonly answer: (line: string) => void; readonly fail: (error: Error) => void }
        | undefined;
    let buffered = '';
    let ready: (() => void) | undefined;
    let exited: Error | undefined;
    server.stdout.on('data', (chunk: Buffer) => {
        buffered += chunk.toString('utf8');
        let newline = buffered.indexOf('\n');
        while (newline !== -1) {
            const line = buffered.slice(0, newline);
            buffered = buffered.slice(newline + 1);
            if (line.includes('Done (')) ready?.();
            if (pending?.match.test(line)) {
                const { answer } = pending;
                pending = undefined;
                answer(line);
            }
            newline = buffered.indexOf('\n');
        }
    });
    // A server that dies mid-capture fails the command waiting on it, rather than leaving the
    // capture waiting forever for a line that will never come.
    const died = (error: Error): void => {
        exited ??= error;
        pending?.fail(exited);
        pending = undefined;
    };
    server.once('exit', (code) => died(new Error(`the Java server exited with ${code}`)));
    server.once('error', died);
    await new Promise<void>((done, failed) => {
        ready = done;
        server.once('exit', (code) => failed(new Error(`the Java server exited with ${code} before it was ready`)));
    });

    /** Sends a command and waits for the console line it answers with. */
    const ask = (command: string, match: RegExp): Promise<string> =>
        new Promise((answered, failed) => {
            if (exited !== undefined) {
                failed(exited);
                return;
            }
            pending = { match, answer: answered, fail: failed };
            server.stdin.write(`${command}\n`);
        });

    return {
        /** Sends a command whose answer nothing reads. */
        send: (command: string): Promise<string> => ask(command, /System chat:|INFO\]: /),
        /** Whether a chunk has been generated to the end and loaded. */
        loaded: async (dimension: string, chunkX: number, chunkZ: number): Promise<boolean> =>
            (
                await ask(`execute in ${dimension} if loaded ${chunkX * 16} 0 ${chunkZ * 16}`, /Test (passed|failed)/)
            ).includes('Test passed'),
        save: (): Promise<string> => ask('save-all flush', /Saved the game/),
        stop: async (): Promise<void> => {
            if (exited !== undefined) return;
            server.stdin.end('stop\n');
            await new Promise((stopped) => server.once('exit', stopped));
        }
    };
};

/**
 * Reads the parts of an uncompressed Java NBT tree the capture needs.
 *
 * `@jsprismarine/nbt` has no long array tag, which a chunk's packed block states are, so this
 * small reader covers the region files alone.
 */
const readNbt = (bytes: Uint8Array): Record<string, unknown> => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let at = 0;
    const string = (): string => {
        const length = view.getUint16(at);
        at += 2;
        const text = new TextDecoder().decode(bytes.subarray(at, at + length));
        at += length;
        return text;
    };
    const payload = (type: number): unknown => {
        switch (type) {
            case 1:
                return view.getInt8(at++);
            case 2:
                at += 2;
                return view.getInt16(at - 2);
            case 3:
                at += 4;
                return view.getInt32(at - 4);
            case 4:
                at += 8;
                return view.getBigInt64(at - 8);
            case 5:
                at += 4;
                return view.getFloat32(at - 4);
            case 6:
                at += 8;
                return view.getFloat64(at - 8);
            case 7: {
                const length = view.getInt32(at);
                at += 4 + length;
                return bytes.subarray(at - length, at);
            }
            case 8:
                return string();
            case 9: {
                const element = view.getInt8(at++);
                const length = view.getInt32(at);
                at += 4;
                return Array.from({ length }, () => payload(element));
            }
            case 10: {
                const compound: Record<string, unknown> = {};
                for (let tag = view.getInt8(at++); tag !== 0; tag = view.getInt8(at++)) {
                    compound[string()] = payload(tag);
                }
                return compound;
            }
            case 11: {
                const length = view.getInt32(at);
                at += 4;
                return Array.from({ length }, () => {
                    at += 4;
                    return view.getInt32(at - 4);
                });
            }
            case 12: {
                const length = view.getInt32(at);
                at += 4;
                return Array.from({ length }, () => {
                    at += 8;
                    return view.getBigInt64(at - 8);
                });
            }
            default:
                throw new Error(`NBT tag type ${type} at byte ${at}`);
        }
    };
    const root = view.getInt8(at++);
    if (root !== 10) throw new Error(`An NBT root of type ${root}`);
    string();
    // The root is a compound, which `payload` returns as a record.
    return payload(10) as Record<string, unknown>;
};

/**
 * A section palette entry as a Java state key.
 *
 * 26.3 writes a state with no properties as its bare name, and one with properties as a compound
 * of `id` and `properties`. A list mixing the two wraps each bare name in a compound under the
 * empty key. Older releases wrote every entry as a compound of `Name` and `Properties`.
 */
const paletteEntryKey = (entry: string | Record<string, unknown>): string => {
    if (typeof entry === 'string') return entry;
    if (typeof entry[''] === 'string') return entry[''];
    const name = entry.id ?? entry.Name;
    const properties = entry.properties ?? entry.Properties ?? {};
    if (typeof name !== 'string') throw new Error(`A palette entry with no name: ${Object.keys(entry).join(', ')}`);
    // NBT compounds of strings, read by this file's own reader.
    return javaStateKey(name, properties as Record<string, string>);
};

/** One chunk's sections, as the Java state key of each block, indexed `y * 256 + z * 16 + x`. */
type ChunkBlocks = Map<number, readonly string[]>;

/** Reads every chunk of one region file. */
const readRegion = (path: string): Map<string, ChunkBlocks> => {
    const file = readFileSync(path);
    const chunks = new Map<string, ChunkBlocks>();
    for (let slot = 0; slot < 1024; slot++) {
        const location = file.readUInt32BE(slot * 4);
        const offset = (location >>> 8) * 4096;
        if (offset === 0) continue;

        const length = file.readUInt32BE(offset);
        const compression = file[offset + 4];
        const body = file.subarray(offset + 5, offset + 4 + length);
        const raw = compression === 1 ? gunzipSync(body) : compression === 2 ? inflateSync(body) : body;
        const chunk = readNbt(raw);
        if (chunk.Status !== 'minecraft:full') continue;

        const sections: ChunkBlocks = new Map();
        for (const section of chunk.sections as Array<Record<string, unknown>>) {
            const states = section.block_states as
                { palette: Array<string | Record<string, unknown>>; data?: bigint[] } | undefined;
            if (states === undefined) continue;
            const palette = states.palette.map(paletteEntryKey);
            sections.set(Number(section.Y), unpack(palette, states.data));
        }
        chunks.set(`${chunk.xPos},${chunk.zPos}`, sections);
    }
    return chunks;
};

/**
 * A section's 4096 blocks out of its palette and packed indices.
 *
 * Java packs each index in at least four bits, as many to a long as fit whole, and a section of
 * one block stores no indices at all.
 */
const unpack = (palette: readonly string[], data: readonly bigint[] | undefined): string[] => {
    if (data === undefined || palette.length === 1) return Array.from({ length: 4096 }, () => palette[0]!);

    const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
    const perLong = Math.floor(64 / bits);
    const mask = (1n << BigInt(bits)) - 1n;
    const blocks: string[] = new Array(4096);
    for (let index = 0; index < 4096; index++) {
        const long = data[Math.floor(index / perLong)]!;
        const value = Number((long >> BigInt((index % perLong) * bits)) & mask);
        blocks[index] = palette[value]!;
    }
    return blocks;
};

/** Every region file under a directory, found wherever this release keeps a dimension's. */
const regionFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) return regionFiles(path);
        // Beside `region` a dimension keeps `entities` and `poi` in the same format.
        return entry.endsWith('.mca') && dir.endsWith('region') ? [path] : [];
    });

/** Whether a region file holds a dimension's chunks, by the folder this release saves it in. */
const isDimensionRegion = (path: string, dimension: string): boolean => {
    const nether = path.includes('DIM-1') || path.includes('the_nether');
    const end = path.includes('DIM1') || path.includes('the_end');
    return dimension === NETHER ? nether : !nether && !end;
};

/** The non-natural blocks of a target, in the order and form the golden stores. */
const captureOf = (target: Target, world: Map<string, ChunkBlocks>): CapturedStructure => {
    const palette: string[] = [];
    const indices = new Map<string, number>();
    const blocks: number[] = [];
    let previous = -1;
    for (const [at, [x, y, z]] of positionsOf(target.pieces).entries()) {
        const chunk = world.get(`${x >> 4},${z >> 4}`);
        if (chunk === undefined) throw new Error(`${target.structure}: chunk ${x >> 4},${z >> 4} was not saved full`);
        const block = chunk.get(y >> 4)?.[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)] ?? 'minecraft:air';
        const name = block.includes('[') ? block.slice(0, block.indexOf('[')) : block;
        if (isNaturalJavaBlock(name)) continue;

        let index = indices.get(block);
        if (index === undefined) {
            index = palette.length;
            palette.push(block);
            indices.set(block, index);
        }
        blocks.push(at - previous, index);
        previous = at;
    }
    return { ...target, palette, blocks };
};

/** Runs the Java server until every chunk the targets reach is generated, then saves the world. */
const generate = async (dir: string, chosen: readonly Target[]): Promise<void> => {
    writeFileSync(join(dir, 'eula.txt'), 'eula=true\n');
    writeFileSync(
        join(dir, 'server.properties'),
        [
            `level-seed=${SEED}`,
            'online-mode=false',
            `server-port=${freePort}`,
            'server-ip=127.0.0.1',
            'spawn-protection=0',
            'sync-chunk-writes=false'
        ].join('\n') + '\n'
    );
    const server = await startServer(dir);
    try {
        // Nothing may change a block once it is generated: a farmer would harvest the crops, a
        // villager would open a door and a random tick would grow the wheat. Freezing the tick
        // stops the entities and the block ticks while the chunks still generate. The rule is
        // set under both names a release has used for it.
        await server.send('tick freeze');
        await server.send('gamerule randomTickSpeed 0');
        await server.send('gamerule minecraft:random_tick_speed 0');
        for (const target of chosen) {
            const chunks = chunksOf(target);
            // `forceload add` takes a rectangle of at most 256 chunks; one per chunk keeps it simple.
            for (const [chunkX, chunkZ] of chunks) {
                await server.send(`execute in ${target.dimension} run forceload add ${chunkX * 16} ${chunkZ * 16}`);
            }
            for (const [chunkX, chunkZ] of chunks) {
                while (!(await server.loaded(target.dimension, chunkX, chunkZ))) {
                    await new Promise((later) => setTimeout(later, 250));
                }
            }
            console.error(`${target.structure} @ ${target.chunkX},${target.chunkZ}: ${chunks.length} chunks generated`);
        }
        await server.save();
    } finally {
        await server.stop();
    }
};

const reused = process.env.JSP_CAPTURE_WORLD;
const dir = reused ?? mkdtempSync(join(tmpdir(), 'jsp-java-structure-blocks-'));
try {
    const chosen = await targets();
    console.error(`Laid out ${chosen.length} structures`);

    if (reused === undefined) await generate(dir, chosen);

    const files = regionFiles(dir);
    const worlds = new Map<string, Map<string, ChunkBlocks>>();
    for (const dimension of new Set(chosen.map((target) => target.dimension))) {
        const world = new Map<string, ChunkBlocks>();
        for (const file of files.filter((path) => isDimensionRegion(path, dimension))) {
            for (const [key, chunk] of readRegion(file)) world.set(key, chunk);
        }
        worlds.set(dimension, world);
    }

    const structures = chosen.map((target) => captureOf(target, worlds.get(target.dimension)!));
    const golden: JavaStructureBlocks = {
        provenance: {
            edition: 'java',
            version: javaServerCacheFolder,
            seed: SEED,
            source: 'pnpm --filter @jsprismarine/parity run capture:java-structure-blocks'
        },
        structures
    };
    // One structure to a line, so a recapture's diff names the structures that moved.
    const text = `{"provenance":${JSON.stringify(golden.provenance)},"structures":[\n${structures
        .map((structure) => JSON.stringify(structure))
        .join(',\n')}\n]}\n`;
    writeFileSync(join(repoRoot, JAVA_STRUCTURE_BLOCKS_PATH), text);
    console.error(
        `Wrote ${JAVA_STRUCTURE_BLOCKS_PATH}: ${structures.length} structures, ${structures.reduce(
            (sum, structure) => sum + structure.blocks.length / 2,
            0
        )} blocks`
    );
} finally {
    await vite.close();
    if (reused === undefined && process.env.JSP_KEEP_CAPTURE === undefined)
        rmSync(dir, { recursive: true, force: true });
    else console.error(`Kept the Java world in ${dir}`);
}
