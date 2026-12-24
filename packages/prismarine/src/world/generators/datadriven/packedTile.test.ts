import { describe, expect, it } from 'vitest';

import type { GenerationRegionPayload } from './GenerationRegion';
import { packSlots, tileFromBytes, tileToBytes, unpackSlots } from './packedTile';

const HEIGHT = 384;
const VOLUME = 16 * 16 * HEIGHT;

/** Columns of terrain: a bedrock floor, stone up to a height that varies, water above some, then air. */
const terrainSlots = (): Uint16Array<ArrayBuffer> => {
    const slots = new Uint16Array(VOLUME);
    for (let column = 0; column < 256; column++) {
        const start = column * HEIGHT;
        const top = 100 + ((column * 37) % 60);
        slots.fill(1, start, start + top);
        slots.fill(2, start, start + 1 + (column % 5));
        slots.fill(3, start + 40, start + 40 + (column % 9));
        if (top < 127) slots.fill(4, start + top, start + 127);
    }
    return slots;
};

const tile = (slots: Uint16Array<ArrayBuffer> = terrainSlots()): GenerationRegionPayload => ({
    chunkX: 3,
    chunkZ: -4,
    minY: -64,
    height: HEIGHT,
    radius: 0,
    palette: [
        { java: { name: 'minecraft:air', properties: {} } },
        { java: { name: 'minecraft:stone', properties: {} } },
        { java: { name: 'minecraft:bedrock', properties: {} } },
        { java: { name: 'minecraft:cave_air', properties: {} } },
        { java: { name: 'minecraft:water', properties: { level: '0' } } }
    ],
    states: slots.buffer,
    highest: new Int32Array(256).fill(62).buffer,
    frozenSurface: new Int32Array(256).fill(63).buffer,
    biomeCells: { palette: ['minecraft:ocean'], indices: new Uint16Array((HEIGHT >> 2) * 16).buffer },
    blockEntities: [],
    entitySpawns: [],
    fluidTicks: [{ x: 48, y: 12, z: -60 }]
});

describe('runs of palette slots', () => {
    it.each([
        ['nothing but air', new Uint16Array(VOLUME)],
        ['terrain', terrainSlots()],
        ['a slot that changes at every block', Uint16Array.from({ length: VOLUME }, (_unused, at) => at % 65536)],
        ['the highest slot over more blocks than one run holds', new Uint16Array(VOLUME).fill(65535)],
        ['no blocks', new Uint16Array(0)]
    ])('read back as they were for %s', (_name, slots) => {
        expect(unpackSlots(packSlots(slots), slots.length)).toEqual(new Uint16Array(slots));
    });

    it('take one word for each stretch of the same slot', () => {
        expect(packSlots(Uint16Array.of(7, 7, 7, 0, 0, 7))).toHaveLength(3);
        // 98304 blocks of one slot, at most 65536 to a word.
        expect(packSlots(new Uint16Array(VOLUME))).toHaveLength(2);
    });

    it('are refused when they do not add up to the blocks there are', () => {
        const runs = packSlots(terrainSlots());

        expect(unpackSlots(runs, VOLUME + 1)).toBeUndefined();
        expect(unpackSlots(runs, VOLUME - 1)).toBeUndefined();
        expect(unpackSlots(runs.subarray(1), VOLUME)).toBeUndefined();
    });
});

describe('a tile as bytes', () => {
    it('reads back whole, with its blocks in shared memory', () => {
        const { states: _, ...written } = tile();
        const { states, ...rest } = tileFromBytes(tileToBytes(tile()))!;

        expect(states).toBeInstanceOf(SharedArrayBuffer);
        expect(new Uint16Array(states)).toEqual(terrainSlots());
        // Strictly, because `toEqual` takes any two buffers for equal.
        expect(rest).toStrictEqual(written);
    });

    it('takes less than a tenth of its blocks', () => {
        expect(tileToBytes(tile()).byteLength).toBeLessThan((VOLUME * Uint16Array.BYTES_PER_ELEMENT) / 10);
    });

    it('writes the same bytes from shared memory as from ordinary memory', () => {
        const shared = new Uint16Array(new SharedArrayBuffer(VOLUME * Uint16Array.BYTES_PER_ELEMENT));
        shared.set(terrainSlots());

        expect(tileToBytes({ ...tile(), states: shared.buffer })).toEqual(tileToBytes(tile()));
    });

    it('is refused when it is not a tile', () => {
        const other = { ...tile(), palette: [] };

        expect(tileFromBytes(tileToBytes(other))).toBeUndefined();
        expect(tileFromBytes(tileToBytes({ ...tile(), height: HEIGHT - 16 }))).toBeUndefined();
    });
});
