/**
 * The hub's seam to `@jsprismarine/services`, the registry packs call each other through
 * ([ADR 0032](../../../docs/adr/0032-packs-call-each-other-through-a-service-registry.md)). The
 * hub provides one service, {@link HUB_SERVICE}, which other packs register destinations with.
 * On a server without the module the hub still runs, with the lobby and the config file's
 * destinations only. Nothing here imports a module at run time until {@link loadServices} runs.
 */

/** The service other packs get from the registry to register destinations. */
export const HUB_SERVICE = 'hub:destinations';

/** The version of {@link HUB_SERVICE}, which a pack asks for with a range such as `^1.0.0`. */
export const HUB_SERVICE_VERSION = '1.0.0';

/** The service WorldEdit lends its selections through. `/hub bounds` is there only where a pack provides it. */
export const SELECTION_SERVICE = 'worldedit:selection';

/** The versions of {@link SELECTION_SERVICE} the hub can read. */
export const SELECTION_SERVICE_RANGE = '^1.0.0';

/** What the hub uses of `@jsprismarine/services`. */
export type Services = Pick<typeof import('@jsprismarine/services'), 'get' | 'provide'>;

/**
 * Loads `@jsprismarine/services`, or gives `undefined` on a server without it, such as Bedrock
 * Dedicated Server or a JSPrismarine from before the registry. The module is not in the manifest
 * and loads with `import()`, as `@jsprismarine/server` does, so the pack still loads there.
 */
export const loadServices = async (): Promise<Services | undefined> => {
    try {
        return await import('@jsprismarine/services');
    } catch {
        return undefined;
    }
};
