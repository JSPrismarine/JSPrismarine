import { describe, expect, it } from 'vitest';

import type { BlockLightView } from './BlockLightView';
import type { ChunkLightColumns } from './firstLight';
import { firstLightOf, firstLightOfColumns } from './firstLight';
import type { ChunkLight } from './LightEngine';

/** The kinds of block a test chunk is built of, as what each gives off and takes away. */
const KINDS = {
    air: [0, 0],
    stone: [0, 15],
    glass: [0, 0],
    leaves: [0, 1],
    water: [0, 2],
    lava: [15, 0],
    glowstone: [15, 15],
    furnace: [13, 15],
    magma: [3, 15],
    // More than a level can hold, which a scan clamps.
    beacon: [20, 0]
} as const;
type Kind = keyof typeof KINDS;
const NAMES = ['air', 'stone', 'glass', 'leaves', 'water', 'lava', 'glowstone', 'furnace', 'magma', 'beacon'] as const;

interface Shape {
    readonly minY: number;
    readonly height: number;
    readonly hasSkyLight: boolean;
}
const SMALL: Shape = { minY: -16, height: 48, hasSkyLight: true };

/** A chunk of the kinds `kindAt` names, `offset` blocks over the floor. */
const chunkOf = (shape: Shape, kindAt: (x: number, offset: number, z: number) => Kind): ChunkLightColumns => {
    const { minY, height } = shape;
    const kinds = new Uint16Array(256 * height);
    const columnTops = new Int32Array(256).fill(minY - 1);
    const emittingSections = new Uint8Array(height / 16);
    for (let column = 0; column < 256; column++) {
        for (let offset = 0; offset < height; offset++) {
            const kind = kindAt(column >> 4, offset, column & 15);
            if (kind === 'air') continue;
            kinds[column * height + offset] = NAMES.indexOf(kind);
            columnTops[column] = minY + offset;
            if (KINDS[kind][0] > 0) emittingSections[offset >> 4] = 1;
        }
    }
    return {
        ...shape,
        kinds,
        columnTops,
        emission: Uint8Array.from(NAMES, (name) => KINDS[name][0]),
        dampening: Uint8Array.from(NAMES, (name) => KINDS[name][1]),
        emittingSections
    };
};

/** What the engine finds in the same chunk, block by block, with no neighbor loaded. */
const scanned = (blocks: ChunkLightColumns): ChunkLight => {
    const { minY, height, hasSkyLight, kinds, emission, dampening } = blocks;
    const view: BlockLightView = {
        minY,
        maxY: minY + height,
        hasSkyLight,
        blockAt: (x, y, z) => {
            if (x >> 4 !== 0 || z >> 4 !== 0) return undefined;
            const kind = kinds[(x * 16 + z) * height + (y - minY)]!;
            return { lightEmission: emission[kind]!, lightDampening: dampening[kind]! };
        }
    };
    return firstLightOf(view, 0, 0);
};

/** Mulberry32, so a failing run is reproducible from its seed. */
const randomFrom = (seed: number): (() => number) => {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
};

/** Uneven ground up to `relief` blocks tall with caves, overhangs and light sources throughout. */
const terrain = (seed: number, shape: Shape, relief: number): ChunkLightColumns => {
    const random = randomFrom(seed);
    const ground = Array.from({ length: 256 }, () => Math.floor(random() * relief));
    return chunkOf(shape, (x, offset, z) => {
        const roll = random();
        const top = ground[x * 16 + z]!;
        if (offset > top) return offset === top + 4 && roll < 0.2 ? 'leaves' : 'air';
        if (roll < 0.35) return 'air';
        if (roll < 0.36) return NAMES[1 + Math.floor(random() * (NAMES.length - 1))]!;
        if (roll < 0.42) return 'water';
        return roll < 0.5 ? 'glass' : 'stone';
    });
};

describe('firstLightOfColumns', () => {
    // The first test, since the queue keeps the room a chunk made it take.
    it('floods from more sources than its queue starts with room for', () => {
        // The lava sea of a Nether chunk, under a roof with a gap in it.
        const blocks = chunkOf({ minY: 0, height: 64, hasSkyLight: false }, (x, offset, z) => {
            if (offset < 36) return 'lava';
            return offset === 50 && (x + z) % 7 !== 0 ? 'stone' : 'air';
        });

        expect(firstLightOfColumns(blocks)).toEqual(scanned(blocks));
    });

    // Each shape after a taller or shorter one, so a chunk never sees what the last one left behind.
    it.each([
        ['a small overworld', 1, SMALL, 40],
        ['a tall overworld', 2, { minY: -64, height: 128, hasSkyLight: true }, 90],
        ['a dimension without a sky', 3, { minY: 0, height: 64, hasSkyLight: false }, 60],
        ['ground up to the ceiling', 4, SMALL, 48],
        ['low ground', 5, SMALL, 3]
    ])('gives the light a scan of the same blocks does, section order included: %s', (_, seed, shape, relief) => {
        const blocks = terrain(seed, shape, relief);

        expect(firstLightOfColumns(blocks)).toEqual(scanned(blocks));
    });

    it('lights an empty chunk with open sky and nothing stored', () => {
        const blocks = chunkOf(SMALL, () => 'air');

        expect(firstLightOfColumns(blocks)).toEqual({ heightmap: new Int32Array(256).fill(-16), block: [], sky: [] });
        expect(firstLightOfColumns(blocks)).toEqual(scanned(blocks));
    });

    it('lights a chunk of solid ground up to the dimension’s ceiling', () => {
        // A shaft in one corner and a pocket under the top block, so light has somewhere to go.
        const blocks = chunkOf(SMALL, (x, offset, z) => {
            if (x === 0 && z === 0) return offset > 5 ? 'air' : 'stone';
            return x === 1 && z === 0 && offset > 20 && offset < 30 ? 'air' : 'stone';
        });

        const light = firstLightOfColumns(blocks);

        expect(light.heightmap[17]).toBe(SMALL.minY + SMALL.height);
        expect(light).toEqual(scanned(blocks));
    });

    it('lists the section light goes down into before the one it goes up into in the same step', () => {
        // From the source, nine steps lead to the section below, one of them sideways, and nine to
        // the section above.
        const blocks = chunkOf({ ...SMALL, hasSkyLight: false }, (x, offset, z) => {
            if (z !== 0 || x > 1) return 'stone';
            if (x === 0) return offset === 23 ? 'lava' : offset > 23 || offset === 22 ? 'air' : 'stone';
            return offset <= 22 ? 'air' : 'stone';
        });

        const { block } = firstLightOfColumns(blocks);

        expect(block.map(({ y }) => y)).toEqual([0, -1, 1]);
        expect(block).toEqual(scanned(blocks).block);
    });

    it('lists the section of a taller column’s top before one a later column lights', () => {
        // The first column's open cells reach the leaves on top of the column east of it. The leaves
        // near the floor are lit from above by the column after the first.
        const blocks = chunkOf(SMALL, (x, offset, z) => {
            const top = x === 1 && z === 0 ? 32 : x === 0 && z === 1 ? 5 : 9;
            if (offset > top) return 'air';
            return offset === top && top !== 9 ? 'leaves' : 'stone';
        });

        const { sky } = firstLightOfColumns(blocks);

        expect(sky.map(({ y }) => y)).toEqual([1, -1]);
        expect(sky).toEqual(scanned(blocks).sky);
    });
});
