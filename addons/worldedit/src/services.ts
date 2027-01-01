/**
 * The service WorldEdit provides through `@jsprismarine/services`
 * ([ADR 0032](../../../docs/adr/0032-packs-call-each-other-through-a-service-registry.md)), so
 * another pack can ask a player to select a box of blocks instead of typing its corners. Nothing
 * here imports a module at run time until {@link loadServices} runs.
 */

/** The service other packs read selections through. */
export const SELECTION_SERVICE = 'worldedit:selection';

/** The version of {@link SELECTION_SERVICE}, which a pack asks for with a range such as `^1.0.0`. */
export const SELECTION_SERVICE_VERSION = '1.0.0';

/** The service's methods, each as the README lists it. */
export const SELECTION_SERVICE_METHODS = {
    get: {
        usage: 'get(playerId)',
        summary:
            'The box a player selected, as `{ dimension, min, max }` with both corners included, or `null` until they have set both corners.'
    },
    set: {
        usage: 'set(playerId, dimension, corner1, corner2)',
        summary: 'Selects a box for a player, such as an area they are about to edit.'
    },
    clear: { usage: 'clear(playerId)', summary: "Drops a player's selection." },
    wand: {
        usage: 'wand(playerId)',
        summary: 'Gives a player the wand. Returns whether it fit in their inventory. Call it outside before-events.'
    },
    fill: {
        usage: 'fill(dimension, corner1, corner2, pattern, done?)',
        summary:
            'Fills a box with a pattern over the next ticks, then calls `done` with `{ changed, skipped }`. Nobody can undo it. Throws for a pattern `//set` would refuse.'
    }
} as const;

/** What WorldEdit uses of `@jsprismarine/services`. */
export type Services = Pick<typeof import('@jsprismarine/services'), 'provide'>;

/** Loads `@jsprismarine/services`, or gives `undefined` on a server without it, such as Bedrock Dedicated Server. */
export const loadServices = async (): Promise<Services | undefined> => {
    try {
        return await import('@jsprismarine/services');
    } catch {
        return undefined;
    }
};
