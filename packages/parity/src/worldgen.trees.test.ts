import { DataDrivenGenerator } from '@jsprismarine/prismarine/world/generators/datadriven/DataDrivenGenerator';
import { beforeAll, expect, it } from 'vitest';

import { FAMILIES } from './families.ts';
import { openGeneration } from './generation/capture.ts';
import type { SeveredTrunk } from './generation/trees.ts';
import { severedTrunks } from './generation/trees.ts';
import { describeFamily } from './measure.ts';
import { REFERENCES } from './references.ts';
import { parityCase, reportParityCases } from './trackerCases.ts';

/**
 * Trees that grow across a chunk border, against Java's rule that a tree never grows through a
 * log.
 *
 * Every pass decorates against its neighbors' bare terrain, and the merge lays the passes over
 * each other. Java's `TreeFeature.validTreePos` lets a later tree's leaves replace leaves but
 * never a log, so a straight trunk with a leaf inside it is a block no Java run produces. Each
 * row generates three by three chunks of a dense forest, so every border inside it is merged, and
 * fails on any such leaf.
 *
 * The neighborhoods are the forests a biome search found nearest the origin at two seeds. Each
 * one had severed trunks while the merge let a neighbor's leaves overwrite a trunk, which is what
 * the row is here to catch.
 */
const FORESTS = [
    { biome: 'minecraft:dark_forest', seed: 1234, chunkX: 40, chunkZ: 44 },
    { biome: 'minecraft:jungle', seed: 1234, chunkX: 58, chunkZ: 44 },
    { biome: 'minecraft:old_growth_spruce_taiga', seed: 1234, chunkX: -76, chunkZ: -26 },
    { biome: 'minecraft:old_growth_pine_taiga', seed: 1234, chunkX: -82, chunkZ: -22 },
    { biome: 'minecraft:taiga', seed: 1234, chunkX: -52, chunkZ: 0 },
    { biome: 'minecraft:windswept_forest', seed: 1234, chunkX: -52, chunkZ: 88 },
    { biome: 'minecraft:pale_garden', seed: 1234, chunkX: 42, chunkZ: 44 },
    { biome: 'minecraft:jungle', seed: 42, chunkX: 82, chunkZ: 78 },
    { biome: 'minecraft:windswept_forest', seed: 42, chunkX: -8, chunkZ: 10 }
] as const;

/** Generating every forest takes seconds per neighborhood. */
const FOREST_TIMEOUT = 600_000;

const environment = openGeneration();

const describeTrunk = (trunk: SeveredTrunk): string =>
    `${trunk.leaf} inside ${trunk.log} at ${trunk.x},${trunk.y},${trunk.z}`;

describeFamily(
    FAMILIES.worldgenFeatures,
    [REFERENCES.javaWorldgenData, REFERENCES.javaServerJar],
    () => {
        const severed = new Map<string, SeveredTrunk[]>();
        const idOf = (forest: (typeof FORESTS)[number]): string => `${forest.seed}/${forest.chunkX},${forest.chunkZ}`;

        beforeAll(async () => {
            for (const forest of FORESTS) {
                // One generator per neighborhood, as a server would have: the nine chunks share
                // their neighbors' feature passes.
                const generator = new DataDrivenGenerator({
                    registries: environment!.registries,
                    templates: environment!.templates
                });
                const found: SeveredTrunk[] = [];
                for (let dx = -1; dx <= 1; dx++) {
                    for (let dz = -1; dz <= 1; dz++) {
                        const chunk = await generator.generateChunk(
                            forest.chunkX + dx,
                            forest.chunkZ + dz,
                            BigInt(forest.seed)
                        );
                        found.push(...severedTrunks(chunk));
                    }
                }
                severed.set(idOf(forest), found);
            }
        }, FOREST_TIMEOUT);

        it('grows no leaf inside another tree’s trunk where two chunks meet', () => {
            reportParityCases(
                FAMILIES.worldgenFeatures,
                import.meta.filename,
                FORESTS.map((forest) =>
                    parityCase(
                        `tree-trunks:${idOf(forest)}`,
                        `${forest.biome} at ${idOf(forest)}`,
                        'Trees merged across chunk borders keep their trunks',
                        severed.get(idOf(forest))?.length === 0
                    )
                )
            );

            const failures = FORESTS.flatMap((forest) =>
                (severed.get(idOf(forest)) ?? []).map((trunk) => `${forest.biome}: ${describeTrunk(trunk)}`)
            );
            expect(failures).toEqual([]);
        });
    },
    { tags: ['real-data'] }
);
