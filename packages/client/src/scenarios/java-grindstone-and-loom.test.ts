// @module-tag integration

/**
 * A Java Edition client at a loom and at a grindstone. At the loom it puts a banner and a dye in,
 * picks a pattern with the menu's button, is shown the patterned banner and takes it. At the
 * grindstone it grinds an enchanted sword, is shown the plain sword and takes it. Both read the Java
 * vanilla datapack's tags and enchantments, which only the real-data job has.
 */
import {
    AddEntity,
    ContainerButtonClick,
    ContainerClick,
    ContainerSetContent,
    ContainerSetSlot,
    OpenScreen,
    SetCursorItem,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';
import { ENTITY_TYPES, ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-grindstone-and-loom', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-grindstone-and-loom',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Weaver');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /**
     * Waits for a packet the client is expected to receive, stepping the server meanwhile. A wait
     * the client gives up on, such as one the connection closed under, ends the step at once and
     * throws its own error.
     */
    const untilReceived = async <T>(waiting: Promise<T>, failure: string): Promise<T> => {
        const settled: { outcome?: { readonly value: T } | { readonly error: unknown } } = {};
        waiting.then(
            (value) => {
                settled.outcome = { value };
            },
            (error: unknown) => {
                settled.outcome = { error };
            }
        );
        await loopback.untilJava(() => settled.outcome !== undefined, failure);
        const { outcome } = settled;
        if (outcome === undefined || 'error' in outcome) throw outcome?.error;
        return outcome.value;
    };

    /** A slot of a window the client is shown holding `count` items, or nothing for 0. */
    const shownSlot = (window: number, slot: number, count: number) =>
        java.next(
            ContainerSetSlot,
            (shown) => shown.window === window && shown.slot === slot && (shown.item?.count ?? 0) === count
        );

    /** A left click on a slot of a window, or a shift-click with `quickMove`. */
    const click = (window: number, slot: number, input: 'pickup' | 'quickMove' = 'pickup') =>
        java.send(ContainerClick, { window, stateId: 1, slot, button: 0, input, changed: [], carried: null });

    const weaver = () =>
        loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Weaver')!;

    /** Places a block two east of the client, right-clicks it, and waits for the screen it opens. */
    const openAt = async (block: string, east: number) => {
        const pose = java.getPose()!;
        const at = { x: Math.floor(pose.x) + east, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${at.x} ${at.y} ${at.z} ${block}`)).ran).toBe(true);
        const opened = java.next(OpenScreen);
        java.send(UseItemOn, {
            hand: 0,
            position: at,
            face: 1,
            cursorX: 0.5,
            cursorY: 1,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 1
        });
        return untilReceived(opened, `the ${block} never opened`);
    };

    /** Gives the client stacks, and waits until its hotbar shows the last of them. */
    const give = async (...commands: readonly string[]) => {
        const given = java.next(
            ContainerSetContent,
            ({ window, items }) => window === 0 && items[36 + commands.length - 1] !== null
        );
        for (const command of commands) expect((await loopback.command(command)).ran).toBe(true);
        await untilReceived(given, 'the stacks never came');
    };

    it('puts a picked pattern on a banner in the dye color, spending a banner and a dye', async () => {
        // Bedrock's one banner item, which data 0 makes Java's black banner.
        await give('give Weaver banner 2', 'give Weaver red_dye 2');
        const { window, menu } = await openAt('loom', 2);
        expect(menu).toBe('minecraft:loom');

        // The hotbar's first two slots, window slots 31 and 32, shift-clicked into the banner and dye slots.
        click(window, 31, 'quickMove');
        click(window, 32, 'quickMove');
        const shown = java.next(
            ContainerSetSlot,
            (slot) =>
                slot.window === window &&
                slot.slot === 3 &&
                slot.item?.components?.['minecraft:banner_patterns']?.[0]?.pattern === 'minecraft:square_bottom_right'
        );
        // The patterns that need no item, in the vanilla tag's order: the second is square_bottom_right.
        java.send(ContainerButtonClick, { window, button: 1 });
        await untilReceived(shown, 'the loom never showed the patterned banner');

        const carried = java.next(
            SetCursorItem,
            ({ item }) => item?.components?.['minecraft:banner_patterns'] !== undefined
        );
        const banners = shownSlot(window, 0, 1);
        const dyes = shownSlot(window, 1, 1);
        click(window, 3);
        const { item } = await untilReceived(carried, 'the patterned banner never came onto the cursor');
        // Red is Java's dye 14.
        expect(item?.components?.['minecraft:banner_patterns']).toEqual([
            { pattern: 'minecraft:square_bottom_right', color: 14 }
        ]);
        await untilReceived(banners, 'the loom was never shown one banner left');
        await untilReceived(dyes, 'the loom was never shown one dye left');

        const session = weaver();
        // Put down in the main inventory's first slot, so the cursor is free for what comes next.
        click(window, 4);
        await loopback.untilJava(
            () => session.getPlayer().getInventory().container('cursor').get(0) === null,
            'the banner was never put down'
        );
    });

    it('grinds the enchantments off a sword, gives back experience as orbs, and spends the sword', async () => {
        // The loom took the hotbar's first two stacks, so the sword lands in the first slot, in hand.
        await give('give Weaver diamond_sword');
        expect((await loopback.command('enchant Weaver sharpness 3')).ran).toBe(true);
        const session = weaver();
        const sword = () => session.getPlayer().getInventory().container('inventory').get(0);
        await loopback.untilJava(() => (sword()?.getEnchantments().size ?? 0) > 0, 'the sword was never enchanted');

        const { window, menu } = await openAt('grindstone', 4);
        expect(menu).toBe('minecraft:grindstone');

        const diamondSword = ITEMS.idOf('minecraft:diamond_sword');
        const shown = java.next(
            ContainerSetSlot,
            (slot) => slot.window === window && slot.slot === 2 && slot.item?.item === diamondSword
        );
        // The hotbar's first slot, window slot 30, shift-clicked into the grindstone's top slot.
        click(window, 30, 'quickMove');
        await untilReceived(shown, 'the grindstone never showed the ground sword');

        const carried = java.next(SetCursorItem, ({ item }) => item?.item === diamondSword);
        const emptied = shownSlot(window, 0, 0);
        const orb = java.next(AddEntity, ({ type }) => type === ENTITY_TYPES.idOf('minecraft:experience_orb'));
        click(window, 2);
        const { item } = await untilReceived(carried, 'the ground sword never came onto the cursor');

        expect(item?.components?.['minecraft:enchantments']).toBeUndefined();
        await untilReceived(emptied, 'the grindstone was never shown its input taken');
        await untilReceived(orb, 'the client was never shown an experience orb');
    });
});
