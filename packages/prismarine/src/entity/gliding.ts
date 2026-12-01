/**
 * Who may glide on an elytra, transcribed from Java 26.3's `LivingEntity.canGlide` and
 * `Player.tryToStartFallFlying`.
 *
 * Any worn item can be a glider: what makes the elytra one is its `minecraft:glider` component,
 * worn in the slot its `minecraft:equippable` names. A glider one use from breaking no longer
 * holds anyone up, which is why an elytra at 1 durability leaves its wearer falling.
 */
import { isRecord } from '../utils/isRecord';
import type { MobEquipmentSlot } from './equipment';
import { MOB_EQUIPMENT_SLOTS } from './equipment';

/** What one worn stack says about gliding. */
export interface GliderStack {
    /** A data component as the stack carries it, or as its item type writes it. */
    rawComponent(name: string): unknown;
    /** The durability the stack has left. */
    getDurability(): number;
    /** The durability it starts with, or 0 for a stack that does not wear. */
    getMaxDurability(): number;
}

/** What gliding reads about the entity that would glide. */
export interface GlidingBody {
    readonly onGround: boolean;
    readonly riding: boolean;
    /** Whether Levitation is on it, which lifts it rather than letting it glide. */
    readonly levitating: boolean;
    /** What it wears or holds in a slot, or null for nothing. */
    equipment(slot: MobEquipmentSlot): GliderStack | null;
}

/**
 * Whether a stack holds its wearer up from a slot: a glider, worn where it is equipped, that its
 * next damage would not break.
 *
 * @javaSource LivingEntity.canGlideUsing
 */
export const glidesUsing = (stack: GliderStack, slot: MobEquipmentSlot): boolean => {
    if (stack.rawComponent('minecraft:glider') === undefined) return false;
    const equippable = stack.rawComponent('minecraft:equippable');
    if (!isRecord(equippable) || equippable['slot'] !== slot) return false;
    // `ItemStack.nextDamageWillBreak`: a damageable stack with one use left.
    return stack.getMaxDurability() <= 0 || stack.getDurability() > 1;
};

/**
 * Whether an entity may glide this tick: in the air, riding nothing, not levitating, and wearing
 * a glider that holds.
 *
 * @javaSource LivingEntity.canGlide
 */
export const canGlide = (body: GlidingBody): boolean => {
    if (body.onGround || body.riding || body.levitating) return false;
    return MOB_EQUIPMENT_SLOTS.some((slot) => {
        const stack = body.equipment(slot);
        return stack !== null && glidesUsing(stack, slot);
    });
};

/**
 * Whether a player may start gliding: one that may glide, out of water and lava. Java's
 * `tryToStartFallFlying` also refuses a player already gliding, which the caller sees for itself.
 *
 * @javaSource Player.tryToStartFallFlying
 */
export const canStartGliding = (body: GlidingBody & { readonly inLiquid: boolean }): boolean =>
    !body.inLiquid && canGlide(body);
