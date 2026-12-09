// @module-tag integration

/**
 * A player in powder snow is slowed as the cold reaches it: the server sends the player its
 * movement with powder snow's slowdown, a lower value with a modifier to a Bedrock client and
 * Java's `minecraft:powder_snow` modifier to a Java client, and the plain movement again once the
 * player is warm.
 */
import { UpdateAttributes } from '@jsprismarine/protocol/java/packet/play';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** A player's movement speed with nothing on it, as the 32-bit float a Bedrock client reads. */
const PLAIN_MOVEMENT = Math.fround(0.1);

/** Fills the blocks a player stands in, and the one above them, with `block`. */
const fillAround = async (loopback: LoopbackServer, name: string, block: string): Promise<void> => {
    expect((await loopback.command(`execute at ${name} run fill ~ ~ ~ ~ ~2 ~ ${block}`)).ran).toBe(true);
};

describe('a player in powder snow', () => {
    let loopback: LoopbackServer;
    let steve: LoopbackPlayer;
    let alex: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'powder-snow',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        steve = await loopback.join('Steve');
        alex = await loopback.joinJava('Alex');
        for (const name of ['Steve', 'Alex'])
            expect((await loopback.command(`gamemode survival ${name}`)).ran).toBe(true);
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('is shown a lower movement on Bedrock, and the plain one again once it warms', async () => {
        await fillAround(loopback, 'Steve', 'minecraft:powder_snow');
        await loopback.until(
            () => (steve.world.attribute('minecraft:movement') ?? PLAIN_MOVEMENT) < PLAIN_MOVEMENT,
            "Steve's client was never shown the slowdown"
        );

        await fillAround(loopback, 'Steve', 'minecraft:air');
        await loopback.until(
            () => steve.world.attribute('minecraft:movement') === PLAIN_MOVEMENT,
            "Steve's client was never shown the plain movement again"
        );
    });

    it("is sent Java's powder_snow modifier on its movement speed", async () => {
        const slowed = alex.next(UpdateAttributes, ({ attributes }) =>
            attributes.some(
                ({ attribute, modifiers }) =>
                    attribute === 'minecraft:movement_speed' &&
                    modifiers.some(({ id }) => id === 'minecraft:powder_snow')
            )
        );
        let shown: Awaited<typeof slowed> | undefined;
        void slowed.then((packet) => {
            shown = packet;
        });
        await fillAround(loopback, 'Alex', 'minecraft:powder_snow');
        await loopback.untilJava(() => shown !== undefined, "Alex's client was never sent the slowdown");

        const speed = shown?.attributes.find(({ attribute }) => attribute === 'minecraft:movement_speed');
        const modifier = speed?.modifiers.find(({ id }) => id === 'minecraft:powder_snow');
        expect(speed?.base).toBeCloseTo(0.1);
        expect(modifier?.operation).toBe('add_value');
        expect(modifier?.amount).toBeLessThan(0);
    });
});
