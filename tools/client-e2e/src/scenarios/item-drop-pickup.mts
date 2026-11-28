/** Verifies two stacks a player drops merge into one on the client, and walking onto it picks both up. */
import assert from 'node:assert/strict';

import type { Scenario } from '../scenario.mts';
import { lookTo, sleep, vec3, waitTicks } from '../scenario.mts';

/** Counts item actors visible to the client. */
const itemActorCount = (state: Record<string, unknown>): number => {
    const actors = state.actors;
    assert.ok(Array.isArray(actors), 'state.actors is an array');
    return actors.filter(
        (actor) => typeof actor === 'object' && actor !== null && 'type' in actor && actor.type === 'minecraft:item'
    ).length;
};

export const itemDropPickup: Scenario = {
    name: 'item-drop-pickup',
    description: 'two dropped stacks merge into one item actor, and walking onto it picks both up',
    run: async ({ client, server, playerName, log }) => {
        await client.waitFor({ chunks_loaded: { radius: 2 } }, 30_000);

        const dirtHeld = async (): Promise<number> => {
            const counted = server.waitForLine(/Found \d+ matching/, 10_000);
            server.command(`clear ${playerName} minecraft:dirt 0`);
            return Number(/Found (\d+) matching/.exec(await counted)?.[1]);
        };

        // Start from a world with no drops.
        server.command('kill @e[type=item]');
        server.command(`clear ${playerName} minecraft:dirt`);
        await client.input({ hotbar: 1 });
        let deadline = Date.now() + 20_000;
        while (itemActorCount(await client.state()) > 0) {
            assert.ok(Date.now() < deadline, 'the client kept drawing item actors after they were killed');
            await sleep(250);
        }

        // Looking a little down, so both land a block or so ahead. One stack of two dropped one at
        // a time, which used to lose the second dirt (#2957).
        await lookTo(client, 0, 30);
        server.command(`replaceitem entity ${playerName} slot.hotbar 0 minecraft:dirt 2`);
        deadline = Date.now() + 20_000;
        while ((await dirtHeld()) !== 2) {
            assert.ok(Date.now() < deadline, 'the selected slot never held the two dirt');
            await sleep(250);
        }
        await waitTicks(server, 2);
        for (let drop = 1; drop <= 2; drop += 1) {
            await client.input({ press: ['key.drop'], press_frames: 2 });
            // The press and its release both drawn before the next press: on a client drawing a
            // few frames a second, a press sent while it still held the last one never dropped.
            await client.waitFrames(4);
            deadline = Date.now() + 20_000;
            // Exactly one fewer: a press that dropped both at once would skip the merge this checks.
            while ((await dirtHeld()) !== 2 - drop) {
                assert.ok(Date.now() < deadline, `after drop ${drop} the server did not hold exactly ${2 - drop} dirt`);
                await sleep(250);
            }
            await waitTicks(server, 2);
        }

        // Both stacks have left the hand. A thrown stack flies off with a random spread, as in
        // Java, so the two can land too far apart to merge. Put them on one spot four blocks
        // ahead, well past the server's pickup range of 1.5, and at once, before the forty-tick
        // pickup delay of the first runs out, so walking onto them is what picks them up. Half a
        // block up, so they fall onto the floor rather than start inside it. Once the second has
        // been drawn into the first the client is left drawing one item actor.
        const [feetX, feetY, feetZ] = vec3(await client.state(), 'feet');
        server.command(`teleport @e[type=item] ${feetX} ${feetY + 0.5} ${feetZ + 4}`);
        deadline = Date.now() + 20_000;
        let seen = itemActorCount(await client.state());
        while (seen !== 1) {
            assert.ok(Date.now() < deadline, `the two dropped stacks stayed ${seen} item actors on the client`);
            await sleep(250);
            seen = itemActorCount(await client.state());
        }
        // Still one a moment later: a merged survivor is not taken back apart.
        await waitTicks(server, 20);
        assert.equal(itemActorCount(await client.state()), 1, 'the merged stack did not stay one item actor');
        log('the two dropped stacks merged into one item actor');

        // The forty-tick pickup delay of a thrown stack has passed. Walk onto it.
        await client.input({ move: { forward: 1 } });
        deadline = Date.now() + 20_000;
        while (itemActorCount(await client.state()) > 0) {
            assert.ok(Date.now() < deadline, 'walking onto the merged stack never picked it up');
            await sleep(100);
        }
        await client.input({ move: { forward: 0 } });
        await client.input({ release_all: true });

        // Both of them, in one take: the merge moved the count onto the survivor.
        assert.equal(await dirtHeld(), 2, 'picking up the merged stack did not give back both dirt');
        log('walking onto the merged stack picked up both dirt');
    }
};
