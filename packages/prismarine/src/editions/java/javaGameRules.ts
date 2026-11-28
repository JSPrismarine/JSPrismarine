/**
 * A game rule as a Java client's game rules screen writes it: the rule's `minecraft:game_rule` id
 * and its value as text.
 */
import { gameRule } from '@jsprismarine/commands/gamerules';

import type { ShownGameRule } from '../../content/world/gameRules';

/** A whole number as vanilla's integer argument reads it. */
const INTEGER = /^-?\d+$/;

/**
 * The rule a screen's entry sets, read as the rule's type.
 * @param id - The rule's id.
 * @param text - Its value: `true` or `false`, or a whole number no lower than the rule's minimum.
 * @returns The rule and value, or undefined for a rule the registry lacks or a value its type
 *   does not read.
 * @javaSee GameRule.deserialize
 */
export const javaGameRuleOf = (id: string, text: string): ShownGameRule | undefined => {
    const rule = gameRule(id);
    if (rule === undefined) return undefined;
    if (rule.type === 'boolean') {
        return text === 'true' || text === 'false' ? { rule: rule.name, value: text === 'true' } : undefined;
    }
    if (!INTEGER.test(text)) return undefined;
    const value = Number(text);
    if (!Number.isSafeInteger(value) || value > 2_147_483_647 || value < (rule.min ?? -2_147_483_648)) return undefined;
    return { rule: rule.name, value };
};
