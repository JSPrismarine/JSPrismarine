// @module-tag integration

/**
 * Split screen: a second local player joining through a client that is already in, as a console
 * adds one, played over a loopback pipe against a server stepped by hand.
 */
import { TextPacketType } from '@jsprismarine/protocol';
import TextPacket from '@jsprismarine/protocol/bedrock/packet/TextPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type SubClient from '../SubClient';
import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { leaveAndWait, wasShown } from './scenarioSupport.test-utils';

/** Chat typed by a split screen player. */
const chatFrom = (sourceName: string, message: string): TextPacket =>
    new TextPacket({
        type: TextPacketType.Chat,
        needsTranslation: false,
        sourceName,
        message,
        xuid: '',
        platformChatId: '',
        filtered: ''
    });

describe('split screen', () => {
    let jsp: LoopbackServer;

    beforeAll(async () => {
        jsp = await startLoopbackServer({ name: 'split-screen' });
    }, 120_000);

    afterAll(async () => {
        await jsp?.close();
    });

    /** The server's session for the online player with this name, if there is one. */
    const sessionNamed = (name: string) => jsp.server.getSessionManager().findSession({ name });

    /** Logs a split screen player in on `primary`, ticking until the server has spawned it. */
    const addPlayer = async (primary: LoopbackPlayer, subClientId: number, displayName: string): Promise<SubClient> => {
        const player = primary.client.subClient({ subClientId, displayName });
        let spawned = false;
        const joining = player.connect().then(() => {
            spawned = true;
        });
        await jsp.until(() => spawned, `${displayName} never spawned`, 200);
        await joining;
        return player;
    };

    it('joins a second local player as a player of its own, with its own chat', async () => {
        const steve = await jsp.join('SplitSteve');
        const alex = await addPlayer(steve, 1, 'SplitAlex');
        const heard: string[] = [];
        alex.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof TextPacket) heard.push(packet.getPacketData()?.message ?? '');
        });

        const alexSession = sessionNamed('SplitAlex');
        const steveSession = steve.session();
        expect(alexSession).not.toBeNull();
        expect(alexSession?.runtimeId).toBe(alex.getStartGame()?.runtimeEntityId);
        expect(alexSession?.runtimeId).not.toBe(steveSession?.runtimeId);
        expect(alexSession?.getPlayer()).not.toBe(steveSession?.getPlayer());

        await alex.send(chatFrom('SplitAlex', 'hello from the second screen'));
        await jsp.tick(2);

        // Both local players see the line; the primary's client reads only what is its own.
        expect(wasShown(steve, 'hello from the second screen')).toBe(true);
        expect(heard.some((line) => line.includes('hello from the second screen'))).toBe(true);

        await alex.disconnect();
        await jsp.until(() => sessionNamed('SplitAlex') === null, 'the split screen player never left');

        // The connection the two shared stays, and so does its own player.
        expect(steve.session()).toBe(steveSession);
        await leaveAndWait(jsp, steve);
    });

    it('takes the split screen players out when the client they share leaves', async () => {
        const steve = await jsp.join('SharedSteve');
        await addPlayer(steve, 1, 'SharedAlex');
        await addPlayer(steve, 2, 'SharedNoor');
        expect(sessionNamed('SharedAlex')).not.toBeNull();
        expect(sessionNamed('SharedNoor')).not.toBeNull();

        await leaveAndWait(jsp, steve);

        expect(sessionNamed('SharedAlex')).toBeNull();
        expect(sessionNamed('SharedNoor')).toBeNull();
    });
});
