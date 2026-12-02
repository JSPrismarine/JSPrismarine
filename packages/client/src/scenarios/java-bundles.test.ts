// @module-tag integration

/**
 * A Java Edition client with a bundle: it picks the bundle up, clicks it on a stack of sticks,
 * which go into the bundle, and is shown the bundle holding them. Then a right click on an empty
 * slot takes the sticks back out.
 */
import { ContainerClick, ContainerSetContent, SetCursorItem } from '@jsprismarine/protocol/java/packet/play';
import { ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

/** The inventory window's first and second hotbar slots, and a main inventory slot. */
const HOTBAR = 36;
const MAIN = 9;

describe('java-bundles', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-bundles',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Packer');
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

    /** A click on a slot of the inventory window: the left button, or the right with `button` 1. */
    const click = (slot: number, button = 0) =>
        java.send(ContainerClick, {
            window: 0,
            stateId: 1,
            slot,
            button,
            input: 'pickup',
            changed: [],
            carried: null
        });

    it('puts sticks in a bundle with a click, is shown them in it, and takes them out again', async () => {
        const packer = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Packer')!;
        const given = java.next(
            ContainerSetContent,
            ({ window, items }) => window === 0 && items[HOTBAR + 1]?.item === ITEMS.idOf('minecraft:stick')
        );
        expect((await loopback.command('give Packer bundle')).ran).toBe(true);
        expect((await loopback.command('give Packer stick 10')).ran).toBe(true);
        await untilReceived(given, 'the bundle and the sticks never came');

        click(HOTBAR);
        const packed = java.next(
            SetCursorItem,
            ({ item }) => item?.components?.['minecraft:bundle_contents'] !== undefined
        );
        click(HOTBAR + 1);
        const { item: bundle } = await untilReceived(packed, 'the bundle on the cursor never showed the sticks');
        expect(bundle?.components?.['minecraft:bundle_contents']).toEqual([
            { item: ITEMS.idOf('minecraft:stick'), count: 10 }
        ]);
        const inventory = packer.getPlayer().getInventory();
        expect(inventory.container('inventory').get(1)).toBeNull();

        const emptied = java.next(
            SetCursorItem,
            ({ item }) =>
                item?.item === ITEMS.idOf('minecraft:bundle') &&
                item?.components?.['minecraft:bundle_contents'] === undefined
        );
        click(MAIN, 1);
        await untilReceived(emptied, 'the bundle never showed empty after a right click');
        const sticks = inventory.container('inventory').get(MAIN);
        expect([sticks?.getName(), sticks?.getAmount()]).toEqual(['minecraft:stick', 10]);
    });
});
