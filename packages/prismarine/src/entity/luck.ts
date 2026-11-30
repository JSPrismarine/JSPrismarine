/**
 * A player's luck, which loot tables read to scale each entry's `quality` into its weight.
 */

/** The effects that move luck: Luck adds one a level, Bad Luck takes one a level. */
const LUCK_PER_LEVEL: Readonly<Record<string, number>> = {
    'minecraft:luck': 1,
    'minecraft:unluck': -1
};

/**
 * A player's luck: Java's `luck` attribute, which is 0 until Luck or Bad Luck moves it by its
 * `add_value` modifier of one a level.
 *
 * @param effects - The player's active effects.
 * @javaSee Player.getLuck
 * @javaSee MobEffects.LUCK
 */
export const luckOf = (effects: Iterable<{ readonly id: string; readonly amplifier: number }>): number => {
    let luck = 0;
    for (const effect of effects) luck += (LUCK_PER_LEVEL[effect.id] ?? 0) * (effect.amplifier + 1);
    return luck;
};
