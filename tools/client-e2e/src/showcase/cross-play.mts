/**
 * A gif for the README: a Java Edition player walks up to the Bedrock player and says hello.
 *
 * The Java player is the real Java client, driven headless through HeadlessMC as the Java e2e
 * scenarios drive it. It draws nothing, which is fine here: the gif is the Bedrock player's view.
 */
import net from 'node:net';

import { javaServerCacheFolder } from '../../../../packages/bedrock-data/src/sources.ts';
import type { JavaClient } from '../headlessmc.mts';
import { launchJavaClient } from '../headlessmc.mts';
import type { Scenario } from '../scenario.mts';
import { lookTo, sleep, standAt, waitForActor } from '../scenario.mts';
import { recordClip } from './clip.mts';
import { findVillage, fixWeatherAndTime, levelPad, SPOTS, standOnGround } from './world.mts';

/** A TCP port nothing listens on, for the server's Java listener. */
const freeTcpPort = (): Promise<number> =>
    new Promise((resolve, reject) => {
        const probe = net.createServer().once('error', reject);
        probe.listen(0, '127.0.0.1', () => {
            const address = probe.address();
            probe.close(() => resolve(typeof address === 'object' && address !== null ? address.port : 0));
        });
    });

const JAVA_PORT = await freeTcpPort();

/**
 * How far south of the Bedrock player, which faces south, the Java player starts and stops its
 * walk north toward it.
 *
 * The clip turns on the name tag and the chat line rather than the Java player's figure: a
 * player in offline mode has no signed skin, and cinnabar draws the default one it is given
 * untextured, so the figure shows no face to read a facing from.
 */
const JAVA_FROM = 6.5;
const JAVA_TO = 2.5;

/** Steps the walk takes; the server moves the Java player, so each step is one teleport. */
const STEPS = 30;

export const crossPlay: Scenario = {
    name: 'showcase-cross-play',
    description: 'a Java Edition player walks up to a Bedrock player and says hello',
    serverOptions: { worldgenSpawn: true, config: { 'java-enabled': true, 'java-port': JAVA_PORT } },
    run: async (context) => {
        const { client, server, log } = context;
        // Where the trading clip stands, east of the village, looking south over open ground at the
        // houses and the sea, on a strip levelled for the walk.
        const village = await findVillage(server);
        fixWeatherAndTime(server);
        const feet = levelPad(
            server,
            await standOnGround(context, village.x + SPOTS.crossPlay.dx, village.z + SPOTS.crossPlay.dz),
            {
                west: 3,
                east: 3,
                north: 2,
                south: 7
            }
        );
        const [x, y] = [feet.x + 0.5, feet.y];
        await standAt(context, { x, y, z: feet.z + 0.5 });
        await lookTo(client, 0, 5);

        let java: JavaClient | undefined;
        try {
            java = await launchJavaClient(javaServerCacheFolder);
            const joining = server.waitForLine(/\S+ is joining over Java from /, 120_000);
            java.command(`connect localhost ${JAVA_PORT}`);
            const name = /(\S+) is joining over Java from /.exec(await joining)?.[1];
            if (name === undefined) throw new Error('the Java player never joined');
            await server.waitForLine(new RegExp(`${name} joined the game`), 120_000);
            log(`the Java player is ${name}`);
            // The join line comes before the player is in the world for a selector to find, and a
            // teleport then moves no one; ask again until it moves the player.
            const deadline = Date.now() + 30_000;
            for (;;) {
                const moved = server.waitForLine(/Teleported \d+ entities/, 10_000);
                server.command(`teleport ${name} ${x} ${y} ${feet.z + 0.5 + JAVA_FROM}`);
                if (/Teleported 1 entities/.test(await moved)) break;
                if (Date.now() > deadline) throw new Error(`the Java player ${name} never entered the world`);
                await sleep(1_000);
            }
            await waitForActor(client, name);
            await sleep(1_500);

            await recordClip(context, 8, async () => {
                await sleep(500);
                for (let step = 1; step <= STEPS; step++) {
                    const z = feet.z + 0.5 + JAVA_FROM + ((JAVA_TO - JAVA_FROM) * step) / STEPS;
                    server.command(`teleport ${name} ${x} ${y} ${z.toFixed(2)}`);
                    await sleep(100);
                }
                await sleep(500);
                java?.command('msg Hello from Java Edition!');
                await sleep(3_000);
            });
        } finally {
            await java?.stop();
        }
    }
};
