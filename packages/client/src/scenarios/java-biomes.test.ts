// @module-tag integration

/**
 * A Java Edition client standing in a chunk whose biomes `/fillbiome` changes: it is sent
 * `Chunk Biomes` for the chunk, with the new biome at every block the fill covered and the old one
 * beside them.
 */
import { javaBiomesOf } from '@jsprismarine/prismarine/editions/java/editionTranslation';
import { javaSectionKindsOf } from '@jsprismarine/prismarine/editions/java/javaChunk';
import { ChunksBiomes, decodeSectionBiomes } from '@jsprismarine/protocol/java/chunk/levelChunk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { untilJavaReceived } from './scenarioSupport.test-utils';

/** The overworld's floor and its sections, as a Java client is configured with them. */
const MIN_Y = -64;
const SECTIONS = 24;

describe('java-biomes', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-biomes',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Gardener');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('is sent the biomes /fillbiome changed in the chunk it stands in', async () => {
        const pose = java.getPose()!;
        const x = Math.floor(pose.x);
        const y = Math.floor(pose.y);
        const z = Math.floor(pose.z);
        const chunk = { x: x >> 4, z: z >> 4 };
        // Inside the chunk, so the fill changes this one alone.
        const from = { x: chunk.x * 16 + 2, z: chunk.z * 16 + 2 };
        const shown = java.next(ChunksBiomes, ({ chunks }) =>
            chunks.some((column) => column.x === chunk.x && column.z === chunk.z)
        );

        const result = await loopback.command(
            `fillbiome ${from.x} ${y} ${from.z} ${from.x + 1} ${y} ${from.z} desert`,
            'java'
        );
        expect(result.ran).toBe(true);
        const { chunks } = await untilJavaReceived(loopback, shown, 'the changed biomes never came');

        const column = chunks.find((entry) => entry.x === chunk.x && entry.z === chunk.z)!;
        const sections = decodeSectionBiomes(column.data, SECTIONS, javaSectionKindsOf().biomes);
        const biomeAt = (bx: number, bz: number) =>
            sections[(y - MIN_Y) >> 4]![((y & 15) << 8) | ((bz & 15) << 4) | (bx & 15)];
        const desert = javaBiomesOf().indexOf('minecraft:desert');
        expect([biomeAt(from.x, from.z), biomeAt(from.x + 1, from.z)]).toEqual([desert, desert]);
        expect(biomeAt(from.x + 2, from.z)).not.toBe(desert);
    });
});
