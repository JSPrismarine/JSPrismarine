/** A gif for the README: a player buys bread from a villager through the trade screen. */
import type { Scenario } from '../scenario.mts';
import { lookTo, sleep, standAt } from '../scenario.mts';
import { recordClip } from './clip.mts';
import { findVillage, fixWeatherAndTime, levelPad, SPOTS, standOnGround } from './world.mts';

/**
 * Moves the pointer to `pointer` and clicks there, slowly enough to follow in the gif.
 *
 * The pointer positions are the ones the `villager-trade` e2e scenario clicks on the 1280 by 720
 * window: the offer, an emerald in the inventory, the payment slot, the result and a free slot.
 */
const click = async (client: Parameters<Scenario['run']>[0]['client'], pointer: [number, number]): Promise<void> => {
    await client.input({ pointer });
    await sleep(400);
    await client.input({ press: ['MouseLeft'], press_frames: 3 });
    await sleep(100);
    await client.input({ release: ['MouseLeft'] });
    await sleep(500);
};

export const trading: Scenario = {
    name: 'showcase-trading',
    description: 'a player buys bread from a villager',
    serverOptions: { worldgenSpawn: true },
    run: async (context) => {
        const { client, server, playerName } = context;
        // East of the village, so its houses stand behind the villager.
        const village = await findVillage(server);
        fixWeatherAndTime(server);
        const feet = levelPad(
            server,
            await standOnGround(context, village.x + SPOTS.trading.dx, village.z + SPOTS.trading.dz),
            {
                west: 2,
                east: 2,
                north: 1,
                south: 4
            }
        );
        server.command(`replaceitem entity ${playerName} slot.hotbar 0 minecraft:emerald 2`);
        await standAt(context, { x: feet.x + 0.5, y: feet.y, z: feet.z + 0.5 });
        // A world saved from an earlier run (see run.mts --world-cache) still holds the last run's
        // villager here; one villager in the shot, not two.
        server.command(`kill @e[type=villager_v2,x=${feet.x},y=${feet.y},z=${feet.z},r=5]`);
        server.command(`summon minecraft:villager_v2 ${feet.x + 0.5} ${feet.y} ${feet.z + 2.5}`);
        await client.waitFor({ entity: { matches: 'villager', radius: 8 } }, 30_000);
        await lookTo(client, 0, 10);
        await sleep(1_000);

        await recordClip(context, 7, async () => {
            await sleep(800);
            const deadline = Date.now() + 15_000;
            for (;;) {
                await client.input({ press: ['MouseRight'], press_frames: 3 });
                await sleep(750);
                const { screens } = await client.state();
                if (Array.isArray(screens) && screens.includes('Container')) break;
                if (Date.now() > deadline) throw new Error('the trade screen never opened');
            }
            await click(client, [460, 237]);
            await click(client, [636, 497]);
            await click(client, [645, 285]);
            await click(client, [782, 285]);
            await click(client, [672, 497]);
            await sleep(800);
            await client.input({ press: ['Escape'] });
            await client.waitForScreenAbsent('Container', 5_000);
        });
        // The cross-play clip stands here too, and its walk needs the ground clear.
        server.command(`kill @e[type=villager_v2,x=${feet.x},y=${feet.y},z=${feet.z},r=5]`);
    }
};
