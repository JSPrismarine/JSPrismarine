import type { BlockState, HeightmapType } from '@jsprismarine/features';
import { describe, expect, it } from 'vitest';

import { BlockTable, HEIGHTMAP_TESTS } from './BlockTable';
import { createJavaBlockOracle } from './javaBlockOracle';

const oracle = createJavaBlockOracle(new Map([['minecraft:leaves', { values: ['minecraft:oak_leaves'] }]]));
const state = (name: string, properties: BlockState['properties'] = {}): BlockState => ({ name, properties });

describe('BlockTable', () => {
    it('gives a state one number, however its properties are ordered and whoever asks', () => {
        const table = new BlockTable(oracle);
        const log = table.numberOf(state('minecraft:oak_log', { axis: 'y' }));
        const stairs = table.numberOf(state('minecraft:oak_stairs', { half: 'top', facing: 'east' }));

        expect(table.numberOf(state('minecraft:oak_log', { axis: 'y' }))).toBe(log);
        expect(table.numberOfBlock({ java: state('minecraft:oak_log', { axis: 'y' }) })).toBe(log);
        expect(table.numberOf(state('minecraft:oak_log', { axis: 'x' }))).not.toBe(log);
        expect(table.numberOf(state('minecraft:oak_stairs', { facing: 'east', half: 'top' }))).toBe(stairs);
        expect(table.stateOf(log)).toEqual(state('minecraft:oak_log', { axis: 'y' }));
    });

    it('keeps air at 0 and tells it from the other two airs', () => {
        const table = new BlockTable(oracle);
        const caveAir = table.numberOf(state('minecraft:cave_air'));

        expect(table.numberOf(state('minecraft:air'))).toBe(0);
        expect(table.numberOfBlock({ java: state('minecraft:air') })).toBe(0);
        expect(caveAir).not.toBe(0);
        expect([table.isAir(0), table.isAir(caveAir), table.isAir(table.numberOf(state('minecraft:stone')))]).toEqual([
            true,
            true,
            false
        ]);
    });

    it('keeps a Bedrock state apart from the Java state it stands for, and reads it back as Java', () => {
        const table = new BlockTable(oracle);
        const java = table.numberOf(state('minecraft:bone_block', { axis: 'y' }));
        const placed = { name: 'minecraft:bone_block', states: { pillar_axis: 'y', deprecated: 0 } };
        const bedrock = table.numberOfBedrock(placed);

        expect(bedrock).not.toBe(java);
        expect(table.numberOfBedrock({ ...placed, states: { deprecated: 0, pillar_axis: 'y' } })).toBe(bedrock);
        expect(table.numberOfBlock({ java: table.stateOf(java), bedrock: placed })).toBe(bedrock);
        expect(table.stateOf(bedrock)).toEqual(table.stateOf(java));
        expect(table.blocks[bedrock]?.bedrock).toBe(placed);
        // A block only Bedrock has keeps its own name.
        const own = table.numberOfBedrock({ name: 'example:only_here', states: {} });
        expect(table.stateOf(own)).toEqual(state('example:only_here'));
    });

    it('answers each heightmap as the oracle would, asking once a block', () => {
        const asked: string[] = [];
        const table = new BlockTable({
            ...oracle,
            isSolid: ({ name }) => {
                asked.push(name);
                return name === 'minecraft:stone' || name === 'minecraft:oak_leaves';
            }
        });
        const names = ['minecraft:stone', 'minecraft:water', 'minecraft:oak_leaves', 'minecraft:short_grass'];
        const counted = (type: HeightmapType) =>
            names.filter((name) => table.matches(HEIGHTMAP_TESTS[type], table.numberOf(state(name))));

        for (let repeat = 0; repeat < 3; repeat++) {
            expect(counted('OCEAN_FLOOR')).toEqual(['minecraft:stone', 'minecraft:oak_leaves']);
            expect(counted('OCEAN_FLOOR_WG')).toEqual(['minecraft:stone', 'minecraft:oak_leaves']);
        }
        expect(asked).toEqual(names);

        expect(counted('WORLD_SURFACE')).toEqual(names);
        expect(counted('MOTION_BLOCKING')).toEqual(['minecraft:stone', 'minecraft:water', 'minecraft:oak_leaves']);
        expect(counted('MOTION_BLOCKING_NO_LEAVES')).toEqual(['minecraft:stone', 'minecraft:water']);
    });

    it('gives the same number again after it stops remembering a state object', () => {
        const table = new BlockTable(oracle);
        const first = state('minecraft:oak_log', { axis: 'y' });
        const number = table.numberOf(first);
        // Every tree log is a state object of its own, more of them than the table remembers.
        for (let index = 0; index < 5000; index++) table.numberOf(state('minecraft:oak_log', { axis: 'y' }));

        expect(table.numberOf(first)).toBe(number);
        expect(table.blocks).toHaveLength(2);
    });
});
