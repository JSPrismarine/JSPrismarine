// @module-tag integration

/**
 * A Java Edition client trading with a wandering trader: it opens the trader's screen, is sent its
 * offers, picks one, which moves the payment in from its inventory, and takes the result. The
 * trader's offers come from the Java vanilla datapack's trade sets and the Bedrock pack's entity,
 * which only the real-data job has.
 */
import {
    AddEntity,
    ContainerClick,
    ContainerSetSlot,
    Interact,
    MerchantOffers,
    OpenScreen,
    SelectTrade
} from '@jsprismarine/protocol/java/packet/play';
import { ENTITY_TYPES, ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-trading', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-trading',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Trader');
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

    it("opens a wandering trader's screen, picks an offer, and takes what it gives for the payment", async () => {
        const player = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Trader')!
            .getPlayer();
        expect((await loopback.command('give Trader emerald 64')).ran).toBe(true);
        const pose = java.getPose()!;
        const spawned = java.next(AddEntity, ({ type }) => type === ENTITY_TYPES.idOf('minecraft:wandering_trader'));
        expect((await loopback.command(`summon wandering_trader ${pose.x} ${pose.y} ${pose.z + 2}`)).ran).toBe(true);
        const { entityId } = await untilReceived(spawned, 'the wandering trader never reached the client');

        const opened = java.next(OpenScreen);
        const offered = java.next(MerchantOffers);
        java.send(Interact, { entityId, hand: 0, location: { x: 0, y: 1, z: 0 }, sneaking: false });
        const { window, menu, title } = await untilReceived(opened, "the trader's screen never opened");
        expect([menu, title]).toEqual(['minecraft:merchant', { translate: 'entity.minecraft.wandering_trader' }]);
        const { offers } = await untilReceived(offered, "the trader's offers never came");

        // The first offer that asks for emeralds alone and costs no more than the player carries.
        const emerald = ITEMS.idOf('minecraft:emerald');
        const index = offers.findIndex(
            ({ costA, costB, outOfStock }) =>
                !outOfStock && costB === null && costA.item === emerald && costA.count <= 64
        );
        expect(index).toBeGreaterThanOrEqual(0);
        const offer = offers[index]!;

        const result = java.next(
            ContainerSetSlot,
            (slot) => slot.window === window && slot.slot === 2 && slot.item?.item === offer.result?.item
        );
        java.send(SelectTrade, { item: index });
        await untilReceived(result, 'the picked offer never showed its result');

        // The emeralds the player still has, in its inventory and in the screen's payment slots.
        const session = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Trader')!;
        const emeralds = () =>
            [
                ...player.getInventory().container('inventory').items(),
                ...(session.getOpenBlockContainer()?.inputs ?? [])
            ]
                .filter((item) => item?.getName() === 'minecraft:emerald')
                .reduce((count, item) => count + (item?.getAmount() ?? 0), 0);
        expect(emeralds()).toBe(64);
        java.send(ContainerClick, {
            window,
            stateId: 1,
            slot: 2,
            button: 0,
            input: 'pickup',
            changed: [],
            carried: null
        });
        await loopback.untilJava(() => emeralds() === 64 - offer.costA.count, 'the trade never took its price');
        expect(player.getInventory().container('cursor').get(0)).not.toBeNull();
    });
});
