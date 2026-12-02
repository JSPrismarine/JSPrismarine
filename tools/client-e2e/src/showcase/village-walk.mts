/** The README's first gif: a view over a village of the noise-generated Overworld at dusk. */
import type { Scenario } from '../scenario.mts';
import { lookTo, standAt } from '../scenario.mts';
import { recordClip, toggleHud } from './clip.mts';
import { findVillage, fixWeatherAndTime, SPOTS, standOnGround } from './world.mts';

/** Dusk: the sun is low and the sky has turned orange, but the village is still lit. */
const DUSK = 12_000;

/** How high the pillar the player stands on is, so the houses nearest it do not block the view. */
const PILLAR = 6;

/**
 * The view: north over the village, a little down. The camera holds still. A pan changed every
 * pixel of every frame, and the gif came out at 7 MB even at 480 pixels and 10 frames a second,
 * where a still view leaves only the villagers and the world moving.
 */
const VIEW = { yaw: 180, pitch: 12, seconds: 8 } as const;

export const villageWalk: Scenario = {
    name: 'showcase-village-walk',
    description: 'a view over a generated village at dusk',
    serverOptions: { worldgenSpawn: true },
    run: async (context) => {
        const { client, server, log } = context;
        // The villagers in the shot are the ones the village generates with: the harness turns the
        // spawn cycle off, but a structure places its own.
        const village = await findVillage(server);
        log(`village at ${village.x}, ${village.z}`);
        fixWeatherAndTime(server, DUSK);
        const feet = await standOnGround(context, village.x + SPOTS.village.dx, village.z + SPOTS.village.dz);
        // The player's own view, which draws the terrain it stands in; the pillar under it is
        // straight down, out of the shot.
        const { x, y, z } = feet;
        server.command(`fill ${x} ${y} ${z} ${x} ${y + PILLAR - 1} ${z} minecraft:stone`);
        await standAt(context, { x: x + 0.5, y: y + PILLAR, z: z + 0.5 });
        await lookTo(client, VIEW.yaw, VIEW.pitch);
        await toggleHud(client);
        await recordClip(context, VIEW.seconds, async () => {});
        await toggleHud(client);
    }
};
