import { describe, expect, it } from 'vitest';

import { buildServerContent } from '../content/ServerContent';
import { fixtureContentOptions } from '../content/testing';
import { javaPickedItemOf, pickedItemOf } from './blockItems';

describe('javaPickedItemOf', () => {
    it('gives most blocks their own item, and a wall-mounted one the standing one', () => {
        expect(
            ['minecraft:stone', 'minecraft:cobblestone_wall', 'minecraft:wall_torch', 'minecraft:oak_wall_sign'].map(
                (block) => javaPickedItemOf(block)
            )
        ).toEqual(['minecraft:stone', 'minecraft:cobblestone_wall', 'minecraft:torch', 'minecraft:oak_sign']);
    });

    it('gives a crop its seed, a potted plant the plant and a vine body its head', () => {
        expect(
            [
                'minecraft:wheat',
                'minecraft:attached_pumpkin_stem',
                'minecraft:potted_poppy',
                'minecraft:potted_azalea_bush',
                'minecraft:kelp_plant',
                'minecraft:cave_vines_plant',
                'minecraft:white_candle_cake',
                'minecraft:water_cauldron'
            ].map((block) => javaPickedItemOf(block))
        ).toEqual([
            'minecraft:wheat_seeds',
            'minecraft:pumpkin_seeds',
            'minecraft:poppy',
            'minecraft:azalea',
            'minecraft:kelp',
            'minecraft:glow_berries',
            'minecraft:cake',
            'minecraft:cauldron'
        ]);
    });

    it('gives a piston head the piston its type names, and air, fire and water nothing', () => {
        expect([
            javaPickedItemOf('minecraft:piston_head', { type: 'sticky' }),
            javaPickedItemOf('minecraft:piston_head', { type: 'normal' }),
            javaPickedItemOf('minecraft:air'),
            javaPickedItemOf('minecraft:fire'),
            javaPickedItemOf('minecraft:water')
        ]).toEqual(['minecraft:sticky_piston', 'minecraft:piston', undefined, undefined, undefined]);
    });
});

describe('pickedItemOf', () => {
    const content = buildServerContent(fixtureContentOptions());

    it('builds one of the Bedrock item a Bedrock block is picked as', () => {
        const stone = pickedItemOf(content, { name: 'minecraft:stone', states: {} });
        const crop = pickedItemOf(content, { name: 'minecraft:wheat', states: { growth: 3 } });

        expect([stone?.getName(), stone?.getAmount(), crop?.getName()]).toEqual([
            'minecraft:stone',
            1,
            'minecraft:wheat_seeds'
        ]);
        expect(pickedItemOf(content, { name: 'minecraft:air', states: {} })).toBeUndefined();
    });
});
