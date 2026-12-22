// @module-tag integration

/**
 * Respiration as the wearer's own client is told it: the client half of the fix whose server
 * half `playerSystems.test.ts` covers. A player whose eyes are underwater loses a tick of air
 * a tick, and the server sends the bar to its client in steps of ten ticks, so the values a
 * client is told of a falling bar are 299, 289, 279 and on. A Respiration III helmet keeps
 * most ticks' air, so after the same span underwater the helmeted player's client is left
 * holding a far higher last value than a bare-headed player's.
 *
 * Both players run at once, each in a glass tube of water on the flat world, so the helmet is
 * the only difference between them. The bare head's last value is exact, since nothing in its
 * fall is left to chance. The helmet's draws are the server's own, so its value is asserted
 * as a floor: the floor is the value at 61 lost ticks, and a run of 120 draws that loses the
 * 71st tick, which is what breaking the floor takes, has a probability under one in a billion.
 *
 * The enchantment's definition comes from the Java vanilla datapack, which only the real-data
 * job has.
 */
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EYE_HEIGHT } from './scenarioSupport.test-utils';

import type { WorldPosition } from '../ClientWorld';
import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The ticks both players spend underwater, long enough for a bare bar to fall 120 ticks. */
const SUBMERGED_TICKS = 120;

/** The Y of both players' feet on the flat world. */
const FEET_Y = -60;

/** The block column of the helmeted player's tube. */
const DIVER = { x: 40, z: 40 };

/** The block column of the bare-headed player's tube. */
const BARE = { x: 48, z: 40 };

describe('respiration-air', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({ name: 'respiration-air' });
    }, 900_000);

    afterAll(async () => {
        await loopback?.close();
    }, 60_000);

    /** The column a position is in. */
    const chunkOf = ({ x, z }: { readonly x: number; readonly z: number }) => ({
        x: Math.floor(x) >> 4,
        z: Math.floor(z) >> 4
    });

    /**
     * Teleports a player and waits until it stands there with the chunks around it loaded on
     * both sides, so the blocks placed around it land in a loaded chunk and the breath system
     * reads them instead of waiting over an unloaded one.
     * @param player - Who moves.
     * @param at - Where the feet go.
     */
    const standAt = async (player: LoopbackPlayer, at: WorldPosition): Promise<void> => {
        const before = player.world.getTeleportCount();
        await loopback.command(`teleport ${player.name} ${at.x} ${at.y} ${at.z}`);
        await loopback.until(
            () => player.world.getTeleportCount() > before,
            `${player.name} was never sent the teleport`
        );
        await player.input();
        const column = chunkOf(at);
        const there = (): boolean => {
            const position = player.session()?.getPlayer().getPosition();
            return (
                position !== undefined &&
                Math.hypot(position.getX() - at.x, position.getY() - EYE_HEIGHT - at.y, position.getZ() - at.z) < 0.5
            );
        };
        await loopback.until(
            () =>
                player.world.chunksLoadedAround(1) &&
                loopback.server.getWorldManager().getEntryWorld().getLoadedChunk(column.x, column.z) !== null &&
                there(),
            `${player.name} never stood at ${at.x} ${at.y} ${at.z} with its chunks`
        );
    };

    /**
     * Watches the `SetActorData` packets a player's own client is sent for the player itself,
     * and answers the air of the last one: the bar the client is showing.
     * @param player - Whose client is watched.
     */
    const shownAir = (player: LoopbackPlayer): { readonly latest: () => number | undefined } => {
        const registry = player.client.getRegistry();
        if (!registry.has(new SetActorDataPacket().getId())) registry.register(SetActorDataPacket);
        const self = player.client.getStartGame()?.runtimeEntityId;
        let latest: number | undefined;
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof SetActorDataPacket && packet.runtimeEntityId === self) latest = packet.metadata.air;
        });
        return { latest: () => latest };
    };

    /**
     * Builds the glass tube around a column, two high, so the water put in it stays in it.
     * @param column - The column the player stands in.
     */
    const tube = async (column: { readonly x: number; readonly z: number }): Promise<void> => {
        expect(
            (
                await loopback.command(
                    `fill ${column.x - 1} ${FEET_Y} ${column.z - 1} ${column.x + 1} ${FEET_Y + 1} ${column.z + 1} minecraft:glass`
                )
            ).ran
        ).toBe(true);
    };

    /**
     * Fills a column with water, the feet block and the head block both, so the block the
     * breath system reads at the eyes is water whichever way the feet sit in it.
     * @param column - The column the player stands in.
     */
    const flood = async (column: { readonly x: number; readonly z: number }): Promise<void> => {
        for (const y of [FEET_Y, FEET_Y + 1])
            expect((await loopback.command(`setblock ${column.x} ${y} ${column.z} minecraft:water`)).ran).toBe(true);
    };

    /**
     * Hands a player an iron helmet, enchants it with Respiration III while it is held, as
     * `/enchant` does, and moves it onto the player's head.
     * @param player - Who wears it.
     */
    const wearRespirationHelmet = async (player: LoopbackPlayer): Promise<void> => {
        await loopback.command(
            `replaceitem entity ${player.name} slot.weapon.mainhand 0 minecraft:iron_helmet 1`,
            'bedrock'
        );
        const held = () => player.session()?.getInventory().equipment('mainhand')?.getName();
        await loopback.until(() => held() === 'minecraft:iron_helmet', `${player.name} was never handed the helmet`);
        expect((await loopback.command(`enchant ${player.name} respiration 3`, 'java')).ran).toBe(true);
        expect(
            (
                await loopback.command(
                    `item replace entity ${player.name} armor.head from entity ${player.name} weapon.mainhand`,
                    'java'
                )
            ).ran
        ).toBe(true);
        const helmet = () => player.session()?.getInventory().equipment('head');
        await loopback.until(
            () => helmet()?.getName() === 'minecraft:iron_helmet',
            `${player.name} never wore the helmet`
        );
        expect(helmet()?.getEnchantments().get('minecraft:respiration')).toBe(3);
    };

    it('tells a helmeted player of far more air left than a bare one after the same span underwater', async () => {
        const diver = await loopback.join('Diver');
        const bare = await loopback.join('Barehead');
        const diverAir = shownAir(diver);
        const bareAir = shownAir(bare);

        for (const player of [diver, bare])
            expect((await loopback.command(`gamemode survival ${player.name}`)).ran).toBe(true);
        await standAt(diver, { x: DIVER.x + 0.5, y: FEET_Y, z: DIVER.z + 0.5 });
        await standAt(bare, { x: BARE.x + 0.5, y: FEET_Y, z: BARE.z + 0.5 });
        await tube(DIVER);
        await tube(BARE);
        await wearRespirationHelmet(diver);
        await flood(DIVER);
        await flood(BARE);

        // Neither client has been told an air value yet: the server sends the bar only
        // once it starts to fall, so the first tells of the span below are the falling
        // steps themselves, and both bars start the span full.
        expect(diverAir.latest()).toBeUndefined();
        expect(bareAir.latest()).toBeUndefined();

        for (let tick = 0; tick < SUBMERGED_TICKS; tick++) {
            await diver.input();
            await bare.input();
            await loopback.tick();
        }

        // The bare bar fell a tick a tick, and its client was last told at the 111th lost
        // tick: the step the bar is sent in holds the value there until the 121st.
        expect(bareAir.latest()).toBe(189);
        // The helmet kept three ticks in four on average: at 61 lost ticks its client was
        // last told 239, and the 71st lost tick that would take it lower is a one-in-a-billion
        // run of the server's draws.
        expect(diverAir.latest()).toBeGreaterThanOrEqual(239);
        expect(diverAir.latest()).toBeGreaterThan(bareAir.latest()!);
    });
});
