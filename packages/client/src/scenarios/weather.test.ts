// @module-tag integration

/**
 * The weather's work on a flat world's plains: rain falling on an empty cauldron under the sky
 * fills it with water, a level at a time, through each ticking chunk's precipitation rolls. The
 * random tick speed is raised so the column the cauldron stands in comes up within a few hundred
 * ticks rather than hours.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** How far a player's eyes are above its feet. */
const EYE_HEIGHT = 1.62;

describe('rain-fills-cauldron', { tags: ['real-data'] }, () => {
    let jsp: LoopbackServer;

    beforeAll(async () => {
        jsp = await startLoopbackServer({ name: 'rain-fills-cauldron' });
    }, 900_000);

    afterAll(async () => {
        await jsp?.close();
    }, 60_000);

    it('fills an empty cauldron standing in the rain with water', async () => {
        // A player holds the chunk, which is what makes it tick.
        const player = await jsp.join('Watcher');
        const eyes = player.world.getPosition()!;
        const cauldron = {
            x: Math.floor(eyes.x) + 2,
            y: Math.floor(eyes.y - EYE_HEIGHT + 1e-3),
            z: Math.floor(eyes.z)
        };
        const world = jsp.server.getWorldManager().getEntryWorld();
        const level = () => world.loadedBlockAt(cauldron.x, cauldron.y, cauldron.z)?.states['fill_level'];

        expect((await jsp.command(`setblock ${cauldron.x} ${cauldron.y} ${cauldron.z} minecraft:cauldron`)).ran).toBe(
            true
        );
        expect((await jsp.command('gamerule randomTickSpeed 4096')).ran).toBe(true);
        expect((await jsp.command('weather rain')).ran).toBe(true);
        await jsp.until(() => level() === 0, 'the cauldron never stood');

        await jsp.until(() => (Number(level()) || 0) > 0, 'the rain never filled the cauldron', 4000);

        // At this speed one tick may hold more than one lucky roll on the column, each a level.
        expect(world.loadedBlockAt(cauldron.x, cauldron.y, cauldron.z)?.states['cauldron_liquid']).toBe('water');
    });
});
