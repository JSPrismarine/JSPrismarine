// @module-tag integration

/**
 * A Java Edition player sleeping through the night: a bed clicked at noon only tells it so, one
 * clicked at midnight lays it down, and once it has slept long enough the night passes, it gets
 * up beside the bed and its client is told. The Bedrock side of the same exchange is replayed
 * against Bedrock Dedicated Server's capture in `packages/parity`.
 */
import {
    Animate,
    JavaAnimation,
    JavaEntityDataIndex,
    JavaEntityDataSerializer,
    JavaPose,
    SetEntityData,
    SynchronizePlayerPosition,
    SystemChat,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';
import type { JavaEntityDataEntry } from '@jsprismarine/protocol/java/packet/play';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The day time at noon and at midnight. */
const NOON = 6000;
const MIDNIGHT = 18_000;

describe('sleeping', () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'sleeping',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Sleeper');
        // No monster that night, which would keep the player up.
        await loopback.command('gamerule doMobSpawning false');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /** Waits for a packet the client is expected to receive, stepping the server meanwhile. */
    const untilReceived = async <T>(waiting: Promise<T>, failure: string, maxTicks?: number): Promise<T> => {
        let received: { readonly value: T } | undefined;
        void waiting.then((value) => {
            received = { value };
        });
        await loopback.untilJava(() => received !== undefined, failure, maxTicks);
        return received!.value;
    };

    /** A bed right beside the player, its foot east of the feet and its head east of that. */
    const placeBed = async () => {
        const pose = java.getPose()!;
        const foot = { x: Math.floor(pose.x) + 1, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        const head = { ...foot, x: foot.x + 1 };
        // Bedrock's direction 3 is Java's east, the way the bed faces from its foot.
        expect(
            (
                await loopback.command(
                    `setblock ${foot.x} ${foot.y} ${foot.z} bed ["direction"=3,"head_piece_bit"=false]`
                )
            ).ran
        ).toBe(true);
        expect(
            (await loopback.command(`setblock ${head.x} ${head.y} ${head.z} bed ["direction"=3,"head_piece_bit"=true]`))
                .ran
        ).toBe(true);
        return { foot, head };
    };

    /** Right-clicks a block's top with the empty hand. */
    const click = (position: { x: number; y: number; z: number }) =>
        java.send(UseItemOn, {
            hand: 0,
            position,
            face: 1,
            cursorX: 0.5,
            cursorY: 0.5625,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 1
        });

    /** The bed a `Set Entity Metadata` lays the client's own player in, null for none. */
    const bedIn = (entries: readonly JavaEntityDataEntry[]) =>
        entries.find(
            (entry) =>
                entry.index === JavaEntityDataIndex.LivingEntitySleepingPos &&
                entry.serializer === JavaEntityDataSerializer.OptionalBlockPos
        )?.value;

    it('tells a player who clicks a bed at noon that it can only sleep at night, and leaves it up', async () => {
        const { foot, head } = await placeBed();
        expect((await loopback.command(`time set ${NOON}`)).ran).toBe(true);
        const told = java.next(SystemChat, ({ overlay }) => overlay);
        click(foot);
        const { content } = await untilReceived(told, 'the bed said nothing at noon');
        expect(content).toEqual({ translate: 'block.minecraft.bed.no_sleep' });
        expect(loopback.server.getSessionManager().getSessions()[0]?.getPlayer().isSleeping()).toBe(false);
        expect(
            (await loopback.command(`fill ${foot.x} ${foot.y} ${foot.z} ${head.x} ${head.y} ${head.z} air`)).ran
        ).toBe(true);
    });

    it('lays a player down at midnight and passes the night once it has slept long enough', async () => {
        const { foot, head } = await placeBed();
        const { entityId } = java.getLogin()!;
        expect((await loopback.command(`time set ${MIDNIGHT}`)).ran).toBe(true);
        const laid = java.next(
            SetEntityData,
            (data) => data.entityId === entityId && bedIn(data.entries) !== undefined && bedIn(data.entries) !== null
        );
        click(foot);
        const { entries } = await untilReceived(laid, 'the player never lay down');
        expect(bedIn(entries)).toEqual(head);
        expect(entries.find((entry) => entry.index === JavaEntityDataIndex.Pose)?.value).toBe(JavaPose.Sleeping);

        const woke = java.next(Animate, (animate) => animate.entityId === entityId);
        const stood = java.next(SynchronizePlayerPosition);
        const { action } = await untilReceived(woke, 'the night never passed', 200);
        expect(action).toBe(JavaAnimation.WakeUp);
        const { x, z } = await untilReceived(stood, 'the player was never stood up beside the bed');
        expect(Math.hypot(x - (head.x + 0.5), z - (head.z + 0.5))).toBeLessThanOrEqual(1.5);

        const world = loopback.server.getSessionManager().getSessions()[0]!.getWorld();
        expect(world.getDayTime() % 24_000).toBeLessThan(MIDNIGHT - 12_000);
        // The chunk holds the bit as a byte.
        expect(Boolean(world.loadedBlockAt(head.x, head.y, head.z)?.states['occupied_bit'])).toBe(false);
    });
});
