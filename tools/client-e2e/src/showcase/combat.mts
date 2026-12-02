/** A gif for the README: a player with a sword fights off a zombie. */
import type { CinnabarClient } from '../client.mts';
import { isRecord } from '../cinnabar.mts';
import type { Scenario } from '../scenario.mts';
import { lookTo, sleep, standAt, vec3 } from '../scenario.mts';
import { recordClip } from './clip.mts';
import { findVillage, fixWeatherAndTime, levelPad, SPOTS, standOnGround } from './world.mts';

/** Swings before the clip gives up on the zombie; a diamond sword kills one in three or four. */
const MAX_SWINGS = 16;

/**
 * Nightfall. In daylight the zombie caught fire in the tick before its helmet arrived, and burned
 * through the clip.
 */
const NIGHTFALL = 13_000;

/** Where the client draws the zombie, or undefined once it draws none. */
const zombiePosition = async (client: CinnabarClient): Promise<[number, number, number] | undefined> => {
    const { actors } = await client.state();
    if (!Array.isArray(actors)) return undefined;
    const zombie = actors.find((actor) => isRecord(actor) && actor.type === 'minecraft:zombie');
    return isRecord(zombie) ? vec3(zombie, 'position') : undefined;
};

export const combat: Scenario = {
    name: 'showcase-combat',
    description: 'a player with a sword fights off a zombie',
    serverOptions: { worldgenSpawn: true },
    run: async (context) => {
        const { client, server, playerName } = context;
        // South of the village, on a strip levelled for the zombie to walk up.
        const village = await findVillage(server);
        fixWeatherAndTime(server, NIGHTFALL);
        const feet = levelPad(
            server,
            await standOnGround(context, village.x + SPOTS.combat.dx, village.z + SPOTS.combat.dz),
            {
                west: 3,
                east: 3,
                north: 1,
                south: 10
            }
        );
        server.command(`gamemode survival ${playerName}`);
        server.command(`replaceitem entity ${playerName} slot.hotbar 0 minecraft:diamond_sword`);
        await standAt(context, { x: feet.x + 0.5, y: feet.y, z: feet.z + 0.5 });
        await client.input({ hotbar: 1 });
        await lookTo(client, 0, 10);
        // The harness's reset message sits in chat for a while after each scenario starts; let it
        // fade before the zombie comes.
        await sleep(10_000);
        // A helmet, so it reads as a fighter rather than a stray.
        server.command(`summon minecraft:zombie ${feet.x + 0.5} ${feet.y} ${feet.z + 8.5}`);
        server.command('replaceitem entity @e[type=zombie] slot.armor.head 0 minecraft:iron_helmet');
        // Knockback carries the zombie out of reach between swings, and a full-health one in a
        // helmet outlived the clip; at half health two hits finish it.
        server.command('damage @e[type=zombie] 10');
        const deadline = Date.now() + 15_000;
        while ((await zombiePosition(client)) === undefined) {
            if (Date.now() > deadline) throw new Error('the client never drew the zombie');
            await sleep(250);
        }

        await recordClip(context, 9, async () => {
            await sleep(1_000);
            for (let swing = 0; swing < MAX_SWINGS; swing++) {
                const zombie = await zombiePosition(client);
                if (zombie === undefined) break;
                const feet = vec3(await client.state(), 'feet');
                const [dx, dz] = [zombie[0] - feet[0], zombie[2] - feet[2]];
                const distance = Math.hypot(dx, dz);
                // Face the zombie's chest from eye height: Bedrock yaw 0 faces +Z, positive pitch looks down.
                await lookTo(
                    client,
                    (Math.atan2(-dx, dz) * 180) / Math.PI,
                    (Math.atan2(0.6, distance) * 180) / Math.PI
                );
                // Swing once it is in reach, and at the sword's full charge.
                if (distance < 3) await client.input({ press: ['MouseLeft'], press_frames: 2 });
                await sleep(650);
            }
            // A hit tilts the camera; look level again for the end of the loop.
            await lookTo(client, 0, 10);
            await sleep(1_500);
        });
        server.command('kill @e[type=zombie]');
        server.command(`clear ${playerName}`);
    }
};
