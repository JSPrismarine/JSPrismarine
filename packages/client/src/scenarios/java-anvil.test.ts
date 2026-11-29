// @module-tag integration

/**
 * A Java Edition client at an anvil: it opens the anvil, puts a sword in it, names the sword, is
 * shown the result and its cost, and takes it. The anvil's rules read the Java vanilla datapack's
 * enchantments and tags, which only the real-data job has.
 */
import {
    ContainerClick,
    ContainerSetContent,
    ContainerSetData,
    ContainerSetSlot,
    OpenScreen,
    RenameItem,
    SetCursorItem,
    UseItemOn
} from '@jsprismarine/protocol/java/packet/play';
import { ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-anvil', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-anvil',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Smith');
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

    it('names a sword it put in, is shown the result and the cost, and takes it for its levels', async () => {
        const smith = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Smith')!;
        const pose = java.getPose()!;
        const anvil = { x: Math.floor(pose.x) + 2, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        expect((await loopback.command(`setblock ${anvil.x} ${anvil.y} ${anvil.z} anvil`)).ran).toBe(true);
        const given = java.next(ContainerSetContent, ({ window, items }) => window === 0 && items[36] !== null);
        expect((await loopback.command('give Smith diamond_sword')).ran).toBe(true);
        expect((await loopback.command('xp add Smith 5 levels')).ran).toBe(true);
        await untilReceived(given, 'the sword never came');

        const opened = java.next(OpenScreen);
        java.send(UseItemOn, {
            hand: 0,
            position: anvil,
            face: 1,
            cursorX: 0.5,
            cursorY: 1,
            cursorZ: 0.5,
            inside: false,
            worldBorderHit: false,
            sequence: 1
        });
        const { window, menu } = await untilReceived(opened, 'the anvil never opened');
        expect(menu).toBe('minecraft:anvil');

        // The hotbar's first slot, window slot 30, shift-clicked into the anvil's left slot.
        click(window, 30, 'quickMove');
        const cost = java.next(
            ContainerSetData,
            (data) => data.window === window && data.property === 0 && data.value > 0
        );
        const shown = java.next(
            ContainerSetSlot,
            (slot) =>
                slot.window === window && slot.slot === 2 && slot.item?.item === ITEMS.idOf('minecraft:diamond_sword')
        );
        java.send(RenameItem, { name: 'Edge' });
        const { value: levels } = await untilReceived(cost, 'the anvil never showed what the name costs');
        await untilReceived(shown, 'the anvil never showed the named sword');

        const carried = java.next(SetCursorItem, ({ item }) => item?.item === ITEMS.idOf('minecraft:diamond_sword'));
        click(window, 2);
        await untilReceived(carried, 'the named sword never came onto the cursor');

        const cursor = smith.getPlayer().getInventory().container('cursor').get(0);
        expect(cursor?.getCustomName()).toBe('Edge');
        expect(smith.getOpenBlockContainer()?.inputs[0] ?? null).toBeNull();
        expect(smith.getPlayer().getExperience().getLevel()).toBe(5 - levels);
    });
});
