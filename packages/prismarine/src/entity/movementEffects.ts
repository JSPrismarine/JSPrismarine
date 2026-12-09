import type { AttributeModifier } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { Attribute, AttributeIds } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import type { StatusEffect } from './StatusEffect';

/** An `AttributeModifier` operation that scales the attribute's total, Java's `add_multiplied_total`. */
const MULTIPLY_TOTAL = 2;

/** An `AttributeModifier` operation that adds to the attribute's base, Java's `add_value`. */
const ADDITION = 0;

/** The operand an `AttributeModifier` applies to: the attribute's current value. */
const CURRENT_VALUE = 2;

/**
 * The modifier powder snow's cold puts on movement, Java's `minecraft:powder_snow`. Java names it
 * and a Bedrock modifier needs a UUID, so this one is the server's own: no capture of a Bedrock
 * Dedicated Server shows one for the cold.
 *
 * @javaSee LivingEntity.SPEED_MODIFIER_POWDER_SNOW_ID
 */
const POWDER_SNOW_MODIFIER = { id: '1eaf83ff-7207-4596-b37a-d7a07b3ec4ce', name: 'PowderSnow' } as const;

/** The effects that change movement, with the modifier each puts on it a level. */
const MOVEMENT_EFFECTS = [
    {
        effect: 'minecraft:speed',
        /**
         * Java's Speed modifier on `movement_speed`, 20 % more a level, under the id and name a
         * Bedrock server gives it.
         *
         * @javaSee MobEffects.SPEED
         * @bdsSee speed-and-slowness
         */
        perLevel: 0.2,
        id: '91aeaa56-376b-4498-935b-2f7f68070635',
        name: 'MovementSpeed'
    },
    {
        effect: 'minecraft:slowness',
        /**
         * Java's Slowness modifier on `movement_speed`, 15 % less a level, under the id and name a
         * Bedrock server gives it.
         *
         * @javaSee MobEffects.SLOWNESS
         * @bdsSee speed-and-slowness
         */
        perLevel: -0.15,
        id: '7107de5e-7ce8-4030-940e-514c1f160890',
        name: 'MovementSlowdown'
    }
] as const;

/**
 * The modifiers Speed and Slowness put on movement, Speed's first, for the effects an entity has.
 * Each amount is the 32-bit float a Bedrock server works it out in, a level's share as a float
 * times the level, so Slowness III is -0.45000001788 rather than the nearest float to -0.45.
 *
 * @param effects - The entity's effects.
 * @bdsSee speed-and-slowness
 */
export const movementModifiersOf = (effects: Iterable<Pick<StatusEffect, 'id' | 'amplifier'>>): AttributeModifier[] => {
    const held = new Map<string, number>();
    for (const { id, amplifier } of effects) held.set(id, amplifier);
    return MOVEMENT_EFFECTS.flatMap(({ effect, perLevel, id, name }) => {
        const amplifier = held.get(effect);
        if (amplifier === undefined) return [];
        return [
            {
                id,
                name,
                amount: Math.fround(Math.fround(perLevel) * (amplifier + 1)),
                operation: MULTIPLY_TOTAL,
                operand: CURRENT_VALUE,
                serializable: false
            }
        ];
    });
};

/**
 * A movement speed with powder snow's slowdown and Speed and Slowness applied, as Java's
 * attribute applies its modifiers: the slowdown, an `add_value` one, adds to the base, then each
 * effect's `add_multiplied_total` one scales the total, which never drops below zero. In doubles,
 * as Java's attributes are.
 *
 * @param base - The speed without the effects.
 * @param effects - The entity's effects.
 * @param frost - The powder snow modifier's amount, 0 or less; 0 for none.
 * @javaSee AttributeInstance.calculateValue
 * @javaSee MobEffects.SPEED
 * @javaSee MobEffects.SLOWNESS
 */
export const movementWithEffects = (
    base: number,
    effects: Iterable<Pick<StatusEffect, 'id' | 'amplifier'>>,
    frost = 0
): number => {
    const held = new Map<string, number>();
    for (const { id, amplifier } of effects) held.set(id, amplifier);
    let movement = base + frost;
    for (const { effect, perLevel } of MOVEMENT_EFFECTS) {
        const amplifier = held.get(effect);
        if (amplifier !== undefined) movement *= 1 + perLevel * (amplifier + 1);
    }
    return Math.max(0, movement);
};

/**
 * A player's `minecraft:movement` as its client is sent it: the value with powder snow's slowdown
 * and Speed and Slowness applied, and a modifier for each, as a Bedrock server sends the effects'.
 * The slowdown adds to the base before the effects scale it, as Java's `add_value` modifier does.
 * The base the server keeps is left as it is. Any other attribute, or movement with none of the
 * three, comes back as it is.
 *
 * @param attribute - The attribute the player holds.
 * @param effects - The player's effects.
 * @param frost - The powder snow modifier's amount, 0 or less; 0 for none.
 * @bdsSee speed-and-slowness
 */
export const shownWithEffects = (
    attribute: Attribute,
    effects: Iterable<Pick<StatusEffect, 'id' | 'amplifier'>>,
    frost = 0
): Attribute => {
    if (attribute.getName() !== AttributeIds.Movement) return attribute;
    const scaling = movementModifiersOf(effects);
    if (scaling.length === 0 && frost === 0) return attribute;
    const modifiers: AttributeModifier[] =
        frost === 0
            ? scaling
            : [
                  {
                      ...POWDER_SNOW_MODIFIER,
                      amount: Math.fround(frost),
                      operation: ADDITION,
                      operand: CURRENT_VALUE,
                      serializable: false
                  },
                  ...scaling
              ];
    // In 32-bit floats, rounding after each step, as a Bedrock server works the value out: in
    // doubles Speed II with Slowness III comes out a float above the 0.07699999 it sends.
    const value = scaling.reduce(
        (movement, { amount }) => Math.fround(movement * Math.fround(1 + amount)),
        Math.fround(attribute.getValue() + frost)
    );
    return new Attribute({
        name: attribute.getName(),
        min: attribute.getMin(),
        max: attribute.getMax(),
        def: attribute.getDefault(),
        value: Math.max(0, value),
        modifiers
    });
};

/** Whether an effect changes movement, so a change to it changes the movement a client is sent. */
export const changesMovement = (effect: string): boolean => MOVEMENT_EFFECTS.some((entry) => entry.effect === effect);
