// @module-tag integration

/**
 * Java Edition clients and step sounds: a client hears another player walk across the grass, a
 * step each time six tenths of the walk passes the next whole block, as Java's
 * `Entity.playStepSound` plays it on the server, and the walker's own client is sent none, since
 * it plays its own steps.
 */
import { Sound } from '@jsprismarine/protocol/java/packet/play';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The step sound of a flat world's grass. */
const GRASS_STEP = 'minecraft:block.grass.step';

describe('java-step-sounds', () => {
    let loopback: LoopbackServer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-step-sounds',
            config: {
                'java-enabled': true,
                'java-port': 0,
                'view-distance': 4,
                worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
            }
        });
        await loopback.command('gamerule doMobSpawning false');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /**
     * Counts the grass steps a client is sent from now on: a wait for a sound that never comes,
     * which sees every one, and ends with the connection.
     */
    const countSteps = (java: JavaClient): (() => number) => {
        let steps = 0;
        java.next(Sound, ({ sound }) => {
            if (sound.id === GRASS_STEP) steps += 1;
            return false;
        }).catch(() => {});
        return () => steps;
    };

    it("hears another player's steps on the grass, and the walker is sent none of its own", async () => {
        const walker = await loopback.joinJava('Walker');
        const listener = await loopback.joinJava('Listener');
        const heard = countSteps(listener);
        const ownHeard = countSteps(walker);
        const from = walker.getPose()!;

        // Six blocks east, a quarter of a block a move: 3.6 blocks of `moveDist`, three steps.
        for (let stride = 1; stride <= 24; stride += 1) {
            walker.move({ x: from.x + stride * 0.25 });
            await loopback.tick();
        }
        await loopback.untilJava(() => heard() >= 3, 'the listener never heard three steps');
        // A few more ticks, for any step sent twice to arrive.
        for (let tick = 0; tick < 5; tick += 1) await loopback.tick();

        expect(heard()).toBe(3);
        expect(ownHeard()).toBe(0);
    });
});
