/** Verifies the client's walking, sprinting and sneaking speeds order the way vanilla's do. */
import assert from 'node:assert/strict';

import { isRecord } from '../cinnabar.mts';
import type { Scenario } from '../scenario.mts';
import { placeBlockAndWait, sleep, vec3 } from '../scenario.mts';

type Context = Parameters<Scenario['run']>[0];

/** Returns the player to the start of the stone strip and waits for the client to arrive. */
const returnToStart = async ({ client, server, playerName }: Context): Promise<void> => {
    server.command(`teleport ${playerName} 0.5 64 0.5`);
    const deadline = Date.now() + 15_000;
    for (;;) {
        const feet = vec3(await client.state(), 'feet');
        if (Math.hypot(feet[0] - 0.5, feet[1] - 64, feet[2] - 0.5) < 0.5) return;
        assert.ok(Date.now() < deadline, `client did not return to the start; still at ${feet.join(', ')}`);
        await sleep(250);
    }
};

/** Client simulation ticks a leg walks in its gait before it starts measuring. */
const SETTLE_TICKS = 10;
/** Client simulation ticks a leg's distance is measured over. */
const MEASURE_TICKS = 30;
/** Ticks without sprinting after which the sprint input is pressed again. */
const REPRESS_TICKS = 20;

/** The simulation tick and sprint state a state snapshot's `player_motion` reports. */
const motionOf = (state: Record<string, unknown>): { tick: number; sprinting: boolean | undefined } => {
    const { player_motion: motion } = state;
    if (!isRecord(motion) || typeof motion.tick !== 'number') {
        throw new Error(`state.player_motion has no tick: ${JSON.stringify(motion)}`);
    }
    return { tick: motion.tick, sprinting: typeof motion.sprinting === 'boolean' ? motion.sprinting : undefined };
};

/**
 * Walks forward with the given modifiers and reports how far the client moves per simulation
 * tick, plus whether it was sprinting when the measurement ended.
 *
 * Neither the distance nor the settling is timed on a real clock: a loaded client simulates fewer
 * ticks per second, and it can lose a key held at the start (the `jump` scenario guards the same
 * way), which left a sprint leg covering the walking distance. The leg waits until the client reports the gait (sprinting, for
 * a sprint), presses the input again while it does not, and measures over a fixed number of the
 * client's own ticks.
 */
const travel = async (
    context: Context,
    modifiers: { sprint?: boolean; sneak?: boolean }
): Promise<{ perTick: number; sprinting: boolean | undefined }> => {
    const { client } = context;
    await returnToStart(context);
    await client.input({ look: { yaw: 0, pitch: 0, frames: 0 } });
    const press = () => client.input({ move: { forward: 1 }, ...modifiers });
    await press();

    let lastPress = motionOf(await client.state()).tick;
    let gaitSince: number | undefined;
    let start: { tick: number; feet: [number, number, number] } | undefined;
    const deadline = Date.now() + 60_000;
    for (;;) {
        const state = await client.state();
        const { tick, sprinting } = motionOf(state);
        const feet = vec3(state, 'feet');
        const inGait = modifiers.sprint !== true || sprinting === true;
        if (!inGait) {
            gaitSince = undefined;
            if (tick - lastPress >= REPRESS_TICKS) {
                await press();
                lastPress = tick;
            }
        } else {
            gaitSince ??= tick;
            if (start === undefined && tick - gaitSince >= SETTLE_TICKS) start = { tick, feet };
        }
        if (start !== undefined && tick - start.tick >= MEASURE_TICKS) {
            await client.input({ move: { forward: 0 }, sprint: false, sneak: false, release_all: true });
            return {
                perTick: Math.hypot(feet[0] - start.feet[0], feet[2] - start.feet[2]) / (tick - start.tick),
                sprinting
            };
        }
        assert.ok(
            Date.now() < deadline,
            `leg ${JSON.stringify(modifiers)} did not finish: tick ${tick}, sprinting ${sprinting}, started ${start !== undefined}`
        );
        await sleep(25);
    }
};

export const gait: Scenario = {
    name: 'gait',
    description: 'sprinting outpaces walking and sneaking is slower than walking',
    run: async (context) => {
        // Its own strip at y 63, rather than the one the reset between scenarios lays: run first
        // in a suite, as a retry runs it, the player was teleported above nothing and fell to
        // their death. A sprint leg covers about eleven blocks, so the strip runs to z 20.
        context.server.command('fill -2 63 -2 2 63 20 minecraft:stone');
        await placeBlockAndWait(context.server, { x: 0, y: 63, z: 20 }, 'minecraft:stone');
        const walk = await travel(context, {});
        const sprint = await travel(context, { sprint: true });
        const sneak = await travel(context, { sneak: true });

        assert.notEqual(walk.sprinting, true, 'the client sprinted on the walking leg');
        assert.equal(sprint.sprinting, true, 'the client stopped sprinting during the sprint leg');
        assert.notEqual(sneak.sprinting, true, 'the client sprinted on the sneaking leg');
        const blocks = (leg: { perTick: number }): string => (leg.perTick * MEASURE_TICKS).toFixed(2);
        const shown = `sprint covered ${blocks(sprint)} blocks per ${MEASURE_TICKS} ticks, walking ${blocks(walk)}`;
        assert.ok(sprint.perTick > walk.perTick * 1.1, shown);
        assert.ok(sneak.perTick < walk.perTick * 0.8, `sneak covered ${blocks(sneak)} blocks, walking ${blocks(walk)}`);
        context.log(
            `walk ${blocks(walk)}, sprint ${blocks(sprint)}, sneak ${blocks(sneak)} blocks per ${MEASURE_TICKS} ticks`
        );
    }
};
