/** Parsing helpers and state shapes that several vanilla component modules share. */

import type { Filter } from '@jsprismarine/packs';
import type { EventTarget } from '../events';
import { parseEventTarget } from '../events';
import type { ComponentRecord } from './schemas';
import { isRecord, numberAt, stringAt } from './schemas';

/** A countdown a component keeps per entity between repeats. */
export interface IntervalState {
    remaining: number;
}

/**
 * Reads a `[min, max]` range written as one number, a two-number list or a `{ min, max }` object.
 * The object is the `FloatRange` form Bedrock's schemas declare; 1.26.70's vanilla entities write
 * their timers that way, such as the piglin's `"time": { "min": 15, "max": 15 }`, and older files
 * spell its keys `range_min` and `range_max`.
 *
 * A side the value leaves out reads the way a single number does: a missing `max` is the `min`, so
 * `{ "min": 3 }` is `[3, 3]`, and a missing `min` is 0, so the `{ "max": 64 }` vanilla writes for a
 * llama's `attack_range` is `[0, 64]`. `@jsprismarine/entity-goals` reads goal ranges the same way.
 * `minecraft:attack`'s `damage` reads through it too, so a time and a damage agree on the form.
 */
export const parseTimeRange = (value: unknown): readonly [number, number] => {
    if (typeof value === 'number') return [value, value];
    if (Array.isArray(value)) {
        const parts = value.filter((part): part is number => typeof part === 'number');
        return [parts[0] ?? 0, parts[1] ?? parts[0] ?? 0];
    }
    if (isRecord(value)) {
        const min = numberAt(value, 'min', numberAt(value, 'range_min', 0));
        return [min, numberAt(value, 'max', numberAt(value, 'range_max', min))];
    }
    return [0, 0];
};

/**
 * The entity identifiers Mojang's entity files still write from before the type was renamed. The
 * pig's lightning conversion names `pig_zombie`, which no definition declares any more.
 */
const LEGACY_ENTITY_NAMES: ReadonlyMap<string, string> = new Map([['minecraft:pig_zombie', 'minecraft:zombie_pigman']]);

/** Adds the default vanilla namespace to a component identifier that omits it, and renames a legacy entity identifier. */
export const qualifiedSpawnIdentifier = (identifier: string): string => {
    const qualified = identifier.includes(':') ? identifier : `minecraft:${identifier}`;
    return LEGACY_ENTITY_NAMES.get(qualified) ?? qualified;
};

/** One `{filters, event, target}` trigger, which five component bodies share. */
export interface SensorTrigger {
    readonly filters?: Filter;
    readonly event?: string;
    readonly target: EventTarget;
}

/** Reads an event trigger written as a string or `{event, target}` object. */
export const parseComponentTrigger = (value: unknown): SensorTrigger | undefined => {
    if (typeof value === 'string') return { event: value, target: 'self' };
    if (!isRecord(value)) return undefined;
    const event = stringAt(value, 'event');
    if (event === undefined) return undefined;
    return { event, target: parseEventTarget(value.target, () => undefined) };
};

/** Reads a finite number from a sensor body, or `undefined` when the field holds anything else. */
export const sensorNumber = (record: ComponentRecord, key: string, fallback: number): number | undefined => {
    const value = record[key];
    if (value === undefined) return fallback;
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
};

/**
 * The item names Mojang's entity files still write from before Bedrock renamed the item, by the
 * lowercased old name. A player holds the item under its current name, so a component that
 * compared the old one would never match it.
 */
const LEGACY_ITEM_NAMES: ReadonlyMap<string, string> = new Map([
    ['minecraft:appleenchanted', 'minecraft:enchanted_golden_apple'],
    ['minecraft:carrotonastick', 'minecraft:carrot_on_a_stick'],
    ['minecraft:clownfish', 'minecraft:tropical_fish'],
    ['minecraft:cooked_fish', 'minecraft:cooked_cod'],
    ['minecraft:fish', 'minecraft:cod'],
    ['minecraft:horsearmordiamond', 'minecraft:diamond_horse_armor'],
    ['minecraft:horsearmorgold', 'minecraft:golden_horse_armor'],
    ['minecraft:horsearmoriron', 'minecraft:iron_horse_armor'],
    ['minecraft:horsearmorleather', 'minecraft:leather_horse_armor'],
    ['minecraft:melon', 'minecraft:melon_slice'],
    ['minecraft:muttoncooked', 'minecraft:cooked_mutton'],
    ['minecraft:muttonraw', 'minecraft:mutton'],
    ['minecraft:speckled_melon', 'minecraft:glistering_melon_slice'],
    ['minecraft:turtle_shell_piece', 'minecraft:turtle_scute']
]);

/**
 * Normalizes an item identifier with Bedrock's default namespace, and replaces a legacy name a
 * vanilla entity file writes, such as `fish` or `appleEnchanted`, with the item's current name.
 */
export const normalizedItemIdentifier = (identifier: string): string => {
    const qualified = identifier.includes(':') ? identifier : `minecraft:${identifier}`;
    return LEGACY_ITEM_NAMES.get(qualified.toLowerCase()) ?? qualified;
};
