// @module-tag integration

/**
 * A Java Edition client crafting in its own inventory's 2x2 grid and at a crafting table's 3x3 one. The recipes come from the Java
 * vanilla datapack, which only the real-data job has.
 */
import {
    ContainerClick,
    ContainerSetContent,
    ContainerSetSlot,
    OpenScreen,
    SetCursorItem,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';
import { ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-inventory-crafting', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-crafting',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Crafter');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /** Waits for a packet the client is expected to receive, stepping the server meanwhile. */
    const untilReceived = async <T>(waiting: Promise<T>, failure: string): Promise<T> => {
        let received: { readonly value: T } | undefined;
        void waiting.then((value) => {
            received = { value };
        });
        await loopback.untilJava(() => received !== undefined, failure);
        return received!.value;
    };

    /** A left or right click on a slot of a window, the inventory's by default. */
    const click = (slot: number, button: number, input: 'pickup' | 'quickMove' = 'pickup', window = 0) =>
        java.send(ContainerClick, {
            window,
            stateId: 1,
            slot,
            button,
            input,
            changed: [],
            carried: null
        });

    it('shows the result of four planks in its grid, and crafts a table out of them', async () => {
        const crafter = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Crafter')!;
        const inventory = crafter.getPlayer().getInventory();
        const given = java.next(
            ContainerSetContent,
            ({ window, items }) => window === 0 && (items[36]?.count ?? 0) === 4
        );
        expect((await loopback.command('give Crafter oak_planks 4')).ran).toBe(true);
        await untilReceived(given, 'the planks never came');

        // The four planks onto the cursor, then one into each grid slot, window slots 1 to 4.
        click(36, 0);
        for (const slot of [1, 2, 3, 4]) click(slot, 1);
        const result = java.next(
            ContainerSetContent,
            ({ window, items }) => window === 0 && items[0] !== null && (items[4]?.count ?? 0) === 1
        );
        await untilReceived(result, 'the grid never showed its result');
        expect(crafter.getPlayer().getCraftingInput().get(3)?.getName()).toBe('minecraft:oak_planks');

        // Taking the result crafts the table onto the cursor and spends the planks.
        const crafted = java.next(SetCursorItem, ({ item }) => item !== null);
        click(0, 0);
        await untilReceived(crafted, 'the table never came onto the cursor');
        await loopback.untilJava(
            () => inventory.container('cursor').get(0)?.getName() === 'minecraft:crafting_table',
            'the server never crafted the table'
        );
        expect(Array.from({ length: 4 }, (_, slot) => crafter.getPlayer().getCraftingInput().get(slot))).toEqual([
            null,
            null,
            null,
            null
        ]);

        // Down in the main inventory, where the client is shown it.
        const placed = java.next(ContainerSetContent, ({ window, items }) => window === 0 && items[9] !== null);
        click(9, 0);
        await untilReceived(placed, 'the table never went down in the inventory');
        expect(inventory.container('inventory').get(9)?.getName()).toBe('minecraft:crafting_table');
    });

    it('opens a crafting table and crafts a chest out of eight planks around its empty middle', async () => {
        const crafter = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Crafter')!;
        const inventory = crafter.getPlayer().getInventory();
        const pose = java.getPose()!;
        const table = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${table.x} ${table.y} ${table.z} crafting_table`)).ran).toBe(true);
        const given = java.next(
            ContainerSetContent,
            ({ window, items }) => window === 0 && (items[36]?.count ?? 0) === 8
        );
        expect((await loopback.command('give Crafter oak_planks 8')).ran).toBe(true);
        await untilReceived(given, 'the planks never came');

        const opened = java.next(OpenScreen);
        java.send(UseItemOn, {
            hand: 0,
            position: table,
            face: 1,
            cursorX: 0.5,
            cursorY: 1,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 1
        });
        const { window, menu } = await untilReceived(opened, 'the crafting table never opened');
        expect(menu).toBe('minecraft:crafting');

        // The planks onto the cursor from the hotbar's first slot, window slot 37, then one into
        // every grid slot but the middle, 5.
        click(37, 0, 'pickup', window);
        for (const slot of [1, 2, 3, 4, 6, 7, 8, 9]) click(slot, 1, 'pickup', window);
        const result = java.next(
            ContainerSetSlot,
            (shown) => shown.window === window && shown.slot === 0 && shown.item !== null
        );
        await untilReceived(result, 'the table never showed its result');

        // The client is told the chest is on its cursor and each grid slot is emptied.
        const carried = java.next(SetCursorItem, ({ item }) => item?.item === ITEMS.idOf('minecraft:chest'));
        // One listener a grid slot, each set before the click, since the nine arrive together.
        const emptied = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) =>
            java.next(
                ContainerSetSlot,
                (shown) => shown.window === window && shown.slot === slot && shown.item === null
            )
        );
        click(0, 0, 'pickup', window);
        await untilReceived(carried, 'the client was never shown the chest on its cursor');
        await untilReceived(Promise.all(emptied), "the client was never shown the table's grid emptied");
        expect(inventory.container('cursor').get(0)?.getName()).toBe('minecraft:chest');
    });
});
