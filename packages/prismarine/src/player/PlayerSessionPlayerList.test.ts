import { describe, expect, it, vi } from 'vitest';
import * as MinecraftSession from '../network/MinecraftSession';

const broadcastSharedBatches = vi.spyOn(MinecraftSession, 'broadcastSharedBatches').mockResolvedValue(undefined);

import { stub } from '../testing/stub.test.helper';
import type ClientConnection from '../network/ClientConnection';
import type Server from '../Server';
import type SessionManager from '../SessionManager';
import PlayerSession from './PlayerSession';
import { BedrockPresenter } from '../editions/bedrock/presenter/BedrockPresenter';
import { JavaPresenter } from '../editions/java/JavaPresenter';
import type { ShownPlayer } from '../world/ShownPlayer';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';

const makeShown = (name: string, uuid: string): ShownPlayer =>
    stub<ShownPlayer>({
        getUUID: () => UUID.fromString(uuid),
        getName: () => name,
        getRuntimeId: () => 1n,
        xuid: '',
        platformChatId: '',
        device: null,
        skin: stub()
    });

describe('PlayerSession player list', () => {
    it('sends Bedrock player list packets only to Bedrock sessions and updates Java sessions by name', async () => {
        broadcastSharedBatches.mockClear();

        const bedrockConnection = stub<ClientConnection>({
            sendDataPacket: async () => {},
            codec: stub<ClientConnection['codec']>({ protocolVersion: 0 }),
            compressionAlgorithm: 0,
            compressionThreshold: 256
        });
        const bedrockSession = stub<PlayerSession>({
            presenter: new BedrockPresenter(bedrockConnection),
            getConnection: () => bedrockConnection
        });

        const uuid = '00000000-0000-0000-0000-000000000001';
        const javaSent: Array<{ name: string; value: unknown }> = [];
        const javaPresenter = new JavaPresenter((definition, value) => {
            javaSent.push({ name: definition.name, value });
        }, 7n);
        // Mark the player as listed so setListedName is not ignored.
        javaPresenter.listOwnProfile({ uuid, name: 'Steve' });
        javaSent.length = 0;

        const javaSession = stub<PlayerSession>({
            presenter: javaPresenter,
            getConnection: () => stub<ClientConnection>()
        });

        const playerList = new Map();
        const sessionManager = stub<SessionManager>({
            getPlayerList: () => playerList,
            getSessions: () => [bedrockSession, javaSession]
        });
        const server = stub<Server>({
            getSessionManager: () => sessionManager,
            getConfig: () => stub<ReturnType<Server['getConfig']>>({ getPacketCompressionLevel: () => 7 }),
            getLogger: () => stub<ReturnType<Server['getLogger']>>({ error: vi.fn() })
        });

        const session: PlayerSession = Object.assign(Object.create(PlayerSession.prototype), {
            server,
            identity: { uuid, name: 'Steve' },
            shown: () => makeShown('Steve', uuid),
            own: () => ({ getUUID: () => UUID.fromString(uuid), getName: () => 'Steve' })
        });

        // Seed the list as addToPlayerList would.
        playerList.set(uuid, {
            uuid: UUID.fromString(uuid),
            runtimeId: 1n,
            name: 'Steve',
            xuid: '',
            platformChatId: '',
            buildPlatform: 0,
            skin: stub()
        });

        await session.setPlayerListName('Renamed');

        expect(broadcastSharedBatches).toHaveBeenCalledTimes(2);
        for (const [connections] of vi.mocked(broadcastSharedBatches).mock.calls) {
            expect(connections).toHaveLength(1);
            expect(connections[0]).toBe(bedrockConnection);
        }

        expect(javaSent).toEqual([
            {
                name: 'Player Info Update (display name)',
                value: {
                    actions: 0x20,
                    players: [{ uuid, displayName: 'Renamed' }]
                }
            }
        ]);
    });

    it('sends no Bedrock broadcast when there are no Bedrock sessions', async () => {
        broadcastSharedBatches.mockClear();

        const uuid = '00000000-0000-0000-0000-000000000002';
        const javaSent: Array<{ name: string; value: unknown }> = [];
        const javaPresenter = new JavaPresenter((definition, value) => {
            javaSent.push({ name: definition.name, value });
        }, 7n);
        javaPresenter.listOwnProfile({ uuid, name: 'Alex' });
        javaSent.length = 0;

        const javaSession = stub<PlayerSession>({
            presenter: javaPresenter,
            getConnection: () => stub<ClientConnection>()
        });

        const playerList = new Map();
        const sessionManager = stub<SessionManager>({
            getPlayerList: () => playerList,
            getSessions: () => [javaSession]
        });
        const server = stub<Server>({
            getSessionManager: () => sessionManager,
            getConfig: () => stub<ReturnType<Server['getConfig']>>({ getPacketCompressionLevel: () => 7 }),
            getLogger: () => stub<ReturnType<Server['getLogger']>>({ error: vi.fn() })
        });

        const session: PlayerSession = Object.assign(Object.create(PlayerSession.prototype), {
            server,
            identity: { uuid, name: 'Alex' },
            shown: () => makeShown('Alex', uuid),
            own: () => ({ getUUID: () => UUID.fromString(uuid), getName: () => 'Alex' })
        });
        playerList.set(uuid, {
            uuid: UUID.fromString(uuid),
            runtimeId: 1n,
            name: 'Alex',
            xuid: '',
            platformChatId: '',
            buildPlatform: 0,
            skin: stub()
        });

        await session.setPlayerListName('Renamed');

        expect(broadcastSharedBatches).not.toHaveBeenCalled();
        expect(javaSent).toEqual([
            {
                name: 'Player Info Update (display name)',
                value: {
                    actions: 0x20,
                    players: [{ uuid, displayName: 'Renamed' }]
                }
            }
        ]);
    });
});
