// @module-tag integration

/**
 * A Java Edition client and the world border: it is shown its dimension's border as it joins, and
 * each change `/worldborder` makes to it after.
 */
import {
    InitializeBorder,
    SetBorderCenter,
    SetBorderLerpSize,
    SetBorderSize,
    SetBorderWarningDistance
} from '@jsprismarine/protocol/java/packet/play';
import type { JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-world-border', () => {
    let loopback: LoopbackServer;
    let java: JavaClient;
    let joined: Promise<JavaPayload<typeof InitializeBorder>> | undefined;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-world-border',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        // Watched from before the connection, since the border comes with the join.
        java = await loopback.joinJava('Warden', {
            beforeConnect: (client) => {
                joined = client.next(InitializeBorder);
            }
        });
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /** Waits for a packet the client is expected to receive, stepping the server meanwhile. */
    const untilReceived = async <T>(waiting: Promise<T>, failure: string): Promise<T> => {
        let received: { readonly value: T } | undefined;
        void waiting.then((value) => {
            received = { value };
        });
        await loopback.untilJava(() => received !== undefined, failure);
        return received!.value;
    };

    it("is shown its dimension's border as it joins", async () => {
        const border = await untilReceived(joined!, 'the border never came with the join');
        expect(border).toMatchObject({
            newCenterX: 0,
            newCenterZ: 0,
            oldSize: 59_999_968,
            newSize: 59_999_968,
            lerpTime: 0n,
            newAbsoluteMaxSize: 29_999_984,
            warningBlocks: 5,
            warningTime: 300
        });
    });

    it('is shown each change /worldborder makes', async () => {
        const center = java.next(SetBorderCenter);
        const centered = await loopback.command('worldborder center 8.5 -8.5', 'java');
        expect(centered.messages).toEqual(['Set the center of the world border to 8.50, -8.50']);
        expect(await untilReceived(center, 'the center never came')).toEqual({ newCenterX: 8.5, newCenterZ: -8.5 });

        const shrinking = java.next(SetBorderLerpSize);
        // Java answers with how far the size moved, which is negative here, so the console's
        // `ran` reads false; the feedback says it ran.
        expect((await loopback.command('worldborder set 64 5s', 'java')).messages).toEqual([
            'Shrinking the world border to 64.0 block(s) wide over 5.00 second(s)'
        ]);
        expect(await untilReceived(shrinking, 'the shrinking border never came')).toEqual({
            oldSize: 59_999_968,
            newSize: 64,
            lerpTime: 100n
        });

        const sized = java.next(SetBorderSize);
        expect((await loopback.command('worldborder set 32', 'java')).messages).toEqual([
            'Set the world border to 32.0 block(s) wide'
        ]);
        expect(await untilReceived(sized, 'the new size never came')).toEqual({ size: 32 });

        const warned = java.next(SetBorderWarningDistance);
        expect((await loopback.command('worldborder warning distance 3', 'java')).ran).toBe(true);
        expect(await untilReceived(warned, 'the warning distance never came')).toEqual({ warningBlocks: 3 });

        expect((await loopback.command('worldborder get', 'java')).messages).toEqual([
            'The world border is currently 32 block(s) wide'
        ]);
    });
});
