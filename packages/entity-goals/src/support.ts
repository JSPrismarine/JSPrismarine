import type {
    EntityActuator,
    EntityFlag,
    EntityInstance,
    EntityMeasure,
    EntityPosition,
    FilterContext,
    FilterWorldView
} from '@jsprismarine/entities';
import { evaluateFilter } from '@jsprismarine/entities';
import type { Filter } from '@jsprismarine/packs';

import type { HomeRestriction } from './navigator';
import { Navigator, navigatorOf, walkedPathOf } from './navigator';
import type { NavigationProfile } from './navigation/profile';
import { navigationProfile } from './navigation/profile';
import type { NavigationView } from './navigation/view';
import { distanceBetween, horizontalDistance } from './navigation/view';
import type { GoalEvent, TargetEntityType } from './params';
import { visibilityPercent } from './visibility';
import { isRecord } from './params';
import type { GoalMob, GoalWorld } from './world';
import { emptyGoalWorld } from './world';

/**
 * The follow range a mob whose definition declares none has: the 16 blocks Java's
 * `Mob.createMobAttributes` gives every mob. `Attributes.FOLLOW_RANGE` itself defaults to 32, which
 * no mob keeps.
 *
 * @javaSource Mob.createMobAttributes
 */
export const DEFAULT_FOLLOW_RANGE = 16;

/** Families every entity accepted by a filter must belong to, when bounded. */
const requiredFamilies = (filter: Filter | undefined): Set<string> | undefined => {
    if (filter === undefined) return undefined;
    if (filter.kind === 'test') {
        return filter.test === 'is_family' &&
            filter.subject === 'other' &&
            filter.operator === '==' &&
            typeof filter.value === 'string'
            ? new Set([filter.value])
            : undefined;
    }

    if (filter.combinator === 'none_of') return undefined;
    if (filter.combinator === 'any_of') {
        const families = new Set<string>();
        for (const child of filter.filters) {
            const childFamilies = requiredFamilies(child);
            if (childFamilies === undefined) return undefined;
            for (const family of childFamilies) families.add(family);
        }
        return families;
    }

    // Each bounded child says the entity has at least one family of its set, so any one of them
    // bounds the whole; their intersection does not, since `monster` and `blaze` share no name
    // but one entity carries both. The smallest set is the tightest bound.
    let families: Set<string> | undefined;
    for (const child of filter.filters) {
        const childFamilies = requiredFamilies(child);
        if (childFamilies !== undefined && (families === undefined || childFamilies.size < families.size))
            families = childFamilies;
    }
    return families;
};

/**
 * Candidate families accepted by at least one target entry, when all are bounded.
 *
 * @param entries - The target entries whose filters define candidate families.
 * @returns The family superset, or undefined when a filter cannot be safely narrowed.
 */
export const targetFamilies = (entries: readonly TargetEntityType[]): Set<string> | undefined => {
    if (entries.length === 0) return new Set();
    const families = new Set<string>();
    for (const entry of entries) {
        const entryFamilies = requiredFamilies(entry.filters);
        if (entryFamilies === undefined) return undefined;
        for (const family of entryFamilies) families.add(family);
    }
    return families;
};

/** The least distance Java's targeting reaches however hidden the target is. */
const MIN_TARGET_REACH = 2;

/**
 * Everything the 170 goals have in common, behind one object.
 *
 * A goal implementation never touches `EntityInstance`, `EntityActuator` or
 * {@link GoalWorld} directly. It asks this for what it needs, which keeps each
 * goal to its own condition and its own effect, and keeps the seams in one
 * place when the server grows a member.
 */
export class GoalSupport {
    /** Moves the entity, pathing with the A* finder when the world has a view. */
    public readonly navigator: Navigator;

    public constructor(
        /** The entity the goal runs on. */
        public readonly entity: EntityInstance,
        /** The world seam, which answers nothing when the server supplied none. */
        public readonly world: GoalWorld = emptyGoalWorld
    ) {
        const create = (): Navigator =>
            new Navigator({
                actuator: entity.actuator,
                navigation: () => this.navigation(),
                profile: () => this.profile(),
                homeRestriction: () => this.homeRestriction(),
                owner: entity
            });
        // One navigator for all of the entity's goals, as Java's mob has one `PathNavigation`. A
        // support with no world, as a brain mob's goal components get, keeps one of its own: it
        // reads no blocks, and the brain's navigator, which does, must not be that one.
        this.navigator = world === emptyGoalWorld ? create() : navigatorOf(entity, create);
    }

    /** The path the entity last planned, whichever goal planned it; see {@link walkedPathOf}. */
    public pathAhead(ahead: number): readonly EntityPosition[] {
        return walkedPathOf(this.entity, ahead);
    }

    /**
     * The home the entity's random movement is held to: its home position and the
     * `restriction_radius` of its active `minecraft:home`, when the `restriction_type` restricts
     * movement at all. Bedrock's default type is `none`.
     */
    public homeRestriction(): HomeRestriction | undefined {
        const center = this.entity.homePosition;
        if (center === undefined) return undefined;
        const params = this.entity.componentParams('minecraft:home');
        if (!isRecord(params)) return undefined;
        const radius = params.restriction_radius;
        const type = params.restriction_type;
        if (typeof radius !== 'number' || radius <= 0) return undefined;
        if (type !== 'random_movement' && type !== 'all_movement') return undefined;
        return { center, radius };
    }

    /**
     * Whether the entity may wander at random: not while it follows a school's leader, which is
     * Java's `AbstractSchoolingFish.canRandomSwim`.
     *
     * @javaSource AbstractSchoolingFish.canRandomSwim
     */
    public canRandomSwim(): boolean {
        return this.world.school?.()?.leader === undefined;
    }

    /** Moves, looks and jumps; undefined when the caller supplied no actuator. */
    public get actuator(): EntityActuator | undefined {
        return this.entity.actuator;
    }

    /** The blocks around the entity, or undefined when the world answers none. */
    public navigation(): NavigationView | undefined {
        return this.world.navigation?.();
    }

    /** The path finder's rules for this entity, from its `minecraft:navigation.*` component. */
    public profile(): NavigationProfile {
        return navigationProfile(this.entity);
    }

    /** Where the entity is, or the origin when no actuator answers. */
    public position(): EntityPosition {
        return this.actuator?.position() ?? { x: 0, y: 0, z: 0 };
    }

    /** The straight-line distance from the entity to a position. */
    public distanceTo(position: EntityPosition): number {
        return distanceBetween(this.position(), position);
    }

    /** The distance from the entity to a position, ignoring height. */
    public horizontalDistanceTo(position: EntityPosition): number {
        return horizontalDistance(this.position(), position);
    }

    /** The next value of the entity's random source, in [0, 1). */
    public random(): number {
        return this.entity.random.next();
    }

    /** Java's mob inactivity counter, used by `RandomStrollGoal.canUse`. */
    public noActionTime(): number {
        return this.entity.noActionTime;
    }

    /** Draws a Java bounded integer, preserving the world's integer RNG stream when available. */
    public randomInt(bound: number): number {
        const random = this.entity.random;
        return random.nextInt === undefined ? Math.floor(this.random() * bound) : random.nextInt(bound);
    }

    /** Whether a chance in [0, 1] comes up this tick. */
    public chance(probability: number): boolean {
        if (probability >= 1) return true;
        if (probability <= 0) return false;
        return this.random() < probability;
    }

    /** A whole number in `[min, max]`, which is how the duration ranges are drawn. */
    public between(min: number, max: number): number {
        if (max <= min) return Math.round(min);
        return Math.round(min + this.random() * (max - min));
    }

    /** One of the entity's own boolean facts, such as `in_water` or `is_sitting`. */
    public flag(name: EntityFlag): boolean {
        return this.entity.filterContext().self.flag?.(name) === true;
    }

    /** One of the entity's own numeric facts, such as `actor_health`. */
    public measure(name: EntityMeasure): number | undefined {
        return this.entity.filterContext().self.measure?.(name);
    }

    /** The world facts the time, weather and difficulty tests read. */
    public worldView(): FilterWorldView | undefined {
        return this.entity.filterContext().world;
    }

    /** Time of day in ticks, in [0, 24000), or undefined when nothing answers. */
    public timeOfDay(): number | undefined {
        return this.worldView()?.timeOfDay?.();
    }

    /** Whether it is night, which the sleep, nap and village goals gate on. */
    public isNight(): boolean {
        const time = this.timeOfDay();
        return time !== undefined && (time >= 13000 || time < 1000);
    }

    /** Whether the world answers Java's bright-outside precondition. */
    public isBrightOutside(): boolean {
        return this.world.isBrightOutside?.() ?? false;
    }

    /** Whether it is raining or thundering now. */
    public isRaining(): boolean {
        const weather = this.worldView()?.weather?.();
        return weather === 'rain' || weather === 'thunder' || weather === 'precipitation';
    }

    /** Evaluates a filter with the entity as `self` and an optional other entity as `other`. */
    public matches(filter: Filter | undefined, other?: GoalMob): boolean {
        if (filter === undefined) return true;
        return evaluateFilter(filter, this.contextWith(other));
    }

    /** The mobs within the radius, nearest first, or none when the world answers none. */
    public mobs(radius: number, families?: readonly string[]): readonly GoalMob[] {
        return this.world.mobs?.(radius, families) ?? [];
    }

    /** The players within the radius, nearest first. */
    public players(radius: number): readonly GoalMob[] {
        return this.world.players?.(radius) ?? [];
    }

    /** The nearest player within the radius, or undefined when there is none. */
    public nearestPlayer(radius: number): GoalMob | undefined {
        return this.players(radius)[0];
    }

    /** The entity's attack target. */
    public target(): GoalMob | undefined {
        return this.world.target?.();
    }

    /** Sets the entity's attack target and fires `minecraft:on_target_acquired`. */
    public setTarget(mob: GoalMob | undefined): void {
        this.world.setTarget?.(mob);
    }

    /** Whether the entity can see the mob; true when the world does not answer. */
    public canSee(mob: GoalMob): boolean {
        return this.world.canSee?.(mob) ?? true;
    }

    /** Whether Java's combat target rules allow this mob to be selected or retained. */
    public isAttackable(mob: GoalMob): boolean {
        return this.world.isAttackable?.(mob) ?? true;
    }

    /** The nearest entry accepted target, after applying Java's combat target rules. */
    public findAttackTarget(
        entries: readonly TargetEntityType[],
        radius: number,
        candidates?: readonly GoalMob[]
    ): GoalMob | undefined {
        const families = candidates === undefined ? targetFamilies(entries) : undefined;
        const pool =
            candidates ??
            (families !== undefined && families.size === 0
                ? []
                : families?.size === 1 && families.has('player') && this.world.players !== undefined
                  ? this.players(radius)
                  : this.mobs(radius, families === undefined ? undefined : [...families]));

        for (const mob of pool) {
            if (!this.isAttackable(mob)) continue;
            if (this.entryFor(entries, mob) !== undefined) return mob;
        }
        return undefined;
    }

    /**
     * Finds the first mob an `entity_types` table accepts.
     *
     * The table's own `max_dist` bounds each entry, the goal's `within_radius`
     * bounds the search, and `must_see` is checked against
     * {@link GoalSupport.canSee}.
     */
    public findTarget(
        entries: readonly TargetEntityType[],
        radius: number,
        candidates?: readonly GoalMob[]
    ): GoalMob | undefined {
        if (entries.length === 0) return undefined;
        const mobs = candidates ?? this.mobs(radius);
        for (const mob of mobs) {
            const entry = this.entryFor(entries, mob);
            if (entry === undefined) continue;
            return mob;
        }
        return undefined;
    }

    /**
     * The `entity_types` entry that accepts the mob, or undefined when none does.
     *
     * An entry reaches as far as Java's `TargetingConditions.test` lets a mob find its target:
     * its `max_dist` scaled by how visible the mob is to this entity, and never less than two
     * blocks.
     *
     * @javaSee TargetingConditions.test
     */
    public entryFor(entries: readonly TargetEntityType[], mob: GoalMob): TargetEntityType | undefined {
        const visibility = visibilityPercent(mob.view(), this.entity.type.identifier);
        for (const entry of entries) {
            const reach = Math.max(entry.maxDistance * visibility, MIN_TARGET_REACH);
            if (this.distanceTo(mob.position()) > reach) continue;
            if (entry.mustSee && !this.canSee(mob)) continue;
            if (!this.matches(entry.filters, mob)) continue;
            return entry;
        }
        return undefined;
    }

    /** Whether any entry of an `entity_types` table accepts the mob. */
    public accepts(entries: readonly TargetEntityType[], mob: GoalMob): boolean {
        return this.entryFor(entries, mob) !== undefined;
    }

    /**
     * Fires one of a goal's event hooks.
     *
     * A hook aimed at `self` runs through `EntityInstance.fire`, so its
     * effects land on the entity's next tick like every other event. A hook
     * aimed at another subject goes to {@link GoalWorld.trigger}, because
     * routing an event to another entity is the server's job.
     */
    public fire(hook: GoalEvent | undefined, other?: GoalMob): void {
        if (hook === undefined) return;
        if (hook.filters !== undefined && !this.matches(hook.filters, other)) return;
        if (hook.target === 'self') {
            this.entity.fire(hook.event);
            return;
        }
        if (this.world.trigger === undefined) {
            this.report(`${hook.event} is aimed at ${hook.target}, which nothing routes`);
            return;
        }
        this.world.trigger(hook.event, hook.target);
    }

    /** Fires every hook of a list, which the goals that write `on_reach` as an array need. */
    public fireAll(hooks: readonly GoalEvent[], other?: GoalMob): void {
        for (const hook of hooks) this.fire(hook, other);
    }

    /** Plays one of the entity's sound events. */
    public playSound(name: string | undefined): void {
        if (name !== undefined) this.world.playSound?.(name);
    }

    /** Points the entity's head at a position. */
    public lookAt(position: EntityPosition): void {
        this.actuator?.lookAt(position);
    }

    /** Points the entity's head at another mob's eyes, falling back to its position. */
    public lookAtMob(mob: GoalMob): void {
        this.lookAt(mob.lookPosition?.() ?? mob.position());
    }

    /** Records something the goal met and could not carry out. */
    public report(message: string): void {
        this.world.report?.(message);
    }

    /** The filter context with another entity bound to `other`. */
    private contextWith(other: GoalMob | undefined): FilterContext {
        const context = this.entity.filterContext();
        return other === undefined ? context : { ...context, other: other.view() };
    }
}
