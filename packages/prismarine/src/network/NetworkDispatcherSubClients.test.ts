import type { Logger } from '@jsprismarine/logger';
import { BatchCodec, TextPacketType } from '@jsprismarine/protocol';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import SubClientLoginPacket from '@jsprismarine/protocol/bedrock/packet/SubClientLoginPacket';
import TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import { describe, expect, it } from 'vitest';

import type { ServerEventBus } from '../events/ServerEvents';
import type PlayerSession from '../player/PlayerSession';
import type { ConnectionHandler } from '../player/context/ConnectionContext';
import type Server from '../Server';
import type { World } from '../world/World';
import SessionManager from '../SessionManager';
import { ManualTransport, settle } from '../testing/manualTransport.test.helper';
import { identityNamed } from '../testing/sessionIdentity.test.helper';
import { stub } from '../testing/stub.test.helper';
import ClientConnection from './ClientConnection';
import Codec2193 from './codec/Codec2193';
import NetworkDispatcher from './NetworkDispatcher';
import type PacketHandlerRegistry from './PacketHandlerRegistry';
import { PacketLogFilter } from './PacketLogFilter';
import type { SessionPhase } from './SessionPhase';
import SubClientConnection from './SubClientConnection';

/** A player session that records its leave under `name`, in no world. */
const sessionOf = (name: string, left: string[]): PlayerSession =>
    stub<PlayerSession>({
        identity: identityNamed(name),
        leave: () => void left.push(name),
        getWorld: () => stub<World>({ viewerOf: () => undefined })
    });

const text = (message: string): TextPacket =>
    new TextPacket({
        type: TextPacketType.Raw,
        needsTranslation: false,
        message,
        xuid: '',
        platformChatId: '',
        filtered: message
    });

/** One frame holding the packet, stamped as a client stamps a split screen player's packets. */
const frameFrom = (packet: NetworkPacket<unknown>, subClientId: number): Buffer => {
    packet.targetSubClientId = subClientId;
    packet.encode();
    return BatchCodec.uncompressed().encode([packet.getBuffer()]);
};

/**
 * A dispatcher over a manual transport whose connections are real, with one client connected and
 * its player in the phase given. Every packet's handler is a login-phase double that records the
 * connection it ran for, as the split screen player's login handler takes its connection.
 */
const connected = async (phase: SessionPhase) => {
    const transport = new ManualTransport();
    const sessions = new SessionManager();
    const debug: string[] = [];
    const logger = stub<Logger>({
        isEnabled: () => false,
        debug: (line) => void debug.push(String(line)),
        info: () => {},
        verbose: () => {},
        warn: () => {},
        error: () => {}
    });
    const handled: { name: string; connection: ClientConnection }[] = [];
    const handler: ConnectionHandler<unknown> = {
        phases: ['login'],
        lane: 'connection',
        handle: (packet, { connection }) => {
            if (packet instanceof TextPacket || packet instanceof SubClientLoginPacket) {
                handled.push({ name: packet.getName(), connection });
            }
        }
    };
    const left: string[] = [];
    const dispatcher = new NetworkDispatcher({
        transport,
        sessionManager: sessions,
        packetHandlerRegistry: stub<PacketHandlerRegistry>({ getHandler: () => handler }),
        events: stub<ServerEventBus>({ emit: async () => {} }),
        server: stub<Server>({ getTick: () => 0, getLogger: () => logger }),
        logger,
        logFilter: new PacketLogFilter(),
        createConnection: (transportConnection) => {
            const connection = new ClientConnection(transportConnection, logger);
            connection.codec = Codec2193;
            connection.phase = phase;
            connection.attachPlayerSession(sessionOf('Steve', left));
            return connection;
        }
    });
    const id = transport.connect('steve')!;
    await settle();
    const primary = sessions.get(id)!;
    const deliver = async (frame: Buffer): Promise<void> => {
        transport.frame('steve', frame);
        while (!dispatcher.isInboundSettled()) await settle();
        await settle();
    };
    return { transport, dispatcher, primary, handled, debug, deliver, left };
};

describe('network', () => {
    describe('NetworkDispatcher split screen players', () => {
        it("gives a split screen player's login a connection of its own, keyed by its sub-client id", async () => {
            const { primary, handled, deliver } = await connected('play');

            await deliver(frameFrom(new SubClientLoginPacket({ chainData: '{}', clientData: 'x' }), 1));

            const added = primary.getSubClient(1);
            expect(added).toBeInstanceOf(SubClientConnection);
            expect(added?.getPrimary()).toBe(primary);
            expect(handled).toEqual([{ name: 'SubClientLoginPacket', connection: added }]);
        });

        it("routes a split screen player's packets to its connection and the rest to the primary", async () => {
            const { primary, handled, deliver } = await connected('play');
            await deliver(frameFrom(new SubClientLoginPacket({ chainData: '{}', clientData: 'x' }), 2));
            const added = primary.getSubClient(2);
            // The primary is in play, so its own login-phase double drops what it sends.
            await deliver(frameFrom(text('from the primary'), 0));
            await deliver(frameFrom(text('from the split screen player'), 2));

            expect(handled.map(({ name, connection }) => [name, connection])).toEqual([
                ['SubClientLoginPacket', added],
                ['TextPacket', added]
            ]);
        });

        it('drops a packet from a split screen player that never logged in', async () => {
            const { primary, handled, debug, deliver } = await connected('play');

            await deliver(frameFrom(text('nobody'), 3));

            expect(handled).toEqual([]);
            expect(primary.getSubClient(3)).toBeUndefined();
            expect(debug.some((line) => line.includes('has no split screen player 3'))).toBe(true);
        });

        it('adds no split screen player to a connection whose own player is not in play', async () => {
            const { primary, handled, deliver } = await connected('resourcePacks');

            await deliver(frameFrom(new SubClientLoginPacket({ chainData: '{}', clientData: 'x' }), 1));

            expect(primary.getSubClient(1)).toBeUndefined();
            expect(handled).toEqual([]);
        });

        it('takes a split screen player that left out as its next input, and keeps the primary', async () => {
            const { dispatcher, primary, deliver } = await connected('play');
            await deliver(frameFrom(new SubClientLoginPacket({ chainData: '{}', clientData: 'x' }), 1));
            const added = primary.getSubClient(1)!;
            const left: string[] = [];
            added.attachPlayerSession(sessionOf('Alex', left));

            added.forceDisconnect();
            expect(left).toEqual([]);
            dispatcher.admitInputs();
            await settle();

            expect(left).toEqual(['Alex']);
            expect(primary.getSubClient(1)).toBeUndefined();
            expect(primary.getPlayerSession()).not.toBeNull();
        });

        it("takes the split screen players out with the primary when the client's connection closes", async () => {
            const { transport, dispatcher, primary, deliver, left } = await connected('play');
            await deliver(frameFrom(new SubClientLoginPacket({ chainData: '{}', clientData: 'x' }), 1));
            const added = primary.getSubClient(1)!;
            added.attachPlayerSession(sessionOf('Alex', left));

            transport.disconnect('steve', 'client disconnect');
            await settle();
            dispatcher.admitInputs();
            await settle();

            expect(left).toEqual(['Alex', 'Steve']);
            expect(primary.getSubClient(1)).toBeUndefined();
        });
    });
});
