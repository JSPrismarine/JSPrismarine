import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';

import { javaReleaseOfDefaultProtocol, pinnedJavaReleases } from '@jsprismarine/bedrock-data/sources';
import { MappingErrors } from '@jsprismarine/errors/mapping';
import { blockPaletteSnapshotPath } from '@jsprismarine/minecraft/datagen/paths';

import {
    BEDROCK_ONLY_BLOCKS,
    BLOCK_PROPERTY_CONFLICTS,
    BLOCK_PROPERTY_VERSIONS,
    bedrockBlockPropertiesOf,
    blockPropertiesOfRelease
} from './blockProperties';
import blockPropertiesJson from './tables/26.4/blockProperties.json';

// The pinned BDS palette capture; parsed JSON, shape documented in the generator.
const palette = JSON.parse(readFileSync(blockPaletteSnapshotPath(), 'utf8')) as {
    minecraftVersion: string;
    states: Record<string, string[]>;
};

// The committed table; parsed JSON, shape documented in blockProperties.ts.
const table = blockPropertiesJson as unknown as {
    blocks: Record<string, { base: Record<string, unknown> }>;
    bedrockOnly: string[];
};

describe('the flattened block property table', () => {
    it('pins the version pair the goldens were dumped from', () => {
        // The package exports the tables of the Java release paired with the Bedrock default.
        expect(BLOCK_PROPERTY_VERSIONS.javaVersion).toBe(javaReleaseOfDefaultProtocol());
        expect(BLOCK_PROPERTY_VERSIONS.bedrockVersion).toBe(palette.minecraftVersion);
    });

    it('partitions the pinned Bedrock palette into Java-sourced rows and the exception list', () => {
        const covered = new Set(Object.keys(table.blocks));
        for (const name of Object.keys(palette.states)) {
            expect(covered.has(name) !== BEDROCK_ONLY_BLOCKS.has(name), name).toBe(true);
        }
        for (const name of covered) expect(name in palette.states, name).toBe(true);
    });

    it('gives every Java-sourced block a map color, even one a map looks through', () => {
        for (const name of Object.keys(table.blocks)) {
            expect(typeof bedrockBlockPropertiesOf(name)?.mapColor, name).toBe('string');
        }
    });

    it('keeps reviewed Bedrock-only blocks out of the Java property table', () => {
        // The chemistry set is the bulk of the list; everything in it is a Bedrock-only family.
        for (const name of ['minecraft:element_0', 'minecraft:allow', 'minecraft:deny', 'minecraft:border_block']) {
            expect(BEDROCK_ONLY_BLOCKS.has(name), name).toBe(true);
            expect(bedrockBlockPropertiesOf(name)).toBeUndefined();
        }
    });

    it('limits collapse disagreements to Java properties Bedrock does not represent', () => {
        // Piston extension, leaf distance, bamboo and plant stage: the mapping loss list explains
        // each collapse. Anything new here is a flattening regression to review.
        for (const conflict of BLOCK_PROPERTY_CONFLICTS) {
            if (conflict.field === 'mapColor') continue;
            expect(['lightDampening', 'randomTick']).toContain(conflict.field);
        }
    });

    it('limits map color disagreements to blocks Bedrock keeps one state for', () => {
        // A Bedrock bed keeps its color in its block entity, so Java's sixteen beds collapse onto
        // one state, and Java's test blocks all map onto `minecraft:unknown`.
        for (const conflict of BLOCK_PROPERTY_CONFLICTS) {
            if (conflict.field !== 'mapColor') continue;
            expect(conflict.bedrock.split('[')[0]).toMatch(/^minecraft:(bed|unknown)$/);
        }
    });

    it('resolves a collapse to the Java state whose dropped properties are at their defaults', () => {
        // Java lists `extended=true` ahead of `extended=false`, so first-seen order gave every
        // piston the extended state's row. A Bedrock piston is retracted unless it is firing.
        for (const conflict of BLOCK_PROPERTY_CONFLICTS) {
            if (!conflict.bedrock.includes('piston')) continue;
            expect(conflict.keptSource, conflict.bedrock).toContain('extended=false');
            expect(conflict.kept, conflict.bedrock).toBe(15);
        }
    });
});

describe('bedrockBlockPropertiesOf', () => {
    it('holds the Java jar dump values', () => {
        expect(bedrockBlockPropertiesOf('minecraft:stone')).toMatchObject({
            hardness: 1.5,
            blastResistance: 6,
            requiresCorrectTool: true
        });
        expect(bedrockBlockPropertiesOf('minecraft:obsidian')).toMatchObject({
            hardness: 50,
            blastResistance: 1200,
            pushReaction: 'immoveable'
        });
        expect(bedrockBlockPropertiesOf('minecraft:bedrock')).toMatchObject({
            hardness: -1,
            blastResistance: 3600000
        });
        // The value Bedrock's component grammar cannot hold, and the reason the table is
        // this project's own shape.
        expect(bedrockBlockPropertiesOf('minecraft:blue_ice')?.friction).toBe(0.989);
        expect(bedrockBlockPropertiesOf('minecraft:glowstone')?.lightEmission).toBe(15);
        expect(bedrockBlockPropertiesOf('minecraft:wheat')?.randomTick).toBe(true);
        expect(bedrockBlockPropertiesOf('minecraft:oak_planks')).toMatchObject({ igniteOdds: 5, burnOdds: 20 });
        expect(bedrockBlockPropertiesOf('minecraft:grass_block')?.mapColor).toBe('grass');
        expect(bedrockBlockPropertiesOf('minecraft:water')?.mapColor).toBe('water');
        // A map looks through a block with no color, such as a button.
        expect(bedrockBlockPropertiesOf('minecraft:stone_button')?.mapColor).toBe('none');
    });

    it('gives a log the map color of the face a map sees', () => {
        // Java draws an upright log by its top and a fallen one by its bark.
        expect(bedrockBlockPropertiesOf('minecraft:oak_log', { pillar_axis: 'y' })?.mapColor).toBe('wood');
        expect(bedrockBlockPropertiesOf('minecraft:oak_log', { pillar_axis: 'x' })?.mapColor).toBe('podzol');
    });

    it('gives a block Java draws as water when it holds water its waterlogged color', () => {
        // Java's `Blocks.waterloggedMapColor`: a dry barrier is looked through, a wet one is water.
        expect(bedrockBlockPropertiesOf('minecraft:barrier')).toMatchObject({
            mapColor: 'none',
            waterloggedMapColor: 'water'
        });
        expect(bedrockBlockPropertiesOf('minecraft:ladder')?.waterloggedMapColor).toBeUndefined();
    });

    it('resolves per-state overrides from the Bedrock state values', () => {
        // A fully grown crop stops ticking.
        expect(bedrockBlockPropertiesOf('minecraft:wheat', { growth: 7 })?.randomTick).toBe(false);
        expect(bedrockBlockPropertiesOf('minecraft:wheat', { growth: 3 })?.randomTick).toBe(true);
        // A lit candle emits; palette booleans travel as 0 and 1, engine booleans fold down.
        expect(bedrockBlockPropertiesOf('minecraft:candle', { candles: 0, lit: 1 })?.lightEmission).toBe(3);
        expect(bedrockBlockPropertiesOf('minecraft:candle', { candles: 3, lit: true })?.lightEmission).toBe(12);
        expect(bedrockBlockPropertiesOf('minecraft:candle', { candles: 0, lit: 0 })?.lightEmission).toBe(0);
    });

    it('keys the lit redstone ore split the way Bedrock splits it', () => {
        expect(bedrockBlockPropertiesOf('minecraft:redstone_ore')).toMatchObject({
            lightEmission: 0,
            randomTick: false
        });
        expect(bedrockBlockPropertiesOf('minecraft:lit_redstone_ore')).toMatchObject({
            lightEmission: 9,
            randomTick: true
        });
    });

    it('dampens light through a piston the way the retracted Java piston does', () => {
        // Both pistons' Java states disagree: extended lets light through, retracted blocks it.
        for (const piston of ['minecraft:piston', 'minecraft:sticky_piston']) {
            expect(bedrockBlockPropertiesOf(piston, { facing_direction: 1 })?.lightDampening, piston).toBe(15);
        }
        // The arm and the collision block the arm leaves behind are Bedrock's own, and let light by.
        expect(bedrockBlockPropertiesOf('minecraft:piston_arm_collision')?.lightDampening).toBe(0);
    });

    it('takes the dry row where Bedrock waterlogs through the second layer, the wet one where it cannot', () => {
        // A fence's own light dampening is 0; the wet Java twin folds the water's 1 in and is dropped.
        expect(bedrockBlockPropertiesOf('minecraft:acacia_fence')?.lightDampening).toBe(0);
        // The sea pickle only glows underwater, and Bedrock gives its wet states their own palette
        // entries, so the wet rows survive.
        expect(bedrockBlockPropertiesOf('minecraft:sea_pickle', { cluster_count: 3, dead_bit: 0 })?.lightEmission).toBe(
            15
        );
        expect(bedrockBlockPropertiesOf('minecraft:sea_pickle', { cluster_count: 3, dead_bit: 1 })?.lightEmission).toBe(
            0
        );
    });
});

describe('blockPropertiesOfRelease', () => {
    /** The release the unqualified lookups read, and the oldest other pinned release, if any. */
    const defaultRelease = BLOCK_PROPERTY_VERSIONS.javaVersion;
    const olderRelease = pinnedJavaReleases.find((release) => release !== defaultRelease);

    it("holds a table for every pinned Java release, dumped from that release's jar", () => {
        for (const release of pinnedJavaReleases) {
            expect(blockPropertiesOfRelease(release).javaVersion, release).toBe(release);
        }
    });

    it('refuses a release with no table rather than reading another release', () => {
        expect(() => blockPropertiesOfRelease('1.0')).toThrow(MappingErrors.NoBlockPropertyTable);
    });

    it.skipIf(olderRelease === undefined)("answers a block state with the release's own value", () => {
        const older = blockPropertiesOfRelease(olderRelease ?? defaultRelease);
        const current = blockPropertiesOfRelease(defaultRelease);
        // A state the two releases give different properties, as 26.4 gives a spruce wall hanging
        // sign podzol's map color where 26.3 gives it wood's. A block's state overrides name every
        // state its row varies by.
        const differing = Object.keys(palette.states)
            .flatMap((name) =>
                [
                    ...Object.keys(older.stateOverridesOf(name) ?? {}),
                    ...Object.keys(current.stateOverridesOf(name) ?? {})
                ].map((key) => ({
                    name,
                    states: Object.fromEntries(key.split(',').map((pair) => pair.split('=', 2)))
                }))
            )
            .find(({ name, states }) => {
                const before = older.propertiesOf(name, states);
                return before !== undefined && !isDeepStrictEqual(before, current.propertiesOf(name, states));
            });

        expect(differing, 'a block state the releases give different properties').toBeDefined();
        if (differing === undefined) return;
        const unqualified = bedrockBlockPropertiesOf(differing.name, differing.states);
        expect(current.propertiesOf(differing.name, differing.states)).toEqual(unqualified);
        expect(older.propertiesOf(differing.name, differing.states)).not.toEqual(unqualified);
    });

    it('reads the default release for the unqualified lookups', () => {
        const table = blockPropertiesOfRelease(defaultRelease);
        expect(table.propertiesOf('minecraft:blue_ice')).toEqual(bedrockBlockPropertiesOf('minecraft:blue_ice'));
        expect(table.bedrockOnly).toBe(BEDROCK_ONLY_BLOCKS);
    });
});
