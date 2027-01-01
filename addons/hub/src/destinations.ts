/**
 * The destinations the selector lists, from three sources: the lobby the hub adds itself, the
 * ones the config file defines, and the ones other packs register through the service registry.
 * A config entry with an addon's id overrides that destination, so the owner has the last word.
 * Nothing here imports a module at run time, so the tests load it directly.
 */
import type { Config, Presentation } from './config.ts';
import { DEFAULT_ORDER, HUB_NAMESPACE, LOBBY_ID, isAddonId, isPermissionNode } from './config.ts';
import { isRecord } from './isRecord.ts';

/** Where a destination comes from. */
export type Source = 'hub' | 'config' | 'addon';

/** How a player gets to a destination. */
export type Target =
    /** A move to a level, which `levels.transfer` makes. */
    | { readonly level: string; readonly toSpawn: boolean }
    /** A callback the registering pack runs, with the player's entity id, for a destination that needs setup first. */
    | { readonly travel: (playerId: string) => void };

/** A destination another pack registered, as the hub keeps it. */
export interface AddonDestination {
    readonly id: string;
    readonly name: string;
    readonly description?: string;
    readonly icon?: string;
    readonly permission?: string;
    readonly order?: number;
    readonly target: Target;
    /** Whether a player, by entity id, may see and use it. Everyone may when left out. */
    readonly canVisit?: (playerId: string) => boolean;
}

/** One destination, with every source folded in. */
export interface Destination {
    readonly id: string;
    readonly source: Source;
    readonly name: string;
    readonly description?: string;
    readonly icon?: string;
    /** Where it sorts: lower first. */
    readonly order: number;
    /** Whether the selector leaves it out. */
    readonly hidden: boolean;
    /** Every node a player must hold to see and use it: its own, and an override's. */
    readonly permissions: readonly string[];
    readonly target: Target;
    readonly canVisit?: (playerId: string) => boolean;
    /** Whether a config entry overrides it. */
    readonly overridden: boolean;
}

/** The name the lobby's destination has until a config entry renames it. */
export const LOBBY_NAME = 'Hub';

/** Applies an override's fields over a destination. */
const overridden = (destination: Destination, override: Presentation): Destination => ({
    ...destination,
    ...(override.name === undefined ? {} : { name: override.name }),
    ...(override.description === undefined ? {} : { description: override.description }),
    ...(override.icon === undefined ? {} : { icon: override.icon }),
    ...(override.order === undefined ? {} : { order: override.order }),
    ...(override.hidden === undefined ? {} : { hidden: override.hidden }),
    permissions:
        override.permission === undefined ? destination.permissions : [...destination.permissions, override.permission],
    overridden: true
});

/**
 * Every destination, sorted: by `order`, then the lobby, then the config file's in its order,
 * then the addons' in the order they registered.
 * @param lobby - The lobby's level, by name or UUID.
 */
export const resolveDestinations = (
    config: Config,
    lobby: string,
    addons: Iterable<AddonDestination>
): readonly Destination[] => {
    const all: Destination[] = [
        {
            id: LOBBY_ID,
            source: 'hub',
            name: LOBBY_NAME,
            order: DEFAULT_ORDER,
            hidden: false,
            permissions: [],
            target: { level: lobby, toSpawn: true },
            overridden: false
        }
    ];
    for (const [id, entry] of config.destinations) {
        if (entry.kind !== 'destination') continue;
        all.push({
            id,
            source: 'config',
            name: entry.name,
            ...(entry.description === undefined ? {} : { description: entry.description }),
            ...(entry.icon === undefined ? {} : { icon: entry.icon }),
            order: entry.order ?? DEFAULT_ORDER,
            hidden: entry.hidden ?? false,
            permissions: entry.permission === undefined ? [] : [entry.permission],
            target: { level: entry.level, toSpawn: entry.toSpawn ?? false },
            overridden: false
        });
    }
    for (const addon of addons) {
        all.push({
            id: addon.id,
            source: 'addon',
            name: addon.name,
            ...(addon.description === undefined ? {} : { description: addon.description }),
            ...(addon.icon === undefined ? {} : { icon: addon.icon }),
            order: addon.order ?? DEFAULT_ORDER,
            hidden: false,
            permissions: addon.permission === undefined ? [] : [addon.permission],
            target: addon.target,
            ...(addon.canVisit === undefined ? {} : { canVisit: addon.canVisit }),
            overridden: false
        });
    }
    const folded = all.map((destination) => {
        const entry = config.destinations.get(destination.id);
        return entry?.kind === 'override' ? overridden(destination, entry) : destination;
    });
    // `sort` is stable, so equal orders keep the sources' order.
    return folded.sort((a, b) => a.order - b.order);
};

/**
 * Whether two targets lead to the same place: the same level the same way, or the same callback,
 * which a pack's new registration replaces.
 */
export const sameTarget = (a: Target, b: Target): boolean => {
    if ('travel' in a || 'travel' in b) return 'travel' in a && 'travel' in b && a.travel === b.travel;
    return a.level === b.level && a.toSpawn === b.toSpawn;
};

/** What the selector needs to know about the player it opens for. */
export interface Visitor {
    /** The player's entity id, which a pack's callbacks take. */
    readonly id: string;
    /** Whether the player holds a permission node. */
    readonly has: (node: string) => boolean;
    /** Whether a level, by name or UUID, is the one the player is in. */
    readonly isHere: (level: string) => boolean;
}

/**
 * The destinations a player may pick: not hidden, every node held, the pack's own check passed,
 * and not the level they are in. A check that throws, as one of a pack whose scripts stopped does,
 * leaves the destination out.
 */
export const visibleTo = (destinations: readonly Destination[], visitor: Visitor): readonly Destination[] =>
    destinations.filter((destination) => {
        if (destination.hidden) return false;
        if (!destination.permissions.every((node) => visitor.has(node))) return false;
        if ('level' in destination.target && visitor.isHere(destination.target.level)) return false;
        if (destination.canVisit === undefined) return true;
        try {
            return destination.canVisit(visitor.id) === true;
        } catch {
            return false;
        }
    });

/** What a pack passes to `register`, before the hub checks it. */
export type Registration = { readonly ok: true; readonly destination: AddonDestination } | { readonly problem: string };

/**
 * Checks what a pack passed to `register`: the plain data, and the callbacks it passed beside it.
 * @param travel - Runs the move for a destination that needs setup. A destination without it
 * needs a `level`.
 */
export const readRegistration = (value: unknown, travel: unknown, canVisit: unknown): Registration => {
    if (!isRecord(value)) return { problem: 'A destination is an object.' };
    const { id, name, description, icon, permission, order, level, toSpawn } = value;
    if (typeof id !== 'string' || !isAddonId(id))
        return {
            problem: `A destination's id is \`namespace:name\`, lowercase letters, digits and \`_\`, not ${JSON.stringify(id)}.`
        };
    if (id.startsWith(`${HUB_NAMESPACE}:`)) return { problem: `The \`${HUB_NAMESPACE}:\` namespace is the hub's own.` };
    if (typeof name !== 'string' || name.trim().length === 0) return { problem: `${id} needs a name.` };
    if (description !== undefined && typeof description !== 'string')
        return { problem: `${id}'s description is not text.` };
    if (icon !== undefined && (typeof icon !== 'string' || icon.length === 0))
        return { problem: `${id}'s icon is not a texture path.` };
    if (permission !== undefined && (typeof permission !== 'string' || !isPermissionNode(permission)))
        return { problem: `${id}'s permission is not a permission node.` };
    if (order !== undefined && (typeof order !== 'number' || !Number.isFinite(order)))
        return { problem: `${id}'s order is not a number.` };
    if (toSpawn !== undefined && typeof toSpawn !== 'boolean')
        return { problem: `${id}'s toSpawn is not true or false.` };
    if (travel !== undefined && travel !== null && typeof travel !== 'function')
        return { problem: `${id}'s travel is not a function.` };
    if (canVisit !== undefined && canVisit !== null && typeof canVisit !== 'function')
        return { problem: `${id}'s canVisit is not a function.` };
    let target: Target;
    if (typeof travel === 'function') {
        // The registry hands the hub a function that calls the pack's own, with plain data both ways.
        target = { travel: (playerId) => void travel(playerId) };
    } else if (typeof level === 'string' && level.length > 0) {
        target = { level, toSpawn: toSpawn ?? false };
    } else {
        return { problem: `${id} needs a level or a travel callback.` };
    }
    return {
        ok: true,
        destination: {
            id,
            name,
            ...(description === undefined ? {} : { description }),
            ...(icon === undefined ? {} : { icon }),
            ...(permission === undefined ? {} : { permission }),
            ...(order === undefined ? {} : { order }),
            target,
            ...(typeof canVisit === 'function' ? { canVisit: (playerId: string) => canVisit(playerId) === true } : {})
        }
    };
};
