import { describe, expect, it } from 'vitest';

import { javaGameRuleOf } from './javaGameRules';

describe('javaGameRuleOf', () => {
    it('reads a boolean rule from true or false', () => {
        expect(javaGameRuleOf('minecraft:keep_inventory', 'true')).toEqual({
            rule: 'minecraft:keep_inventory',
            value: true
        });
        expect(javaGameRuleOf('minecraft:keep_inventory', 'false')).toEqual({
            rule: 'minecraft:keep_inventory',
            value: false
        });
        expect(javaGameRuleOf('minecraft:keep_inventory', '1')).toBeUndefined();
    });

    it('reads an integer rule from a whole number no lower than its minimum', () => {
        expect(javaGameRuleOf('minecraft:random_tick_speed', '12')).toEqual({
            rule: 'minecraft:random_tick_speed',
            value: 12
        });
        expect(javaGameRuleOf('minecraft:random_tick_speed', '1.5')).toBeUndefined();
        expect(javaGameRuleOf('minecraft:random_tick_speed', '3 ')).toBeUndefined();
        expect(javaGameRuleOf('minecraft:max_command_forks', '0')).toBeUndefined();
    });

    it('reads nothing for a rule the registry lacks', () => {
        expect(javaGameRuleOf('minecraft:no_such_rule', 'true')).toBeUndefined();
    });
});
