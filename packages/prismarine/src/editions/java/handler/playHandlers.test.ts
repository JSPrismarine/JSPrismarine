import { describe, expect, it } from 'vitest';

import type { JavaPacketDefinition } from '@jsprismarine/protocol/java/packet/JavaPacket';
import {
    ChatCommand,
    ChatCommandSigned,
    ChatMessage,
    MovePlayerPos,
    MovePlayerPosRot,
    MovePlayerRot,
    MoveVehicleServerbound,
    PlayDisconnect
} from '@jsprismarine/protocol/java/packet/play';

import type { Intent, IntentKind } from '../../../input/Intent';
import type PlayerSession from '../../../player/PlayerSession';
import { stub } from '../../../testing/stub.test.helper';
import type { JavaConnection } from '../JavaConnection';
import type { JavaLoginOptions, JavaWorldHost } from '../JavaConnections';
import type { JavaPlayers } from '../javaPlayers';
import type { JavaContext, JavaServices } from './JavaPacketHandler';
import { PLAY_HANDLERS } from './playHandlers';

/** A player in play, with the intents its packets queue, what it is sent and whether it was hung up on. */
const inPlay = () => {
    const intents: Intent<IntentKind>[] = [];
    const sent: { readonly packet: string; readonly value: unknown }[] = [];
    let closed = 0;
    const pose = { x: 8.5, y: -60, z: 8.5, yaw: 0, pitch: 0, onGround: true };
    const connection = stub<JavaConnection>({
        session: stub<PlayerSession>({}),
        pose,
        send: (definition: JavaPacketDefinition, value: unknown) => void sent.push({ packet: definition.name, value }),
        close: async () => void closed++,
        queue: () => {}
    });
    const world = stub<JavaWorldHost>({
        players: stub<JavaPlayers>({ intent: async (_session, intent) => void intents.push(intent) })
    });
    const context: JavaContext = {
        connection,
        services: stub<JavaServices>({ options: stub<JavaLoginOptions>({ world }) })
    };
    const handle = async (packet: JavaPacketDefinition, payload: Readonly<Record<string, unknown>>) => {
        const handler = PLAY_HANDLERS.find((candidate) => candidate.packet === packet);
        await handler?.handle(payload, context);
    };
    return { intents, sent, pose, handle, closed: () => closed };
};

/** What a client hung up on with `key` was told. */
const disconnectedWith = (key: string) => [{ packet: PlayDisconnect.name, value: { reason: { translate: key } } }];

const chatLine = (message: string) => ({
    message,
    timestamp: 0n,
    salt: 0n,
    signature: null,
    lastSeenOffset: 0,
    acknowledged: Buffer.alloc(3),
    checksum: 0
});

describe('Java play handlers', () => {
    describe('chat', () => {
        it('relays a line of plain characters', async () => {
            const { intents, sent, handle } = inPlay();

            await handle(ChatMessage, chatLine('hello there'));

            expect(intents).toEqual([{ kind: 'chat', message: 'hello there' }]);
            expect(sent).toEqual([]);
        });

        for (const [what, message] of [
            ['a newline', 'hi\n<admin> server is down'],
            ['a formatting code', '§chello'],
            ['a control character', 'a\u0007b'],
            ['the delete character', 'a\u007fb']
        ] as const) {
            it(`hangs up on a line with ${what}, as vanilla does, and relays none of it`, async () => {
                const { intents, sent, handle, closed } = inPlay();

                await handle(ChatMessage, chatLine(message));

                expect(intents).toEqual([]);
                expect(sent).toEqual(disconnectedWith('multiplayer.disconnect.illegal_characters'));
                expect(closed()).toBe(1);
            });
        }

        it('hangs up on a command with an illegal character, signed or not, and runs neither', async () => {
            const unsigned = inPlay();
            await unsigned.handle(ChatCommand, { command: 'say hi\nthere' });
            expect(unsigned.intents).toEqual([]);
            expect(unsigned.sent).toEqual(disconnectedWith('multiplayer.disconnect.illegal_characters'));

            const signed = inPlay();
            await signed.handle(ChatCommandSigned, {
                command: 'msg Alex §khi',
                timestamp: 0n,
                salt: 0n,
                argumentSignatures: [],
                lastSeenOffset: 0,
                acknowledged: Buffer.alloc(3),
                checksum: 0
            });
            expect(signed.intents).toEqual([]);
            expect(signed.sent).toEqual(disconnectedWith('multiplayer.disconnect.illegal_characters'));
        });

        it('runs a command of plain characters', async () => {
            const { intents, sent, handle } = inPlay();

            await handle(ChatCommand, { command: 'say hi' });

            expect(intents).toEqual([{ kind: 'runCommand', command: 'say hi' }]);
            expect(sent).toEqual([]);
        });

        it('keeps the slash a command name starts with, which the client sends after dropping its own', async () => {
            const { intents, handle } = inPlay();

            await handle(ChatCommand, { command: '/set stone' });

            expect(intents).toEqual([{ kind: 'runCommand', command: '//set stone' }]);
        });
    });

    describe('movement', () => {
        for (const [what, packet, payload] of [
            ['a NaN coordinate', MovePlayerPos, { x: Number.NaN, y: -60, z: 8.5, flags: 0 }],
            ['an infinite coordinate', MovePlayerPos, { x: 8.5, y: Number.POSITIVE_INFINITY, z: 8.5, flags: 0 }],
            ['a NaN yaw', MovePlayerRot, { yaw: Number.NaN, pitch: 0, flags: 0 }],
            [
                'an infinite pitch',
                MovePlayerPosRot,
                { x: 8.5, y: -60, z: 8.5, yaw: 0, pitch: Number.NEGATIVE_INFINITY, flags: 0 }
            ]
        ] as const) {
            it(`hangs up on a move with ${what} and leaves the pose as it was`, async () => {
                const { intents, sent, pose, handle, closed } = inPlay();
                const before = { ...pose };

                await handle(packet, payload);

                expect(pose).toEqual(before);
                expect(intents).toEqual([]);
                expect(sent).toEqual(disconnectedWith('multiplayer.disconnect.invalid_player_movement'));
                expect(closed()).toBe(1);
            });
        }

        it('moves the player for a move of finite numbers', async () => {
            const { intents, sent, pose, handle } = inPlay();

            await handle(MovePlayerPos, { x: 9.5, y: -60, z: 8.5, flags: 0 });

            expect(pose.x).toBe(9.5);
            expect(intents.map(({ kind }) => kind)).toEqual(['move']);
            expect(sent).toEqual([]);
        });

        it('hangs up on a vehicle move with a coordinate or an angle that is not finite', async () => {
            for (const bad of [{ x: Number.NaN }, { z: Number.POSITIVE_INFINITY }, { yaw: Number.NaN }]) {
                const { intents, sent, handle } = inPlay();

                await handle(MoveVehicleServerbound, { x: 1, y: 2, z: 3, yaw: 0, pitch: 0, onGround: false, ...bad });

                expect(intents).toEqual([]);
                expect(sent).toEqual(disconnectedWith('multiplayer.disconnect.invalid_vehicle_movement'));
            }
        });

        it('steers a vehicle for a vehicle move of finite numbers', async () => {
            const { intents, sent, handle } = inPlay();

            await handle(MoveVehicleServerbound, { x: 1, y: 2, z: 3, yaw: 90, pitch: 0, onGround: false });

            expect(intents).toEqual([
                { kind: 'moveVehicle', position: { x: 1, y: 2, z: 3 }, yaw: 90, pitch: 0, onGround: false }
            ]);
            expect(sent).toEqual([]);
        });
    });
});
