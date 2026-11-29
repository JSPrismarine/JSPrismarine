// @module-tag integration

/**
 * A Java Edition client at an enchanting table: it opens the table, puts a pickaxe and lapis in it,
 * is shown the rows and takes one. The enchantments come from the Java vanilla datapack, which only
 * the real-data job has.
 */
import {
    ContainerButtonClick,
    ContainerClick,
    ContainerSetContent,
    ContainerSetData,
    ContainerSetSlot,
    OpenScreen,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-enchanting', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-enchanting',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Enchanter');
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

    it('enchants a pickaxe with a row it was shown, paying for it with lapis and levels', async () => {
        const enchanter = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Enchanter')!;
        const pose = java.getPose()!;
        const table = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${table.x} ${table.y} ${table.z} enchanting_table`)).ran).toBe(true);
        const given = java.next(
            ContainerSetContent,
            ({ window, items }) => window === 0 && (items[37]?.count ?? 0) === 10
        );
        expect((await loopback.command('give Enchanter diamond_pickaxe')).ran).toBe(true);
        expect((await loopback.command('give Enchanter lapis_lazuli 10')).ran).toBe(true);
        expect((await loopback.command('xp add Enchanter 30 levels')).ran).toBe(true);
        await untilReceived(given, 'the pickaxe and the lapis never came');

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
        const { window, menu } = await untilReceived(opened, 'the enchanting table never opened');
        expect(menu).toBe('minecraft:enchantment');

        // The hotbar's first slots, window slots 29 and 30, shift-clicked into the table: the
        // pickaxe into its item slot and the lapis into the lapis slot. Each hint is a property of
        // its own, 4 to 6, which a row with something to give sets to an enchantment's id.
        const hints = [4, 5, 6].map((property) =>
            java.next(ContainerSetData, (data) => data.window === window && data.property === property)
        );
        click(window, 29, 'quickMove');
        click(window, 30, 'quickMove');
        const shown = await untilReceived(Promise.all(hints), 'the table never showed its rows');
        const row = shown.findIndex(({ value }) => value >= 0);
        expect(row).toBeGreaterThanOrEqual(0);

        const enchanted = java.next(
            ContainerSetSlot,
            (slot) => slot.window === window && slot.slot === 0 && slot.item !== null
        );
        java.send(ContainerButtonClick, { window, button: row });
        await untilReceived(enchanted, 'the client was never shown the enchanted pickaxe');

        const open = enchanter.getOpenBlockContainer()!;
        expect(open.inputs[0]?.getEnchantments().size ?? 0).toBeGreaterThan(0);
        expect(open.inputs[1]?.getAmount()).toBe(10 - (row + 1));
        expect(enchanter.getPlayer().getExperience().getLevel()).toBe(30 - (row + 1));
    });
});
