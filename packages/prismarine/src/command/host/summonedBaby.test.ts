import { EntityTypes } from '@jsprismarine/entities';
import type { EntityType } from '@jsprismarine/entities';
import { byteTag, compoundTag, intTag } from '@jsprismarine/nbt/tag';
import { describe, expect, it } from 'vitest';

import { BORN_EVENT, summonedBabyOf } from './summonedBaby';

/** A type the pack can give a baby form, through its `minecraft:entity_born` event. */
const bornType = (identifier: string): EntityType => {
    const types = new EntityTypes();
    types.load([
        {
            data: {
                format_version: '1.26.70',
                'minecraft:entity': {
                    description: { identifier, is_spawnable: true, is_summonable: true },
                    components: {},
                    events: { [BORN_EVENT]: {} }
                }
            },
            pack: 'test',
            path: 'entities/test.json'
        }
    ]);
    const type = types.registry.get(identifier);
    if (type === undefined) throw new Error(`the test pack declares no ${identifier}`);
    return type;
};

const IS_BABY = compoundTag([['IsBaby', byteTag(1)]]);
const AGE = compoundTag([['Age', intTag(-6000)]]);

describe('summonedBabyOf', () => {
    it('makes a frostbite a baby from IsBaby alone, as Java 26.4 reads it through Zombie', () => {
        const frostbite = bornType('minecraft:frostbite');

        expect(summonedBabyOf(frostbite, IS_BABY)).toBe('never');
        expect(summonedBabyOf(frostbite, AGE)).toBeUndefined();
    });

    it('makes an ageable mob a baby from Age alone', () => {
        const cow = bornType('minecraft:cow');

        expect(summonedBabyOf(cow, AGE)).toBe(6000);
        expect(summonedBabyOf(cow, IS_BABY)).toBeUndefined();
    });
});
