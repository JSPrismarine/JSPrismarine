/**
 * Launchers and throwables.
 *
 * The bow and the crossbow charge; the ten throwables go straight out. The
 * fishing rod is here too, because a cast hook is a projectile with a line on
 * it.
 *
 * A release is reported through `onCompleteUse`. The hook table has no
 * release hook and neither does Mojang's `ItemCustomComponent`, so the engine
 * calls `onCompleteUse` when a held use ends for any reason and
 * `useDuration` carries how long it was held. That number is the bow's whole
 * power curve.
 */
import type { BlockFace, ItemHooks, ItemStack } from '@jsprismarine/items';
import { chargedProjectiles } from '@jsprismarine/items';

import type { ItemBehaviorSpec } from '../behavior';
import { canPerform, consumeOne, onCooldown, spendItemDurability, withCooldown } from '../behavior';
import { enchantmentLevel, float } from '../formulas';
import type { ItemSource } from '../world';

/**
 * What each throwable launches and how hard, from Java's own item classes.
 *
 * The keys are Bedrock identifiers, because that is what an item type is
 * registered under; `registry.test.ts` checks every one of them against the
 * table, since a Java rename such as `map` to `empty_map` would otherwise go
 * unnoticed.
 */
export const THROWN_PROJECTILES: Readonly<
    Record<string, { readonly entity: string; readonly power: number; readonly pitchOffset?: number }>
> = {
    'minecraft:snowball': { entity: 'minecraft:snowball', power: 1.5 },
    'minecraft:ice_ball': { entity: 'minecraft:ice_ball', power: 1.5 },
    'minecraft:egg': { entity: 'minecraft:egg', power: 1.5 },
    'minecraft:blue_egg': { entity: 'minecraft:egg', power: 1.5 },
    'minecraft:brown_egg': { entity: 'minecraft:egg', power: 1.5 },
    'minecraft:ender_pearl': { entity: 'minecraft:ender_pearl', power: 1.5 },
    'minecraft:experience_bottle': { entity: 'minecraft:experience_bottle', power: 0.7, pitchOffset: -20 },
    'minecraft:splash_potion': { entity: 'minecraft:splash_potion', power: 0.5, pitchOffset: -20 },
    'minecraft:lingering_potion': { entity: 'minecraft:lingering_potion', power: 0.5, pitchOffset: -20 },
    'minecraft:wind_charge': { entity: 'minecraft:wind_charge', power: 1.5 }
};

/** The inaccuracy Java gives a hand-thrown projectile. */
const THROW_INACCURACY = 1;

/**
 * The bow's power curve, which is `BowItem.getPowerForTime`:
 *
 * ```java
 * float pow = timeHeld / 20.0F;
 * pow = (pow * pow + pow * 2.0F) / 3.0F;
 * if (pow > 1.0F) pow = 1.0F;
 * ```
 *
 * A full draw is 20 ticks and gives 1; below 0.1 the shot does not happen at
 * all, and exactly 1 is what makes an arrow critical.
 */
export const bowPowerForTime = (ticksHeld: number): number => {
    const seconds = float(ticksHeld / 20);
    const power = float(float(float(seconds * seconds) + float(seconds * 2)) / 3);
    return power > 1 ? 1 : power;
};

/** The smallest draw that shoots anything, from `BowItem.releaseUsing`. */
export const BOW_MINIMUM_POWER = 0.1;

/** `BowItem.releaseUsing` multiplies the power by three to get the launch speed. */
export const BOW_LAUNCH_SCALE = 3;

/** Throwing: nine items, each a launch and one off the stack. */
export const throwableBehavior: ItemBehaviorSpec = {
    name: 'vanilla:throwable',
    hooks: ['onUse'],
    create: (context) => {
        const thrown = THROWN_PROJECTILES[context.identifier];
        if (thrown === undefined) return {};

        const onUse: ItemHooks['onUse'] = ({ itemStack, source }) => {
            if (onCooldown(context.world, itemStack, source)) return undefined;
            if (!canPerform(context.world, 'launch-projectile')) return {};

            const state = context.world.stateOf(source);
            context.world.perform({
                kind: 'launch-projectile',
                identifier: thrown.entity,
                source,
                power: thrown.power,
                inaccuracy: THROW_INACCURACY,
                ...(thrown.pitchOffset === undefined ? {} : { pitchOffset: thrown.pitchOffset }),
                ...(itemStack.has('minecraft:potion_contents')
                    ? { data: { 'minecraft:potion_contents': itemStack.get('minecraft:potion_contents') } }
                    : {})
            });
            context.world.perform({
                kind: 'play-sound',
                sound: 'minecraft:entity.snowball.throw',
                position: state.position
            });

            return withCooldown(context.world, itemStack, source, {
                stack: consumeOne(itemStack, state.creative)
            });
        };

        return { onUse };
    }
};

/** What a bow fires, Java's `#minecraft:arrows`. */
const BOW_AMMO: readonly string[] = ['minecraft:arrow', 'minecraft:spectral_arrow', 'minecraft:tipped_arrow'];

/**
 * The bow: hold to draw, release to shoot, Infinity keeps the arrow.
 *
 * @javaSee BowItem.use
 * @javaSee BowItem.releaseUsing
 */
export const bowBehavior: ItemBehaviorSpec = {
    name: 'vanilla:bow',
    hooks: ['onUse', 'onCompleteUse'],
    create: (context) => {
        // Java's `BowItem.use` draws only with ammo to shoot, or for a creative player; asking
        // for ammo it keeps finds it without spending it.
        const onUse: ItemHooks['onUse'] = ({ source }) =>
            context.world.takeAmmo === undefined || context.world.takeAmmo(source, BOW_AMMO, () => true) !== undefined
                ? {}
                : undefined;

        const onCompleteUse: ItemHooks['onCompleteUse'] = ({ itemStack, source, useDuration }) => {
            const power = bowPowerForTime(useDuration);
            if (power < BOW_MINIMUM_POWER) return undefined;

            const state = context.world.stateOf(source);
            // Java's `BowItem.releaseUsing` shoots only with ammo, and its `useAmmo` keeps the
            // arrow for a creative shooter and for Infinity on a plain arrow.
            const infinite = enchantmentLevel(itemStack, 'minecraft:infinity') > 0;
            if (context.world.takeAmmo !== undefined) {
                const ammo = context.world.takeAmmo(
                    source,
                    BOW_AMMO,
                    (identifier) => state.creative || (infinite && identifier === 'minecraft:arrow')
                );
                if (ammo === undefined) return undefined;
            }
            context.world.perform({
                kind: 'launch-projectile',
                identifier: 'minecraft:arrow',
                source,
                power: power * BOW_LAUNCH_SCALE,
                inaccuracy: 1,
                data: {
                    critical: power === 1,
                    power: enchantmentLevel(itemStack, 'minecraft:power'),
                    punch: enchantmentLevel(itemStack, 'minecraft:punch'),
                    flame: enchantmentLevel(itemStack, 'minecraft:flame') > 0
                }
            });
            context.world.perform({
                kind: 'play-sound',
                sound: 'minecraft:entity.arrow.shoot',
                position: state.position
            });

            return { stack: spendItemDurability(context.world, itemStack, source, 1) };
        };

        return { onUse, onCompleteUse };
    }
};

/** How long a crossbow takes to charge, before Quick Charge, in ticks. */
export const CROSSBOW_CHARGE_TICKS = 25;

/** How much each Quick Charge level takes off the charge, in ticks. */
export const QUICK_CHARGE_TICKS_PER_LEVEL = 5;

/** The charge a crossbow needs with its enchantments applied, floored at zero. */
export const crossbowChargeTicks = (stack: ItemStack): number =>
    Math.max(
        0,
        CROSSBOW_CHARGE_TICKS - QUICK_CHARGE_TICKS_PER_LEVEL * enchantmentLevel(stack, 'minecraft:quick_charge')
    );

/** What the crossbow holds, which decides what a use does: each loaded stack and its components. */
const chargedWith = (
    stack: ItemStack
): readonly { readonly id: string; readonly components?: Readonly<Record<string, unknown>> }[] =>
    stack.params(chargedProjectiles) ?? [];

/**
 * The crossbow: a use charges it, and a use while charged fires it.
 *
 * The loaded projectile lives in `minecraft:charged_projectiles`, which is
 * the one component that makes the crossbow's two-step use expressible as
 * data rather than as a second item.
 *
 * @javaSee CrossbowItem.use
 */
export const crossbowBehavior: ItemBehaviorSpec = {
    name: 'vanilla:crossbow',
    hooks: ['onUse', 'onCompleteUse'],
    create: (context) => {
        const onUse: ItemHooks['onUse'] = ({ itemStack, source }) => {
            const loaded = chargedWith(itemStack);
            // Java's `CrossbowItem.use` starts charging only with ammo to load, as the bow does.
            if (loaded.length === 0)
                return context.world.takeAmmo === undefined ||
                    context.world.takeAmmo(source, BOW_AMMO, () => true, ['minecraft:firework_rocket']) !== undefined
                    ? {}
                    : undefined;
            if (!canPerform(context.world, 'launch-projectile')) return {};

            const state = context.world.stateOf(source);
            const multishot = enchantmentLevel(itemStack, 'minecraft:multishot') > 0;
            for (const [index, projectile] of loaded.entries()) {
                // A rocket flies and bursts by the stack it was loaded as, and a plain one by its
                // type's own `minecraft:fireworks`, as a rocket used by hand does.
                const fireworks =
                    projectile.id === 'minecraft:firework_rocket'
                        ? (projectile.components?.['minecraft:fireworks'] ??
                          context.items.create(projectile.id)?.get('minecraft:fireworks'))
                        : undefined;
                const shots = multishot ? [-10, 0, 10] : [0];
                for (const spread of shots) {
                    context.world.perform({
                        kind: 'launch-projectile',
                        identifier:
                            projectile.id === 'minecraft:firework_rocket'
                                ? 'minecraft:firework_rocket'
                                : 'minecraft:arrow',
                        source,
                        power: projectile.id === 'minecraft:firework_rocket' ? 1.6 : 3.15,
                        inaccuracy: Math.abs(spread),
                        data: {
                            piercing: enchantmentLevel(itemStack, 'minecraft:piercing'),
                            slot: index,
                            ...(fireworks === undefined ? {} : { 'minecraft:fireworks': fireworks })
                        }
                    });
                }
            }
            context.world.perform({
                kind: 'play-sound',
                sound: 'minecraft:item.crossbow.shoot',
                position: state.position
            });

            const fired = spendItemDurability(context.world, itemStack, source, 1);
            fired.set('minecraft:charged_projectiles', []);
            return { stack: fired };
        };

        const onCompleteUse: ItemHooks['onCompleteUse'] = ({ itemStack, source, useDuration }) => {
            if (chargedWith(itemStack).length > 0) return undefined;
            if (useDuration < crossbowChargeTicks(itemStack)) return undefined;

            // Java's `CrossbowItem.tryLoadProjectiles` loads what `Player.getProjectile` finds, a
            // firework rocket only from a hand, and takes it unless the loader is creative.
            const creative = context.world.stateOf(source).creative;
            const ammo =
                context.world.takeAmmo === undefined
                    ? { id: 'minecraft:arrow' }
                    : context.world.takeAmmo(source, BOW_AMMO, () => creative, ['minecraft:firework_rocket']);
            if (ammo === undefined) return undefined;
            const loaded = itemStack.copy();
            loaded.set('minecraft:charged_projectiles', [{ ...ammo, count: 1 }]);
            context.world.perform({
                kind: 'play-sound',
                sound: 'minecraft:item.crossbow.loading_end',
                position: context.world.stateOf(source).position
            });
            return { stack: loaded };
        };

        return { onUse, onCompleteUse };
    }
};

/** How far off the face it was used on a rocket starts, Java's `0.15` along the face. */
const ROCKET_FACE_OFFSET = 0.15;

/** The step one block toward each face. */
const FACE_STEPS: Readonly<Record<BlockFace, { readonly x: number; readonly y: number; readonly z: number }>> = {
    down: { x: 0, y: -1, z: 0 },
    up: { x: 0, y: 1, z: 0 },
    north: { x: 0, y: 0, z: -1 },
    south: { x: 0, y: 0, z: 1 },
    west: { x: -1, y: 0, z: 0 },
    east: { x: 1, y: 0, z: 0 }
};

/**
 * A firework rocket: set off from a block, or used in the air to boost a glide.
 *
 * Java's `FireworkRocketItem` takes a use on a block only from a player who is not gliding, and
 * a use in the air only from one who is; either other use does nothing. The boost is the rocket
 * riding along with the glider rather than a second rule.
 *
 * @javaSee FireworkRocketItem.use
 * @javaSee FireworkRocketItem.useOn
 */
export const fireworkRocketBehavior: ItemBehaviorSpec = {
    name: 'vanilla:firework_rocket',
    hooks: ['onUse', 'onUseOn'],
    create: (context) => {
        if (!('minecraft:fireworks' in context.components)) return {};

        const launch = (
            itemStack: ItemStack,
            source: ItemSource,
            position: { readonly x: number; readonly y: number; readonly z: number },
            attached: boolean
        ) => {
            if (!canPerform(context.world, 'launch-firework')) return {};
            context.world.perform({
                kind: 'launch-firework',
                source,
                position,
                fireworks: itemStack.get('minecraft:fireworks'),
                attached
            });
            return { stack: consumeOne(itemStack, context.world.stateOf(source).creative) };
        };

        const onUse: ItemHooks['onUse'] = ({ itemStack, source }) => {
            const state = context.world.stateOf(source);
            return state.gliding ? launch(itemStack, source, state.position, true) : undefined;
        };

        const onUseOn: ItemHooks['onUseOn'] = ({ itemStack, source, faceLocation, block, blockFace }) => {
            if (context.world.stateOf(source).gliding) return undefined;
            const step = FACE_STEPS[blockFace];
            return launch(
                itemStack,
                source,
                {
                    x: block.position.x + faceLocation.x + step.x * ROCKET_FACE_OFFSET,
                    y: block.position.y + faceLocation.y + step.y * ROCKET_FACE_OFFSET,
                    z: block.position.z + faceLocation.z + step.z * ROCKET_FACE_OFFSET
                },
                false
            );
        };

        return { onUse, onUseOn };
    }
};

/** The fishing rod: a use casts the hook, and a use while cast reels it in. */
export const fishingRodBehavior: ItemBehaviorSpec = {
    name: 'vanilla:fishing_rod',
    hooks: ['onUse'],
    create: (context) => {
        const onUse: ItemHooks['onUse'] = ({ itemStack, source }) => {
            if (!canPerform(context.world, 'fishing')) return {};

            // A cast rod is one the engine tracks; the behavior reads the
            // state back as a cooldown group so it needs no second component.
            const cast = !onCooldown(context.world, itemStack, source);
            context.world.perform({ kind: 'fishing', source, cast });
            context.world.perform({
                kind: 'play-sound',
                sound: cast ? 'minecraft:entity.fishing_bobber.throw' : 'minecraft:entity.fishing_bobber.retrieve',
                position: context.world.stateOf(source).position
            });
            return { stack: cast ? itemStack.copy() : spendItemDurability(context.world, itemStack, source, 1) };
        };

        return { onUse };
    }
};

/**
 * The durability one boost costs each steering item, Java's `FoodOnAStickItem` constructor
 * argument: 7 for the carrot on a stick, 1 for the warped fungus on a stick.
 */
const BOOST_DAMAGE: ReadonlyMap<string, number> = new Map([
    ['minecraft:carrot_on_a_stick', 7],
    ['minecraft:warped_fungus_on_a_stick', 1]
]);

/** What a steering item turns into once a boost wears it out, `FoodOnAStickItem.use`'s `hurtAndConvertOnBreak`. */
const WORN_OUT_STEERING_ITEM = 'minecraft:fishing_rod';

/**
 * The carrot on a stick and the warped fungus on a stick, which steer a mount. A use boosts the
 * mount the user rides and steers, as Java's `FoodOnAStickItem.use` does, and costs the item its
 * durability only when the boost took; a worn-out item becomes a fishing rod.
 */
export const steeringRodBehavior: ItemBehaviorSpec = {
    name: 'vanilla:steering_rod',
    hooks: ['onUse'],
    create: (context) => {
        const onUse: ItemHooks['onUse'] = ({ itemStack, source }) => {
            const identifier = itemStack.identifier;
            const damage = BOOST_DAMAGE.get(identifier);
            if (damage === undefined || context.world.boostMount?.(source, identifier) !== true) return undefined;
            const spent = spendItemDurability(context.world, itemStack, source, damage);
            if (!spent.empty) return { stack: spent };
            return { stack: context.items.create(WORN_OUT_STEERING_ITEM, 1) ?? spent };
        };

        return { onUse };
    }
};

/** Every behavior this file declares. */
export const PROJECTILE_BEHAVIORS: readonly ItemBehaviorSpec[] = [
    bowBehavior,
    crossbowBehavior,
    throwableBehavior,
    fireworkRocketBehavior,
    fishingRodBehavior,
    steeringRodBehavior
];
