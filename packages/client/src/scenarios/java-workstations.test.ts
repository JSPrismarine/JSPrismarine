// @module-tag integration

/**
 * A Java Edition client at the workstations whose result a recipe makes of their inputs: it cuts
 * stone at a stonecutter and upgrades a sword at a smithing table, each time putting its stacks in
 * with shift-clicks, being shown the result and taking it. The recipes are the Java vanilla
 * datapack's, which only the real-data job has.
 */
import {
    ContainerButtonClick,
    ContainerClick,
    ContainerSetContent,
    ContainerSetData,
    ContainerSetSlot,
    OpenScreen,
    SetCursorItem,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';
import type { JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-workstations', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-workstations',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Mason');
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

    /** A left click on a slot of a window, or a shift-click with `quickMove`. */
    const click = (window: number, slot: number, input: 'pickup' | 'quickMove' = 'pickup') =>
        java.send(ContainerClick, { window, stateId: 1, slot, button: 0, input, changed: [], carried: null });

    /** The player's session on the server. */
    const mason = () =>
        loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Mason')!;

    /** Empties the inventory, gives the stacks, and waits until the client has them. */
    const give = async (...stacks: readonly string[]) => {
        // Fails on an inventory that is already empty, as vanilla's does.
        await loopback.command('clear Mason');
        const last = stacks.length - 1;
        // The hotbar's slots are 36 to 44 of the inventory window, filled in order.
        const given = java.next(ContainerSetContent, ({ window, items }) => window === 0 && items[36 + last] !== null);
        for (const stack of stacks) expect((await loopback.command(`give Mason ${stack}`)).ran).toBe(true);
        await untilReceived(given, `${stacks.join(', ')} never came`);
    };

    /** Places a block two blocks east of the player, clicks it, and waits for its screen. */
    const open = async (block: string, x: number): Promise<JavaPayload<typeof OpenScreen>> => {
        const pose = java.getPose()!;
        const at = { x: Math.floor(pose.x) + x, y: Math.floor(pose.y), z: Math.floor(pose.z) };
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

    /** The next stack shown in a window's slot that is the given item. */
    const shownIn = (window: number, slot: number, item: string) =>
        java.next(
            ContainerSetSlot,
            (shown) => shown.window === window && shown.slot === slot && shown.item?.item === ITEMS.idOf(item)
        );

    it('cuts stone into the recipe it picks, and keeps cutting with the same pick', async () => {
        await give('stone 4');
        const { window, menu } = await open('stonecutter_block', 2);
        expect(menu).toBe('minecraft:stonecutter');

        // The hotbar's first slot, window slot 29, shift-clicked into the input. The input's list
        // starts with nothing picked.
        const unpicked = java.next(ContainerSetData, (data) => data.window === window && data.value === -1);
        click(window, 29, 'quickMove');
        await untilReceived(unpicked, 'the stonecutter never cleared its pick');

        const picked = java.next(ContainerSetData, (data) => data.window === window && data.value === 0);
        const result = java.next(
            ContainerSetSlot,
            (slot) => slot.window === window && slot.slot === 1 && slot.item !== null
        );
        java.send(ContainerButtonClick, { window, button: 0 });
        await untilReceived(picked, 'the stonecutter never showed the pick');
        const { item: cut } = await untilReceived(result, 'the stonecutter never showed what it cuts');

        const carried = java.next(SetCursorItem, ({ item }) => item !== null && item.item === cut?.item);
        click(window, 1);
        await untilReceived(carried, 'the cut stack never came onto the cursor');

        const session = mason();
        expect(session.getOpenBlockContainer()?.inputs[0]?.getAmount()).toBe(3);
        expect(session.getOpenBlockContainer()?.pickedRecipe).toBe(0);
        expect(session.getPlayer().getInventory().container('cursor').get(0)?.getAmount()).toBe(cut?.count);

        // Put down in the main inventory's first slot, window slot 2, for the next screen's cursor.
        const putDown = java.next(SetCursorItem, ({ item }) => item === null);
        click(window, 2);
        await untilReceived(putDown, 'the cut stack never left the cursor');
    });

    it('upgrades a diamond sword to netherite at a smithing table', async () => {
        await give('netherite_upgrade_smithing_template', 'diamond_sword', 'netherite_ingot');
        const { window, menu } = await open('smithing_table', 4);
        expect(menu).toBe('minecraft:smithing');

        const shown = shownIn(window, 3, 'minecraft:netherite_sword');
        // The hotbar's first three slots, window slots 31 to 33, each into the slot that takes it.
        for (const slot of [31, 32, 33]) click(window, slot, 'quickMove');
        await untilReceived(shown, 'the smithing table never showed the netherite sword');

        const carried = java.next(SetCursorItem, ({ item }) => item?.item === ITEMS.idOf('minecraft:netherite_sword'));
        click(window, 3);
        await untilReceived(carried, 'the netherite sword never came onto the cursor');

        const inputs = mason().getOpenBlockContainer()?.inputs ?? [];
        expect([inputs[0] ?? null, inputs[1] ?? null, inputs[2] ?? null]).toEqual([null, null, null]);
    });
});
