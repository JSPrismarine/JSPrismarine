// @module-tag integration

/**
 * What players see of each other's equipped emotes: a player who equips emote pieces no player
 * equipped before is announced to every other player, by its runtime id, so their clients can
 * download them. A piece announced once is not announced again, and nobody is told of a list on
 * joining.
 */
import EmoteListPacket from '@jsprismarine/protocol/bedrock/packet/EmoteListPacket';
import UUID from '@jsprismarine/protocol/bedrock/wire/structures/UUID';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

const WAVE = '4c8ae710-df2e-47cd-814d-cc7bf21a3d67';
const CLAP = '9a469a61-c83b-4ba9-b507-bdbe64430582';
const BOW = 'ce5c0300-7f03-455d-aaf1-352e4927b54d';

/** One `EmoteList` a client was sent: whose list, and the pieces' uuids. */
interface HeardList {
    readonly runtimeId: bigint;
    readonly emotes: readonly string[];
}

let jsp: LoopbackServer;

beforeAll(async () => {
    jsp = await startLoopbackServer({ name: 'emotes' });
}, 60_000);

afterAll(async () => {
    await jsp?.close();
});

/** Every emote list `player`'s client is sent from now on. */
const listsHeardBy = (player: LoopbackPlayer): HeardList[] => {
    const heard: HeardList[] = [];
    player.client.on('packet', ({ packet }: DecodedPacket) => {
        const data = packet instanceof EmoteListPacket ? packet.getPacketData() : null;
        if (data !== null) heard.push({ runtimeId: data.runtimeId, emotes: data.emoteIds.map(String) });
    });
    return heard;
};

/** The player's runtime id, which its client names itself by. */
const runtimeIdOf = (player: LoopbackPlayer): bigint => player.client.getStartGame()?.runtimeEntityId ?? 0n;

/** Sends the player's equipped emotes, as its client does after it spawns, and lets a tick apply them. */
const equip = async (player: LoopbackPlayer, emotes: readonly string[]): Promise<void> => {
    await player.client.getSession().send(
        new EmoteListPacket({
            runtimeId: runtimeIdOf(player),
            emoteIds: emotes.map((emote) => UUID.fromString(emote))
        })
    );
    await jsp.tick(2);
};

describe('equipped-emotes', () => {
    it('announces each new emote piece once, to the other players only', async () => {
        const first = await jsp.join('Equipper');
        const heardByFirst = listsHeardBy(first);
        await equip(first, [WAVE, CLAP]);

        const second = await jsp.join('Latecomer');
        const heardBySecond = listsHeardBy(second);
        await jsp.tick(5);
        // Nothing on joining, though the first player's pieces were never announced to anybody.
        expect(heardBySecond).toEqual([]);

        await equip(second, [WAVE, BOW]);
        await jsp.until(() => heardByFirst.length > 0, 'the first player never heard the new piece');
        expect(heardByFirst).toEqual([{ runtimeId: runtimeIdOf(second), emotes: [BOW] }]);

        // Every piece was announced before, so nobody hears of these.
        await equip(first, [BOW, CLAP]);
        await jsp.tick(5);
        expect(heardBySecond).toEqual([]);
        expect(heardByFirst).toHaveLength(1);

        first.leave();
        second.leave();
        await jsp.tick();
    });
});
