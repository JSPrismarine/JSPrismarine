import { createHash } from 'node:crypto';

import { javaServerCacheFolder } from '@jsprismarine/bedrock-data/sources';
import type { BlockState } from '@jsprismarine/features';
import { bedrockBlockStateToJava, bedrockBlockToJava } from '@jsprismarine/mapping';
import type Chunk from '@jsprismarine/prismarine/world/chunk/Chunk';
import { dimensionByName } from '@jsprismarine/prismarine/world/DimensionType';
import { DataDrivenGenerator } from '@jsprismarine/prismarine/world/generators/datadriven/DataDrivenGenerator';
import { createJavaBlockOracle } from '@jsprismarine/prismarine/world/generators/datadriven/javaBlockOracle';
import type { ShapeReader } from '@jsprismarine/prismarine/world/generators/datadriven/javaShapeUpdates';
import { settled } from '@jsprismarine/prismarine/world/generators/datadriven/javaShapeUpdates';
import { JavaStateTranslator } from '@jsprismarine/prismarine/world/generators/datadriven/javaTranslation';
import type { Generator } from '@jsprismarine/prismarine/world/Generator';
import { parseWorldPreset } from '@jsprismarine/worldgen';
import { beforeAll, it } from 'vitest';

import type { BehaviorScenario } from './behaviorScenarios.ts';
import { measureScenarios, scenarioGroup } from './behaviorScenarios.ts';
import { FAMILIES } from './families.ts';
import { openGeneration } from './generation/capture.ts';
import type { CapturedStructure } from './javaStructureBlocks.ts';
import {
    CAPTURED_NETHER_FOSSILS,
    CAPTURED_OVERWORLD_STRUCTURES,
    capturedBlocksOf,
    isTerrainFor,
    loadJavaStructureBlocks,
    parseJavaStateKey,
    positionsOf
} from './javaStructureBlocks.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';

/**
 * The blocks each structure places, against the chunks Java's own server generated.
 *
 * The reference is `goldens/java-structure-blocks.json`: for a handful of structure starts at
 * seed 1234, every block inside the structure's pieces that is not natural terrain, read out of
 * the region files the pinned Java dedicated server saved after generating those chunks to the
 * end. This server generates the same chunks and the rows compare the two, one row for each
 * kind of block a structure places, so a village's paths, its farm logs and its crops each get
 * a row of their own.
 *
 * A row for a Java block passes when every position Java put it at holds the same state here,
 * water included for a waterlogged block. A row named `extra:<block>` lists positions where this
 * server put a structure block that Java left as terrain. A row that differs carries a short hash
 * of its differences in its id, so a known gap that changes, or a new difference in a row that
 * already had one, is a row the gaps file does not know.
 */

/** Generating a few hundred decorated chunks takes minutes. */
const TIMEOUT = 1_800_000;

/** How many differing positions a row's difference spells out. */
const EXAMPLES = 6;

/** One kind of block a captured structure places, or one this server places where Java did not. */
interface BlockRow {
    readonly structure: CapturedStructure;
    /** The Java block id, or `extra:<Bedrock id>` for a block only this server placed. */
    readonly block: string;
    /** How many positions the row covers. */
    readonly positions: number;
    /** Each differing position, as `x,y,z Java <state> here <state>`. */
    readonly differences: readonly string[];
}

/** An open issue a group of rows waits on, with what it is. */
interface KnownGap {
    readonly reason: string;
    readonly reference: string;
    readonly matches: (row: BlockRow) => boolean;
}

const ISSUES = 'https://github.com/JSPrismarine/JSPrismarine/issues';

/** Which issue a differing row waits on; a row none of these covers is a new defect. */
const KNOWN_GAPS: readonly KnownGap[] = [
    {
        reason: 'Two village walls join the terrain beside them in Java, though their template saves them unjoined.',
        reference: `${ISSUES}/4086`,
        matches: (row) => row.block === 'minecraft:cobblestone_wall'
    },
    {
        reason: "Java decorates a chunk after its neighbors have written into it, so a tree, a hay pile or an ocean ruin lands on what they left; this server decorates against its neighbors' bare terrain.",
        reference: `${ISSUES}/4076`,
        matches: (row) =>
            [
                'minecraft:village_taiga',
                'minecraft:village_savanna',
                'minecraft:abandoned_camp_taiga',
                'minecraft:ruined_portal_ocean'
            ].includes(row.structure.structure)
    }
];

const idOf = (structure: CapturedStructure): string => `${structure.structure}@${structure.chunkX},${structure.chunkZ}`;

describeFamily(
    FAMILIES.worldgenStructureBlocks,
    [REFERENCES.javaStructureBlocks, REFERENCES.javaWorldgenData, REFERENCES.javaServerJar],
    () => {
        const capture = loadJavaStructureBlocks();
        if (capture.provenance.version !== javaServerCacheFolder) {
            throw new Error(
                `The structure block capture is of Java ${capture.provenance.version} and the pin is ${javaServerCacheFolder}; recapture it with ${capture.provenance.source}`
            );
        }
        const seed = BigInt(capture.provenance.seed);
        const rows: BlockRow[] = [];

        beforeAll(async () => {
            const environment = openGeneration();
            if (environment === undefined) throw new Error('No Java world generation data in this checkout');
            const generator = new DataDrivenGenerator({
                registries: environment.registries,
                templates: environment.templates
            });
            const preset = parseWorldPreset(environment.registries.worldPresets.get('minecraft:normal'));
            const stems = new Map<string, Generator>();
            const stemOf = (dimension: string): Generator => {
                if (dimension === 'minecraft:overworld') return generator;
                const cached = stems.get(dimension);
                if (cached !== undefined) return cached;
                const stem = preset.dimensions.get(dimension);
                const type = stem === undefined ? undefined : dimensionByName(stem.type);
                if (
                    stem === undefined ||
                    type === undefined ||
                    !('biomeSource' in stem.generator) ||
                    typeof stem.generator.settings !== 'string'
                ) {
                    throw new Error(`The normal preset has no noise stem ${dimension}`);
                }
                const made = generator.forStem({
                    noiseSettings: stem.generator.settings,
                    biomeSource: stem.generator.biomeSource,
                    dimension: type
                });
                stems.set(dimension, made);
                return made;
            };

            const translator = new JavaStateTranslator();
            const oracle = createJavaBlockOracle(environment.registries.blockTags);

            try {
                for (const structure of capture.structures) {
                    const stem = stemOf(structure.dimension);
                    const chunks = new Map<string, Chunk>();
                    const chunkAt = async (x: number, z: number): Promise<Chunk> => {
                        const key = `${x >> 4},${z >> 4}`;
                        let chunk = chunks.get(key);
                        if (chunk === undefined) {
                            chunk = await stem.generateChunk(x >> 4, z >> 4, seed);
                            chunks.set(key, chunk);
                        }
                        return chunk;
                    };

                    const java = capturedBlocksOf(structure);
                    const terrain = isTerrainFor(structure.structure, structure.dimension);
                    /** Whether a Bedrock block is one of the natural Java blocks under another name. */
                    const naturalHere = (bedrock: string): boolean => {
                        const names = bedrockBlockToJava(bedrock);
                        return names.length === 0 ? bedrock === 'minecraft:air' : names.some(terrain);
                    };
                    const byBlock = new Map<string, { positions: number; differences: string[] }>();
                    const note = (block: string, difference: string | undefined): void => {
                        let row = byBlock.get(block);
                        if (row === undefined) {
                            row = { positions: 0, differences: [] };
                            byBlock.set(block, row);
                        }
                        row.positions++;
                        if (difference !== undefined) row.differences.push(difference);
                    };

                    const positions = positionsOf(structure.pieces);
                    for (const [x, , z] of positions) await chunkAt(x, z);

                    // Java's saved chunks have been through `LevelChunk.postProcessGeneration`,
                    // which settles each position generation marked against its neighbors. This
                    // server runs it as a chunk enters the world, so the comparison runs it here.
                    const inside = new Set(positions.map((position) => position.join(',')));
                    const marked = [...chunks.values()]
                        .flatMap((chunk) => chunk.getPendingShapeUpdates())
                        .filter((at) => inside.has(`${at.x},${at.y},${at.z}`));
                    for (const { x, z } of marked) {
                        for (const [dx, dz] of [
                            [-1, 0],
                            [1, 0],
                            [0, -1],
                            [0, 1]
                        ] as const) {
                            await chunkAt(x + dx, z + dz);
                        }
                    }
                    const settledHere = new Map<string, BlockState>();
                    const javaAt = (x: number, y: number, z: number): BlockState => {
                        const settledState = settledHere.get(`${x},${y},${z}`);
                        if (settledState !== undefined) return settledState;
                        const chunk = chunks.get(`${x >> 4},${z >> 4}`);
                        if (chunk === undefined) return { name: 'minecraft:air', properties: {} };
                        const block = chunk.getBlock(x & 15, y, z & 15);
                        const mapped = bedrockBlockStateToJava(block.name, block.properties ?? {});
                        if (mapped.kind !== 'mapped') return { name: block.name, properties: {} };
                        const properties = { ...mapped.java.properties };
                        if ('waterlogged' in properties) {
                            properties.waterlogged = chunk.getBlock(x & 15, y, z & 15, 1).name.endsWith('water')
                                ? 'true'
                                : 'false';
                        }
                        return { name: mapped.java.name, properties };
                    };
                    const reader: ShapeReader = {
                        blockAt: javaAt,
                        isFaceSturdy: (state, face) => oracle.isSturdy(state, face),
                        hasTag: (identifier, tag) => oracle.hasTag({ name: identifier, properties: {} }, tag)
                    };
                    for (const { x, y, z } of marked) {
                        const state = javaAt(x, y, z);
                        if (oracle.fluid(state) !== 'empty' && !('waterlogged' in state.properties)) continue;
                        settledHere.set(`${x},${y},${z}`, settled(reader, state, [x, y, z]));
                    }

                    for (const [x, y, z] of positions) {
                        const chunk = chunks.get(`${x >> 4},${z >> 4}`)!;
                        const position = `${x},${y},${z}`;
                        const after = settledHere.get(position);
                        const here = chunk.getBlock(x & 15, y, z & 15);
                        const javaState = java.get(position);
                        if (javaState === undefined) {
                            if (!naturalHere(here.name)) note(`extra:${here.name}`, `${position} here ${here.name}`);
                            continue;
                        }

                        const { name, properties } = parseJavaStateKey(javaState);
                        const expected = translator.runtimeIdOf(name, properties);
                        const actual =
                            after === undefined
                                ? chunk.getBlockRuntimeId(x & 15, y, z & 15)
                                : translator.runtimeIdOf(after.name, after.properties);
                        // Bedrock keeps a waterlogged block's water on the second layer, so the
                        // block's own id says nothing about it.
                        const wetHere = chunk.getBlock(x & 15, y, z & 15, 1).name.endsWith('water');
                        const wetThere = properties.waterlogged === 'true';
                        const wetAgrees = properties.waterlogged === undefined || wetHere === wetThere;
                        note(
                            name,
                            expected === actual && wetAgrees
                                ? undefined
                                : `${position} Java ${javaState} here ${
                                      after === undefined
                                          ? `${here.name}${stateText(here.properties)}`
                                          : `${after.name}${stateText(after.properties)} after post-processing`
                                  }${wetHere ? ' in water' : ''}`
                        );
                    }

                    for (const [block, row] of byBlock) rows.push({ structure, block, ...row });
                }
            } finally {
                generator.stopGenerating();
            }
        }, TIMEOUT);

        const blocks: BehaviorScenario<BlockRow> = {
            name: 'block',
            java: 'Java places this block at each of these positions when it generates the structure.',
            reference: `Java ${capture.provenance.version} saved chunks, ${capture.provenance.source}`,
            subjects: () => rows,
            idOf: (row) =>
                row.differences.length === 0
                    ? `${idOf(row.structure)}:${row.block}`
                    : `${idOf(row.structure)}:${row.block}#${createHash('sha1').update(row.differences.join('\n')).digest('hex').slice(0, 8)}`,
            covers: () => undefined,
            run: (row) =>
                row.differences.length === 0
                    ? undefined
                    : `${row.differences.length} of ${row.positions} differ: ${row.differences.slice(0, EXAMPLES).join('; ')}`,
            classify: (row) => {
                const known = KNOWN_GAPS.find((gap) => gap.matches(row));
                return known === undefined
                    ? undefined
                    : { kind: 'defect', reason: known.reason, reference: known.reference };
            }
        };

        /** One structure the capture has to hold: each named Overworld one, and each Nether fossil. */
        interface Expected {
            readonly id: string;
            readonly structure: CapturedStructure | undefined;
        }
        const fossils = capture.structures.filter((structure) => structure.structure === 'minecraft:nether_fossil');
        const expected: Expected[] = [
            ...CAPTURED_OVERWORLD_STRUCTURES.map((name) => ({
                id: name,
                structure: capture.structures.find((structure) => structure.structure === name)
            })),
            ...Array.from({ length: CAPTURED_NETHER_FOSSILS }, (_, index) => ({
                id: `minecraft:nether_fossil#${index + 1}`,
                structure: fossils[index]
            }))
        ];

        // Every structure the capture is meant to hold answers here, so one missing from the
        // golden, or one whose block rows compare nothing, is not silently left out of the family.
        // The capture reads only inside this server's piece boxes, so an empty one says the two
        // layouts do not overlap, not that Java built nothing.
        const captured: BehaviorScenario<Expected> = {
            name: 'captured',
            java: "Java places this structure's blocks inside the piece boxes this server lays it out in.",
            reference: `Java ${capture.provenance.version} saved chunks, ${capture.provenance.source}`,
            subjects: () => expected,
            idOf: (entry) => entry.id,
            covers: () => undefined,
            run: (entry) =>
                entry.structure === undefined
                    ? 'The golden holds no capture of this structure'
                    : entry.structure.blocks.length > 0
                      ? undefined
                      : "Java placed none of this structure's blocks inside this server's piece boxes, so its block rows compare nothing"
        };

        it('places the blocks Java places for each captured structure', () => {
            measureScenarios(
                FAMILIES.worldgenStructureBlocks,
                import.meta.filename,
                scenarioGroup([captured]),
                scenarioGroup([blocks])
            );
        });
    },
    { tags: ['real-data'] }
);

/** A Bedrock state's values in brackets, or nothing for a state with none. */
const stateText = (states: Readonly<Record<string, unknown>> | undefined): string => {
    const keys = Object.keys(states ?? {}).sort();
    return keys.length === 0 ? '' : `[${keys.map((key) => `${key}=${String(states![key])}`).join(',')}]`;
};
