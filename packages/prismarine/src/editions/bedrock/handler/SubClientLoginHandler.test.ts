import { OfflineAuthProvider } from '@jsprismarine/auth';
import type { Logger } from '@jsprismarine/logger';
import { DisconnectReason } from '@jsprismarine/minecraft';
import type { InetAddress } from '@jsprismarine/raknet';
import { PlayStatus, PlayStatusPacket } from '@jsprismarine/protocol';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import SubClientLoginPacket from '@jsprismarine/protocol/bedrock/packet/SubClientLoginPacket';
import { describe, expect, it } from 'vitest';

import type AllowList from '../../../allowlist/AllowList';
import type BanManager from '../../../ban/BanManager';
import type { Config } from '../../../config/Config';
import type { AccountLinks } from '../../../identity/AccountLinks';
import type { UserCache } from '../../../identity/UserCache';
import Codec2193 from '../../../network/codec/Codec2193';
import type ClientConnection from '../../../network/ClientConnection';
import type { PermissionManager } from '../../../permission/PermissionManager';
import type PlayerSession from '../../../player/PlayerSession';
import type { ConnectionContext, LoginServices } from '../../../player/context/ConnectionContext';
import type { InputContext } from '../../../player/context/HandlerContext';
import type { PlayerIdentity } from '../../../playerIdentity';
import SessionManager from '../../../SessionManager';
import { stub } from '../../../testing/stub.test.helper';
import SubClientLoginHandler from './SubClientLoginHandler';

/** A split screen player's login, as a client signed out of Xbox sends it. */
const subClientLogin = async (displayName: string): Promise<SubClientLoginPacket> => {
    const credentials = await new OfflineAuthProvider({ displayName }).createLoginCredentials({
        serverAddress: '127.0.0.1:19132',
        protocolVersion: Codec2193.protocolVersion
    });
    return new SubClientLoginPacket({ chainData: credentials.chainData, clientData: credentials.clientData });
};

/** What the handler did with the login: what it sent, who it built, and the inputs it held. */
interface Outcome {
    readonly sent: NetworkPacket<unknown>[];
    readonly disconnects: DisconnectReason[];
    readonly prepared: PlayerIdentity[];
    readonly inputs: ClientConnection[];
}

/** A split screen player's connection logging in, on a server with online mode off. */
const loggingIn = (): { context: ConnectionContext; outcome: Outcome } => {
    const outcome: Outcome = { sent: [], disconnects: [], prepared: [], inputs: [] };
    const connection = stub<ClientConnection>({
        codec: Codec2193,
        getAddress: () => stub<InetAddress>({ toToken: () => 'token' }),
        sendDataPacket: async (packet) => void outcome.sent.push(packet),
        disconnect: async (_reason, _hide, code) => void outcome.disconnects.push(code ?? DisconnectReason.DISCONNECTED)
    });
    const login: LoginServices = {
        sessions: new SessionManager(),
        bans: stub<BanManager>({ isBanned: () => false, claimLegacy: async () => false }),
        allowList: stub<AllowList>({ allows: () => true, ignoresPlayerLimit: () => false }),
        permissions: stub<PermissionManager>({ claimLegacy: () => false, isOp: () => false }),
        users: stub<UserCache>({ remember: () => {} }),
        links: stub<AccountLinks>({ resolve: (account) => account }),
        players: {
            prepare: async (_connection, account) => {
                outcome.prepared.push(account);
                return stub<PlayerSession>({ identity: account });
            }
        },
        resourcePacks: { packs: async () => [], hasAddonPacks: () => false, subpacks: async () => new Map() },
        removeAsInput: async () => {},
        applyAsInput: async (held: ClientConnection, _apply: (context: InputContext) => void) =>
            void outcome.inputs.push(held)
    };
    const context: ConnectionContext = {
        connection,
        log: stub<Logger>({ warn: () => {}, debug: () => {} }),
        config: stub<Config>({ getOnlineMode: () => false, getMaxPlayers: () => 4 }),
        protocols: { accepted: [], releases: [], codecFor: () => undefined },
        login
    };
    return { context, outcome };
};

describe('SubClientLoginHandler', () => {
    it('builds the player and starts its join as an input, with no resource pack exchange', async () => {
        const { context, outcome } = loggingIn();

        await new SubClientLoginHandler().handle(await subClientLogin('Alex'), context);

        expect(outcome.prepared.map(({ name }) => name)).toEqual(['Alex']);
        // Protocols 2193, 2225 and 2259's pinned servers follow the login with `StartGame`, and
        // offer a split screen player no resource packs.
        expect(outcome.sent.map((packet) => packet.getName())).toEqual(['PlayStatusPacket']);
        const status = outcome.sent[0];
        expect(status instanceof PlayStatusPacket && status.getPacketData()?.status).toBe(PlayStatus.LoginSuccess);
        expect(outcome.inputs).toEqual([context.connection]);
    });

    it('refuses a login that names no player, as a primary login is refused', async () => {
        const { context, outcome } = loggingIn();

        await new SubClientLoginHandler().handle(await subClientLogin(''), context);

        expect(outcome.disconnects).toEqual([DisconnectReason.INVALID_PLAYER]);
        expect(outcome.prepared).toEqual([]);
        expect(outcome.inputs).toEqual([]);
    });
});
