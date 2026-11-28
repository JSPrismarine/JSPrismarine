/**
 * The resource pack exchange with a Java client: the server pushes its converted pack during
 * configuration and waits for the client's answer before it finishes, as vanilla's
 * `ServerResourcePackConfigurationTask` does, and pushes a new pack in play when the installed
 * packs change.
 */
import {
    ConfigurationDisconnect,
    ConfigurationResourcePackPush,
    ConfigurationResourcePackResponse,
    FinishConfiguration,
    isTerminalResourcePackAction,
    JavaResourcePackAction
} from '@jsprismarine/protocol/java/packet/configuration';
import {
    PlayDisconnect,
    PlayResourcePackPop,
    PlayResourcePackPush,
    PlayResourcePackResponse
} from '@jsprismarine/protocol/java/packet/play';

import type { JavaResourcePack } from '../../resourcePacks/JavaResourcePacks';
import type { JavaConnection } from './JavaConnection';
import type { JavaContext, JavaPacketHandler } from './handler/JavaPacketHandler';
import { javaHandler } from './handler/JavaPacketHandler';

/** Where a client reached the server, as its handshake names it: the address and port it dialed. */
export interface JavaServerAddress {
    readonly host: string;
    readonly port: number;
}

/** The converted resource pack a server offers its Java clients. */
export interface JavaResourcePackOffer {
    /** The packs to offer now, in push order: bottom first. */
    current(): Promise<readonly JavaResourcePack[]>;
    /** The URL a client that reached the server at an address downloads a pack from. */
    urlOf(pack: JavaResourcePack, address: JavaServerAddress | undefined): string;
    /** Whether a player must take the pack, which `texturepack-required` says for both editions. */
    required(): boolean;
}

/**
 * What a connection's client has of the server's packs: the ones it was pushed, in push order,
 * which it loads in that order, the ones it has not answered yet, and the ones it loaded.
 */
export interface JavaResourcePackState {
    pushed: readonly JavaResourcePack[];
    readonly pending: Map<string, JavaResourcePack>;
    readonly loaded: Map<string, JavaResourcePack>;
}

/** A connection's pack state, made empty the first time. */
const stateOf = (connection: JavaConnection): JavaResourcePackState => {
    connection.resourcePack ??= { pushed: [], pending: new Map(), loaded: new Map() };
    return connection.resourcePack;
};

/** The key the vanilla client words a declined required pack with. */
const DECLINED_REQUIRED = { translate: 'multiplayer.requiredTexturePrompt.disconnect' } as const;

/**
 * Sends `Finish Configuration`, after which the client acknowledges and enters play. The
 * configuration keep-alive stops here rather than at the acknowledgement: the client reads every
 * packet after this one as a play packet, so a configuration `Keep Alive` sent before the
 * acknowledgement arrives reaches it as play's packet 4, `Acknowledge Block Change`, which it
 * cannot read, and it drops the connection.
 */
const finishConfiguration = (connection: JavaConnection): void => {
    connection.keepAlive?.stop();
    connection.send(FinishConfiguration, {});
    connection.configured = true;
};

/** Pushes packs in order, each waiting for the client's answer. */
const push = (
    connection: JavaConnection,
    offer: JavaResourcePackOffer,
    packs: readonly JavaResourcePack[],
    definition: typeof ConfigurationResourcePackPush | typeof PlayResourcePackPush
): void => {
    const state = stateOf(connection);
    for (const pack of packs) {
        state.pending.set(pack.id, pack);
        connection.send(definition, {
            id: pack.id,
            url: offer.urlOf(pack, connection.address),
            hash: pack.sha1,
            required: offer.required(),
            prompt: null
        });
    }
};

/**
 * Ends configuration, pushing the server's packs first when it has any, bottom first, so the
 * client downloads them before it joins. The last answer then finishes the configuration.
 */
export const offerResourcePackOrFinish = async ({ connection, services }: JavaContext): Promise<void> => {
    const offer = services.options.resourcePacks;
    const packs =
        (await offer?.current().catch((error: unknown) => {
            services.options.log.warn(`No Java resource pack to offer: ${String(error)}`);
            return undefined;
        })) ?? [];
    if (offer === undefined || packs.length === 0) {
        finishConfiguration(connection);
        return;
    }
    stateOf(connection).pushed = packs;
    push(connection, offer, packs, ConfigurationResourcePackPush);
};

/**
 * Applies the client's final answer about a pack it was pushed: a loaded pack is one it has. A
 * declined pack the server requires ends the connection, as vanilla's server does; any other
 * answer, a failed download included, lets the player go on without it.
 *
 * @returns Whether the connection stays open.
 */
const answered = (
    connection: JavaConnection,
    pack: JavaResourcePack,
    action: JavaResourcePackAction,
    { services }: JavaContext
): boolean => {
    const state = stateOf(connection);
    state.pending.delete(pack.id);
    if (action === JavaResourcePackAction.SuccessfullyLoaded) {
        state.loaded.set(pack.id, pack);
        return true;
    }
    services.options.log.debug(
        `${connection.profile?.name ?? `Java connection ${connection.transport.id}`} answered resource pack ${pack.id} with ${JavaResourcePackAction[action]}`
    );
    return !(action === JavaResourcePackAction.Declined && services.options.resourcePacks?.required() === true);
};

/** The pending pack an answer is about, when it is a final answer. */
const answeredPack = (
    connection: JavaConnection,
    id: string,
    action: JavaResourcePackAction
): JavaResourcePack | undefined =>
    isTerminalResourcePackAction(action) ? connection.resourcePack?.pending.get(id) : undefined;

/**
 * Removes the packs the client loaded that the server no longer pushes, once every pack it was
 * pushed has its answer: until then the old packs draw what the new ones do not yet.
 */
const popStale = (connection: JavaConnection): void => {
    const state = stateOf(connection);
    if (state.pending.size > 0) return;
    const kept = new Set(state.pushed.map(({ id }) => id));
    for (const id of [...state.loaded.keys()]) {
        if (kept.has(id)) continue;
        state.loaded.delete(id);
        connection.send(PlayResourcePackPop, { id });
    }
};

/** The answers to the pushed packs, in both phases. */
export const RESOURCE_PACK_HANDLERS: readonly JavaPacketHandler[] = [
    javaHandler(ConfigurationResourcePackResponse, async ({ id, action }, context) => {
        const { connection } = context;
        const pack = answeredPack(connection, id, action);
        if (pack === undefined) return;
        if (!answered(connection, pack, action, context)) {
            connection.send(ConfigurationDisconnect, { reason: DECLINED_REQUIRED });
            return connection.close();
        }
        if (stateOf(connection).pending.size === 0) finishConfiguration(connection);
    }),
    javaHandler(PlayResourcePackResponse, async ({ id, action }, context) => {
        const { connection } = context;
        const pack = answeredPack(connection, id, action);
        if (pack === undefined) return;
        if (!answered(connection, pack, action, context)) {
            connection.send(PlayDisconnect, { reason: DECLINED_REQUIRED });
            return connection.close();
        }
        popStale(connection);
    })
];

/**
 * Brings a client in play up to the server's current packs. The packs that did not change and sit
 * below every one that did stay as they are; from the first that changed, every pack is pushed
 * again in order, since the client puts the last push on top. The packs the server no longer has
 * go once the client has answered every push, and a pack still downloading that the server no
 * longer wants goes at once.
 */
export const updateResourcePack = async (connection: JavaConnection, offer: JavaResourcePackOffer): Promise<void> => {
    const packs = await offer.current();
    const state = stateOf(connection);
    const wanted = new Set(packs.map(({ id }) => id));
    // A pack still downloading that the server no longer wants goes now: its answer would load it.
    for (const id of [...state.pending.keys()]) {
        if (wanted.has(id)) continue;
        state.pending.delete(id);
        connection.send(PlayResourcePackPop, { id });
    }
    let unchanged = 0;
    while (unchanged < packs.length && state.pushed[unchanged]?.id === packs[unchanged]?.id) unchanged++;
    state.pushed = packs;
    const changed = packs.slice(unchanged).filter(({ id }) => !state.pending.has(id));
    if (changed.length > 0) push(connection, offer, changed, PlayResourcePackPush);
    popStale(connection);
};
