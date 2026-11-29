import { describe, expect, it } from 'vitest';

import type { EntityDefinition } from '@jsprismarine/entities';

import { stub } from '../../testing/stub.test.helper';
import { villagerViewOf } from './villagerProfession';

/** A villager definition with two jobs and a desert outfit, as the Bedrock pack lays them out. */
const definition = stub<EntityDefinition>({
    componentGroups: new Map([
        ['unskilled', new Map([['minecraft:variant', { value: 0 }]])],
        ['librarian', new Map([['minecraft:variant', { value: 5 }]])],
        ['desert_villager', new Map([['minecraft:mark_variant', { value: 1 }]])],
        ['villager_skin_2', new Map([['minecraft:skin_id', { value: 2 }]])]
    ])
});

describe('villagerViewOf', () => {
    it("reads a villager's type from its biome group, its profession from its job group and its level from its tier", () => {
        expect(villagerViewOf(definition, ['librarian', 'desert_villager', 'villager_skin_2'], 2)).toEqual({
            type: 'minecraft:desert',
            profession: 'minecraft:librarian',
            level: 3
        });
    });

    it('shows an unemployed plains novice when no group or tier says otherwise', () => {
        expect(villagerViewOf(definition, ['unskilled'], undefined)).toEqual({
            type: 'minecraft:plains',
            profession: 'minecraft:none',
            level: 1
        });
    });

    it('shows nothing for an entity whose definition has no jobs', () => {
        const pig = stub<EntityDefinition>({ componentGroups: new Map() });
        expect(villagerViewOf(pig, [], undefined)).toBeUndefined();
    });
});
