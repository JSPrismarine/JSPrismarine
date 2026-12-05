/**
 * The order before-event callbacks run in across packs, which `events.setPriority` in
 * `@jsprismarine/server` sets. Bedrock has no such order: its callbacks run in the order they
 * subscribed, and that stays the order within one priority.
 */
import { JSPRISMARINE_TYPES } from './jsprismarineServer';

/** A priority a pack gives a callback, from `lowest` to `monitor`. */
export type EventPriority = (typeof JSPRISMARINE_TYPES.EventPriority.values)[number];

/** The priority of a callback no pack has given one. */
export const DEFAULT_EVENT_PRIORITY: EventPriority = 'normal';

const PRIORITIES: readonly string[] = JSPRISMARINE_TYPES.EventPriority.values;

/** Whether a value a pack passed is a priority. */
export const isEventPriority = (value: unknown): value is EventPriority =>
    typeof value === 'string' && PRIORITIES.includes(value);

/**
 * Sorts callbacks into the order they run: lower priorities first, so `highest` has the final
 * say and `monitor` sees the outcome. The sort is stable, so callbacks of one priority keep
 * the order they subscribed in.
 */
export const byPriority = <Entry extends { readonly priority: EventPriority }>(entries: readonly Entry[]): Entry[] =>
    [...entries].sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority));

/**
 * Records an event's data so a `monitor` callback's writes can be taken back. A before-event's
 * members replace a top-level field, such as `cancel` or `message`, or one entry of `fields`, so
 * the record copies the top level and each plain object one level down. Restoring writes the
 * copies back into the same objects, so whoever holds the data or one of its objects still sees
 * the values the callbacks before `monitor` left.
 * @returns A function that puts the data back as it was when it was recorded.
 */
export const recordEventData = (data: object): (() => void) => {
    const top: Record<string, unknown> = { ...data };
    const nested = Object.values(top)
        .filter((value): value is object => typeof value === 'object' && value !== null && !Array.isArray(value))
        .map((object) => [object, { ...object }] as const);
    const putBack = (target: object, saved: Record<string, unknown>): void => {
        for (const key of Object.keys(target)) if (!(key in saved)) Reflect.deleteProperty(target, key);
        Object.assign(target, saved);
    };
    return () => {
        putBack(data, top);
        for (const [object, saved] of nested) putBack(object, saved);
    };
};
