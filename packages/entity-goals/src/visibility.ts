/**
 * How much of an observer's detection range a target can be found at, Java's
 * `LivingEntity.getVisibilityPercent`, read off the target's filter view.
 *
 * A target that is sneaking is seen at four fifths of the range. One under Invisibility is
 * seen at 0.7 of it times the share of its four armor slots it fills, never less than a tenth.
 * A head it wears whose `minecraft:mob_visibility` names the observer's type scales the range by
 * that component's `visibility`, as a zombie head halves a zombie's.
 */
import type { FilterEntityView } from '@jsprismarine/entities';

/** Java's factor for a sneaking target, `LivingEntity.isDiscrete`. */
const SNEAKING_VISIBILITY = 0.8;

/** Java's factor for an invisible target, before its armor cover. */
const INVISIBLE_VISIBILITY = 0.7;

/** The least armor cover Java counts for an invisible target. */
const LEAST_ARMOR_COVER = 0.1;

/** The four humanoid armor slots, by the names the filter view gives them. */
const ARMOR_SLOTS = ['head', 'torso', 'leg', 'feet'] as const;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
    typeof value === 'object' && value !== null;

/**
 * Whether a `mob_visibility` component's `targeting_entity_types` names an entity type: one id or
 * a list of them. A `#` tag reads as naming nothing, because no vanilla item uses one and the
 * goal package holds no tags.
 */
const namesType = (types: unknown, identifier: string): boolean =>
    typeof types === 'string' ? types === identifier : Array.isArray(types) && types.includes(identifier);

/**
 * The share of an observer's detection range at which a target can be found.
 *
 * @param target - The target's filter view.
 * @param observer - The observer's entity type, such as `minecraft:zombie`, or undefined when unknown.
 * @javaSource LivingEntity.getVisibilityPercent
 */
export const visibilityPercent = (target: FilterEntityView, observer: string | undefined): number => {
    let visibility = 1;
    if (target.flag?.('is_sneaking') === true) visibility *= SNEAKING_VISIBILITY;
    if (target.names?.('has_mob_effect')?.includes('minecraft:invisibility') === true) {
        const worn = ARMOR_SLOTS.filter((slot) => target.equipment?.(slot, 0) !== undefined).length;
        visibility *= INVISIBLE_VISIBILITY * Math.max(worn / ARMOR_SLOTS.length, LEAST_ARMOR_COVER);
    }
    if (observer === undefined) return visibility;
    for (const slot of ARMOR_SLOTS) {
        const rule = target.equipment?.(slot, 0)?.component?.('minecraft:mob_visibility');
        if (!isRecord(rule) || !namesType(rule['targeting_entity_types'], observer)) continue;
        const factor = rule['visibility'];
        if (typeof factor === 'number') visibility *= factor;
    }
    return visibility;
};
