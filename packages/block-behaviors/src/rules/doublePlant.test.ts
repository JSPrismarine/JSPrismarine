import { describe, expect, it } from 'vitest';

import { bedFamily } from '../families/furniture';
import { floraFamily } from '../families/plants';
import { bindFamily } from '../harness';
import { AIR } from '../identifiers';

describe('a creative break of a two-block block', () => {
    it("takes a tall plant's lower half along when its upper half breaks, and leaves it in survival", () => {
        const run = (preventsDrops: boolean) => {
            const harness = bindFamily(floraFamily, 'minecraft:sunflower');
            harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:sunflower', { upper_block_bit: false });
            harness.dimension.set({ x: 0, y: 1, z: 0 }, 'minecraft:sunflower', { upper_block_bit: true });
            harness.breakBlock({ x: 0, y: 1, z: 0 }, { preventsDrops });
            return harness.dimension.identifierAt({ x: 0, y: 0, z: 0 });
        };
        expect(run(true)).toBe(AIR);
        expect(run(false)).toBe('minecraft:sunflower');
    });

    it("takes a bed's head along when its foot breaks", () => {
        const harness = bindFamily(bedFamily, 'minecraft:bed');
        // Java's foot facing north has its head to the north, which Bedrock spells direction 2.
        harness.dimension.set({ x: 0, y: 0, z: 0 }, 'minecraft:bed', { direction: 2, head_piece_bit: false });
        harness.dimension.set({ x: 0, y: 0, z: -1 }, 'minecraft:bed', { direction: 2, head_piece_bit: true });

        harness.breakBlock({ x: 0, y: 0, z: 0 }, { preventsDrops: true });

        expect(harness.dimension.identifierAt({ x: 0, y: 0, z: -1 })).toBe(AIR);
    });
});
