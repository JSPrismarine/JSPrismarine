/**
 * Where the showcase plays: the noise-generated Overworld at a fixed seed, around its nearest
 * village, so every gif shows the same generated terrain behind it.
 */
import type { JspServer } from '../jsp-server.mts';
import type { ScenarioContext } from '../scenario.mts';
import { sleep, vec3, waitTicks } from '../scenario.mts';

/** How long the client gets to draw the terrain around a new spot before a clip starts. */
const MESH_SETTLE_MS = 15_000;

/**
 * Where each clip plays, in blocks east (`dx`) and south (`dz`) of the village `/locate` finds.
 * The world-preparing scenario visits every one, so the saved world holds their terrain.
 */
export const SPOTS = {
    village: { dx: 0, dz: 30 },
    trading: { dx: 24, dz: 0 },
    redstone: { dx: -24, dz: 0 },
    combat: { dx: 0, dz: 28 },
    crossPlay: { dx: 24, dz: 0 }
} as const satisfies Record<string, { dx: number; dz: number }>;

/** A block position. */
export interface BlockPos {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** The village nearest the world's spawn, which `/locate` finds the same in every run of the seed. */
export const findVillage = async (server: JspServer): Promise<{ x: number; z: number }> => {
    const found = server.waitForLine(/The nearest \S+ is at \[|Could not find a structure/, 120_000);
    server.command('locate structure #minecraft:village');
    const reply = await found;
    const at = /is at \[(-?\d+), ~, (-?\d+)\]/.exec(reply);
    if (at === null) throw new Error(`no village to show: ${reply}`);
    return { x: Number(at[1]), z: Number(at[2]) };
};

/**
 * Sets a clear morning, or another time of day, and keeps it there for the clip.
 * @param time - The time of day in ticks; 1000 is morning, 12000 is dusk.
 */
export const fixWeatherAndTime = (server: JspServer, time = 1_000): void => {
    server.command('gamerule advance_time false');
    server.command(`time set ${time}`);
    server.command('weather clear');
};

/**
 * Stands the player on the ground at `x`, `z`, once the terrain around is loaded, and returns the
 * block its feet are in. The player is left in creative mode. `settle: false` skips the wait for
 * the client to draw the terrain, for a visit that records nothing.
 *
 * `/spreadplayers` finds the surface. The first spread lands before the chunk there has
 * generated, and in two runs it stood the player inside the terrain that generated around it,
 * where a survival player suffocated. So the player is in creative, which takes no suffocation
 * damage, and is spread a second time once the terrain is there.
 */
export const standOnGround = async (
    context: Pick<ScenarioContext, 'server' | 'client' | 'playerName'>,
    x: number,
    z: number,
    options: { settle?: boolean } = {}
): Promise<BlockPos> => {
    const { server, client, playerName } = context;
    server.command(`gamemode creative ${playerName}`);
    for (let spread = 0; spread < 2; spread++) {
        server.command(`spreadplayers ${x} ${z} 0 1 false ${playerName}`);
        await waitTicks(server, 20);
        await client.waitFor({ chunks_loaded: { radius: 3 } }, 180_000);
    }
    // The client settles onto the ground after the teleport; wait until it stops moving.
    let last = vec3(await client.state(), 'feet');
    for (let still = 0; still < 4;) {
        await sleep(250);
        const feet = vec3(await client.state(), 'feet');
        still = Math.hypot(feet[0] - last[0], feet[1] - last[1], feet[2] - last[2]) < 0.01 ? still + 1 : 0;
        last = feet;
    }
    // `chunks_loaded` counts the columns the client has, not the ones it has built meshes for.
    // Generated terrain takes the client longer to mesh than a flat world, and a clip started at
    // once showed the sky where the land would be.
    if (options.settle !== false) await sleep(MESH_SETTLE_MS);
    return { x: Math.floor(last[0]), y: Math.floor(last[1]), z: Math.floor(last[2]) };
};

/**
 * Levels a grass pad one block above the ground at `feet`, from `west` to `east` and `north` to
 * `south` blocks around it, clears four blocks of air over it, and returns where a player stands
 * on it. A fixture gets flat ground among the generated terrain.
 *
 * The pad sits a block up rather than at the ground's height: cut down to the ground beside a
 * lake or the sea, it filled with water as soon as it was cleared, and water does not flow up.
 */
export const levelPad = (
    server: JspServer,
    feet: BlockPos,
    extent: { west: number; east: number; north: number; south: number }
): BlockPos => {
    const [x1, x2] = [feet.x - extent.west, feet.x + extent.east];
    const [z1, z2] = [feet.z - extent.north, feet.z + extent.south];
    const top = feet.y;
    server.command(`fill ${x1} ${top + 1} ${z1} ${x2} ${top + 5} ${z2} minecraft:air`);
    server.command(`fill ${x1} ${top} ${z1} ${x2} ${top} ${z2} minecraft:grass_block`);
    return { x: feet.x, y: top + 1, z: feet.z };
};
