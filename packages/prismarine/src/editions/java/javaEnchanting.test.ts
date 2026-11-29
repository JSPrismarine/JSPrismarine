import { CONFIGURATION } from '@jsprismarine/protocol/java/versions/newest';
import { describe, expect, it } from 'vitest';

import { javaEnchantPropertiesOf } from './javaEnchanting';

/** The network id a Java client knows an enchantment by. */
const idOf = (name: string): number =>
    CONFIGURATION.registries.find(({ registry }) => registry === 'minecraft:enchantment')!.entries.indexOf(name);

describe('javaEnchantPropertiesOf', () => {
    it("gives each row's cost, the seed, each row's hint and its level, in the menu's order", () => {
        const properties = javaEnchantPropertiesOf(
            [
                { cost: 3, clue: { enchantment: 'minecraft:efficiency', level: 1 }, picks: [] },
                { cost: 0, picks: [] },
                { cost: 30, clue: { enchantment: 'minecraft:unbreaking', level: 3 }, picks: [] }
            ],
            0x12345
        );

        expect(properties.map(({ value }) => value)).toEqual([
            3,
            0,
            30,
            0x2345,
            idOf('minecraft:efficiency'),
            -1,
            idOf('minecraft:unbreaking'),
            1,
            -1,
            3
        ]);
        expect(properties.map(({ property }) => property)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });

    it('clears every row when there are none, as the menu starts', () => {
        expect(javaEnchantPropertiesOf([], -1).map(({ value }) => value)).toEqual([
            0, 0, 0, -1, -1, -1, -1, -1, -1, -1
        ]);
    });
});
