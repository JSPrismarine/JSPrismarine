import { serialize, deserialize } from 'node:v8';

import { describe, expect, it } from 'vitest';

import type { RegionBlock, RegionChunkPatch } from './GenerationRegion';
import { PackedBlockWrites, packWritePosition } from './GenerationRegion';
import { writesOf } from './featureView.test-utils';
import { packFeaturePatches, unpackFeaturePatches } from './featurePatchWire';

const STONE: RegionBlock = { java: { name: 'minecraft:stone', properties: {} } };
const LOG: RegionBlock = { java: { name: 'minecraft:oak_log', properties: { axis: 'y' } } };

const patch = (writes: number): RegionChunkPatch => ({
    chunkX: 3,
    chunkZ: -2,
    blocks: new PackedBlockWrites(
        [LOG, STONE],
        3,
        -2,
        Uint32Array.from({ length: writes }, (_, index) => packWritePosition(index % 16, -64 + index, index % 7)),
        Uint16Array.from({ length: writes }, (_, index) => (index % 3 === 0 ? 0 : 1))
    ),
    blockEntityRemovals: [{ x: 50, y: 70, z: -30 }],
    blockEntities: [],
    entitySpawns: [],
    fluidTicks: [
        { x: 49, y: 62, z: -31 },
        { x: 50, y: 63, z: -30, postProcess: true }
    ],
    structureBlocks: [
        { x: 48, y: -64, z: -32 },
        { x: 51, y: 0, z: -20 }
    ]
});

describe('featurePatchWire', () => {
    it('round trips a patch list through the process channel serialization', () => {
        const patches = [patch(1000), patch(0)];
        const { payload } = packFeaturePatches(patches);

        const unpacked = unpackFeaturePatches(deserialize(serialize(payload)));

        expect(unpacked).toEqual(patches);
        expect(writesOf(unpacked[0]!).slice(0, 2)).toEqual([
            { x: 48, y: -64, z: -32, block: LOG },
            { x: 49, y: -63, z: -31, block: STONE }
        ]);
    });

    it('passes the writes on in the arrays they came in, and lists every buffer for transfer', () => {
        const [once] = unpackFeaturePatches(packFeaturePatches([patch(30)]).payload);
        if (once === undefined) throw new Error('no patch came back');

        const { payload, transferList } = packFeaturePatches([once]);

        expect(payload[0]?.palette).toBe(once.blocks.palette);
        expect(payload[0]?.writePositions).toBe(once.blocks.positions.buffer);
        expect(payload[0]?.writeBlocks).toBe(once.blocks.slots.buffer);
        expect(transferList).toEqual([
            payload[0]?.writePositions,
            payload[0]?.writeBlocks,
            payload[0]?.structureBlocks
        ]);
    });

    it('packs only the writes of arrays that share a larger buffer', () => {
        const whole = patch(30).blocks;
        const part = new PackedBlockWrites(
            whole.palette,
            whole.chunkX,
            whole.chunkZ,
            whole.positions.subarray(10, 14),
            whole.slots.subarray(10, 14)
        );

        const [packed] = packFeaturePatches([{ ...patch(0), blocks: part }]).payload;

        expect(packed?.writePositions.byteLength).toBe(4 * 4);
        expect(writesOf(unpackFeaturePatches([packed])[0]!)).toEqual(writesOf(patch(30)).slice(10, 14));
    });

    it('carries a write in 6 bytes: a position within the chunk and a 16-bit slot', () => {
        const writes = 1000;
        const [packed] = packFeaturePatches([patch(writes)]).payload;

        expect((packed?.writePositions.byteLength ?? 0) + (packed?.writeBlocks.byteLength ?? 0)).toBe(writes * 6);
    });

    it('refuses a write whose block the palette does not hold, and what is not a patch', () => {
        const [packed] = packFeaturePatches([patch(4)]).payload;
        if (packed === undefined) throw new Error('no patch was packed');

        expect(() => unpackFeaturePatches([{ ...packed, palette: [STONE] }])).toThrowError(TypeError);
        expect(() => unpackFeaturePatches([{ ...packed, writeBlocks: new ArrayBuffer(2) }])).toThrowError(
            'invalid patch list'
        );
        expect(() => unpackFeaturePatches([{ chunkX: 0 }])).toThrowError('invalid patch list');
    });
});
