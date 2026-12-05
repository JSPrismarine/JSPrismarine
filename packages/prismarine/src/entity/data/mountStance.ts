/**
 * A horse standing on its hind legs and a camel's dash, as Java's `AbstractHorse` and `Camel` keep
 * them on the server and show them to the players that watch.
 *
 * Java lets every `AbstractHorse` rear but the llamas and the camels, which override
 * `canPerformRearing`. The Bedrock definitions give `minecraft:horse.jump_strength` to the same five
 * types, the horse, the donkey, the mule and the skeleton and zombie horses, so that component is
 * what says a mount rears. A camel's dash is its `minecraft:dash_action`, whose `cooldown_time` of
 * 2.75 seconds is Java's 55 ticks.
 */
import { isRecord } from '../../utils/isRecord';
import type { DataEntity } from './DataEntity';

/** The component the mounts that rear carry. */
const REARING_COMPONENT = 'minecraft:horse.jump_strength';

/** The component a mount that dashes on its rider's jump carries. */
const DASH_COMPONENT = 'minecraft:dash_action';

/** Ticks in a second, which `cooldown_time` counts in. */
const TICKS_PER_SECOND = 20;

/**
 * How long a horse stands once it rears, in ticks.
 * @javaSource AbstractHorse.standIfPossible
 */
export const STAND_TICKS = 20;

/**
 * How many ticks a horse's idle stand waits at least, which its chance grows from, Java's
 * `getAmbientStandInterval`.
 * @javaSource AbstractHorse.getAmbientSoundInterval
 */
const AMBIENT_STAND_INTERVAL = 400;

/**
 * The first ticks of a dash, in which it lasts even on the ground.
 * @javaSource Camel.DASH_MINIMUM_DURATION_TICKS
 */
const DASH_MINIMUM_DURATION_TICKS = 5;

/** Whether an entity rears, Java's `canPerformRearing`. */
export const rears = (entity: DataEntity): boolean => entity.instance.hasComponent(REARING_COMPONENT);

/**
 * Stands a horse on its hind legs for {@link STAND_TICKS}, when it is one that rears.
 * @returns Whether it stands.
 * @javaSource AbstractHorse.standIfPossible
 */
export const standIfPossible = (entity: DataEntity): boolean => {
    if (!rears(entity)) return false;
    entity.body.standTicks = STAND_TICKS;
    return true;
};

/**
 * Counts a horse's stand down, as Java's `AbstractHorse.tick` counts `standCounter` and clears
 * the flag when it runs out.
 * @javaSource AbstractHorse.tick
 */
export const tickStand = (entity: DataEntity): void => {
    if (entity.body.standTicks > 0) entity.body.standTicks -= 1;
};

/**
 * How many ticks a mount waits between dashes, from its `minecraft:dash_action`, or undefined for
 * one that does not dash.
 */
export const dashCooldownOf = (entity: DataEntity): number | undefined => {
    if (!entity.instance.hasComponent(DASH_COMPONENT)) return undefined;
    const params = entity.instance.componentParams(DASH_COMPONENT);
    const seconds = isRecord(params) && typeof params.cooldown_time === 'number' ? params.cooldown_time : 0;
    return Math.round(seconds * TICKS_PER_SECOND);
};

/**
 * Starts a camel's dash, which its rider's client leaps: it dashes, and waits its cooldown before
 * the next. A camel with no saddle on, sitting, already dashing or still cooling down refuses, as
 * Java's `canJump` and `onPlayerJump` do.
 *
 * @param cooldown - The camel's {@link dashCooldownOf}.
 * @returns Whether it dashed.
 * @javaSource Camel.canJump
 * @javaSource Camel.onPlayerJump
 * @javaSource Camel.handleStartJump
 */
export const startDash = (entity: DataEntity, cooldown: number): boolean => {
    const { body, instance } = entity;
    if (!instance.hasComponent('minecraft:is_saddled') || body.sitting) return false;
    if (body.dashing || body.dashCooldown > 0) return false;
    body.dashing = true;
    // Java's `executeRidersJump`, which the steering client runs, starts the cooldown.
    body.dashCooldown = cooldown;
    return true;
};

/**
 * Ends a camel's dash once it lands, past its first ticks, and counts its cooldown down.
 *
 * @param cooldown - The camel's {@link dashCooldownOf}.
 * @param settled - Whether the camel stands on the ground, is in a liquid or rides something.
 * @returns Whether it can dash again from this tick, which plays its ready sound.
 * @javaSource Camel.tick
 */
export const tickDash = (entity: DataEntity, cooldown: number, settled: boolean): boolean => {
    const { body } = entity;
    if (body.dashing && body.dashCooldown < cooldown - DASH_MINIMUM_DURATION_TICKS && settled) body.dashing = false;
    if (body.dashCooldown <= 0) return false;
    body.dashCooldown -= 1;
    return body.dashCooldown === 0;
};

/**
 * Java's `RandomStandGoal` for each horse that rears: the chance of an idle stand grows each time
 * the goal is asked, from {@link AMBIENT_STAND_INTERVAL} below nothing, and once a roll of a
 * thousand falls under it the count starts over and one roll in ten stands the horse.
 *
 * The goal's own count is not saved, as Java's is not.
 */
export class RandomStands {
    /** Each horse's `nextStand`, by runtime id. */
    private readonly next = new Map<number, number>();

    /**
     * Asks a horse's goal whether it stands now, as Java's goal selector asks `canUse`.
     *
     * @param random - Draws a number from 0 to below the bound.
     * @returns Whether it starts standing, which the caller plays the horse's ambient sound for.
     * @javaSource RandomStandGoal.canUse
     * @javaSource RandomStandGoal.start
     */
    public tick(entity: DataEntity, random: (bound: number) => number): boolean {
        if (!rears(entity)) return false;
        const next = (this.next.get(entity.id) ?? -AMBIENT_STAND_INTERVAL) + 1;
        this.next.set(entity.id, next);
        if (next <= 0 || random(1000) >= next) return false;
        this.next.set(entity.id, -AMBIENT_STAND_INTERVAL);
        // Java's `isImmobile`: a horse already standing stays put.
        if (entity.body.standTicks > 0 || random(10) !== 0) return false;
        return standIfPossible(entity);
    }

    /** Forgets a horse that left. */
    public forget(id: number): void {
        this.next.delete(id);
    }
}
