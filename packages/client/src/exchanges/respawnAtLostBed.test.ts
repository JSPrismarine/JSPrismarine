// @module-tag integration

/**
 * A Bedrock player whose bed is gone when it respawns, driven through the `respawn-at-lost-bed`
 * exchange against the in-process server. Sleeping in a bed and clicking another put in its place
 * by day records where the player stands beside it; once that bed is taken away, a death sends
 * `Respawn(SearchingForSpawn)` at that spot and again at the world spawn the player falls back
 * to, as every pinned Bedrock Dedicated Server does. The exchange itself is replayed against each
 * pinned server's capture in `packages/parity`.
 * @bdsSee respawn-at-lost-bed
 */
import { PlayerRespawnState } from '@jsprismarine/minecraft';
import type { PlayerAuthInputData } from '@jsprismarine/protocol/bedrock/wire/structures/PlayerAuthInput';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ExchangeHost } from './exchange';
import { runExchange } from './exchange';
import { EXCHANGE_LEFTOVERS, EXCHANGE_SCENARIOS, EXCHANGE_SETUP } from './scenarios';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The exchange this drives, as the capture and the replay run it. */
const scenario = EXCHANGE_SCENARIOS.find(({ id }) => id === 'respawn-at-lost-bed');

describe('a respawn after the bed is gone', () => {
    let loopback: LoopbackServer;
    let player: LoopbackPlayer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({ name: 'respawn-at-lost-bed' });
        for (const line of EXCHANGE_SETUP) await loopback.command(line, 'bedrock');
        player = await loopback.join('Respawner');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('tries the spot beside the bed before the world spawn', async () => {
        let held: readonly PlayerAuthInputData[] = [];
        const wait = async (ticks: number): Promise<void> => {
            for (let tick = 0; tick < ticks; tick++) {
                await player.input({ held });
                await loopback.tick();
            }
        };
        const host: ExchangeHost = {
            get client() {
                return player.client;
            },
            get world() {
                return player.world;
            },
            name: 'Respawner',
            command: async (line) => void (await loopback.command(line, 'bedrock')),
            wait,
            hold: (inputs) => {
                held = inputs;
            },
            until: async (condition, what) => {
                for (let tick = 0; !condition(); tick++) {
                    if (tick > 600) throw new Error(what);
                    await wait(1);
                }
            },
            joinWatcher: () => Promise.reject(new Error('no watcher')),
            leaveWatcher: async () => {},
            restart: () => Promise.reject(new Error('no restart')),
            rejoin: () => Promise.reject(new Error('no rejoin'))
        };
        await wait(40);
        expect(scenario).toBeDefined();
        const { packets } = await runExchange(scenario!, host, { leftovers: EXCHANGE_LEFTOVERS });

        const states = packets.filter(({ name }) => name === 'RespawnPacket').map(({ fields }) => fields['state']);
        expect(states).toEqual([
            PlayerRespawnState.SEARCHING_FOR_SPAWN,
            PlayerRespawnState.SEARCHING_FOR_SPAWN,
            PlayerRespawnState.READY_TO_SPAWN
        ]);
    });
});
