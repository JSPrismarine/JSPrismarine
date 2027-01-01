/**
 * The service Multiverse provides through `@jsprismarine/services`, with which another pack that
 * moves players between worlds, such as Multiverse-Portals, keeps to the rules set here. Nothing
 * here imports a module at run time until {@link loadServices} runs.
 */

/** The service other packs ask about the worlds. */
export const WORLDS_SERVICE = 'multiverse:worlds';

/** The version of {@link WORLDS_SERVICE}, which a pack asks for with a range such as `^1.0.0`. */
export const WORLDS_SERVICE_VERSION = '1.0.0';

/** The service's methods, each as the README lists it. */
export const WORLDS_SERVICE_METHODS = {
    refusal: {
        usage: 'refusal(playerId, world)',
        summary:
            'Why the player with that entity id may not enter a world, by name or UUID, as a line to show them, or `null` when they may.'
    },
    displayName: {
        usage: 'displayName(world)',
        summary: "The world's alias, or its name without one, or `null` for a world that is not loaded."
    }
} as const;

/** What Multiverse uses of `@jsprismarine/services`. */
export type Services = Pick<typeof import('@jsprismarine/services'), 'provide'>;

/** Loads `@jsprismarine/services`, or gives `undefined` on a server without it. */
export const loadServices = async (): Promise<Services | undefined> => {
    try {
        return await import('@jsprismarine/services');
    } catch {
        return undefined;
    }
};
