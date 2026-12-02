/** A gif for the README: a lever turns a redstone lamp on and off. */
import type { Scenario } from '../scenario.mts';
import { lookTo, placeBlockAndWait, sleep, standAt, testForBlock, untilTicks } from '../scenario.mts';
import { recordClip, toggleHud } from './clip.mts';
import { findVillage, fixWeatherAndTime, levelPad, SPOTS, standOnGround } from './world.mts';

export const redstoneLamp: Scenario = {
    name: 'showcase-redstone-lamp',
    description: 'a lever lights a redstone lamp and puts it out again',
    serverOptions: { worldgenSpawn: true },
    run: async (context) => {
        const { client, server, playerName } = context;
        server.command(`gamemode creative ${playerName}`);
        // West of the village, on a pad levelled into the terrain.
        const village = await findVillage(server);
        fixWeatherAndTime(server);
        const feet = levelPad(
            server,
            await standOnGround(context, village.x + SPOTS.redstone.dx, village.z + SPOTS.redstone.dz),
            {
                west: 3,
                east: 3,
                north: 2,
                south: 4
            }
        );
        // A lever on a stone block powers the block, which lights the lamps on its three free
        // sides; three lamps read better at gif size than one.
        const { x, y, z } = feet;
        await placeBlockAndWait(server, { x, y, z: z + 2 }, 'minecraft:stone');
        for (const lamp of [
            { x: x - 1, y, z: z + 2 },
            { x: x + 1, y, z: z + 2 },
            { x, y: y + 1, z: z + 2 }
        ]) {
            await placeBlockAndWait(server, lamp, 'minecraft:redstone_lamp');
        }
        await placeBlockAndWait(
            server,
            { x, y, z: z + 1 },
            'minecraft:lever ["lever_direction"="north","open_bit"=false]'
        );
        await standAt(context, { x: x + 0.5, y, z: z - 0.5 });
        // The lever hangs on the stone's near face, two and a half blocks ahead and a block below the eyes.
        await lookTo(client, 0, 25);
        await sleep(1_000);

        const lever = { x, y, z: z + 1 };
        const leverAt = async (open: boolean): Promise<boolean> =>
            /Found the block at/.test(await testForBlock(server, lever, `minecraft:lever ["open_bit"=${open}]`));
        /**
         * Clicks the lever until the server has it at `open`. One-frame presses, for the reason
         * lever-lamp.mts gives: a held use flips the lever again.
         */
        const flip = async (open: boolean): Promise<void> => {
            for (let click = 1; ; click++) {
                await client.input({ press: ['MouseRight'], press_frames: 1 });
                await client.waitFrames(10);
                await client.input({ release_all: true });
                if (await untilTicks(server, 20, () => leverAt(open))) return;
                if (click === 5) throw new Error(`five clicks never set the lever's open_bit to ${open}`);
            }
        };
        await toggleHud(client);
        await recordClip(context, 6, async () => {
            await sleep(1_000);
            await flip(true);
            await sleep(2_500);
            await flip(false);
            await sleep(1_500);
        });
        await toggleHud(client);
    }
};
