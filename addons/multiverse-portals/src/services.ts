/**
 * The services Multiverse-Portals calls through `@jsprismarine/services`: WorldEdit's, for the box a
 * player selected, and Multiverse's, for who may enter a world. Nothing here imports a module at
 * run time until {@link loadServices} runs.
 */

/** WorldEdit's selections, without which there is no `/mvp`, and the versions the addon can call. */
export const SELECTION_SERVICE = { id: 'worldedit:selection', range: '^1.0.0' } as const;

/** Multiverse's worlds, and the versions the addon can call. */
export const WORLDS_SERVICE = { id: 'multiverse:worlds', range: '^1.0.0' } as const;

/** What the addon uses of `@jsprismarine/services`. */
export type Services = Pick<typeof import('@jsprismarine/services'), 'get' | 'list'>;

/** Loads `@jsprismarine/services`, or gives `undefined` on a server without it. */
export const loadServices = async (): Promise<Services | undefined> => {
    try {
        return await import('@jsprismarine/services');
    } catch {
        return undefined;
    }
};

/** What a player is told while Multiverse is installed and cannot say who may enter a world. */
export const RULES_UNAVAILABLE = 'The portal cannot tell who may enter that world right now. Try again.';

/**
 * Why Multiverse keeps a player out of a world, or undefined when it does not, or is not installed.
 * Installed and failing, it keeps them out: its hidden worlds and limits would not hold otherwise.
 * @param report - Hears why the service failed.
 */
export const refusalFrom = (
    services: Services | undefined,
    playerId: string,
    level: string,
    report: (error: unknown) => void
): string | undefined => {
    if (services?.list().some(({ id }) => id === WORLDS_SERVICE.id) !== true) return undefined;
    try {
        const refusal = services.get(WORLDS_SERVICE.id, WORLDS_SERVICE.range).call('refusal', playerId, level);
        return typeof refusal === 'string' ? refusal : undefined;
    } catch (error) {
        report(error);
        return RULES_UNAVAILABLE;
    }
};
