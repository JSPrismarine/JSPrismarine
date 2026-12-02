import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import { Item } from '../../item/Item';
import type { HandlerLog } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import { BEACON_AT, beaconContent, beaconWorld } from '../../testing/beaconContent.test-utils';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stub } from '../../testing/stub.test.helper';
import SetBeaconEffectsHandler from './SetBeaconEffectsHandler';

const content = beaconContent();

/** A player with a beacon's screen open on a pyramid of `layers`, its payment slot holding `payment`. */
const scene = (layers: number, payment: Item | null) => {
    const { world, stored, sounds, blockWorld } = beaconWorld(layers);
    const open: OpenBlockContainer = {
        windowId: 3,
        position: new Vector3(BEACON_AT.x, BEACON_AT.y, BEACON_AT.z),
        identifier: 'minecraft:beacon',
        screen: WindowTypes.BEACON,
        inputs: [payment, null, null],
        bookshelfPower: 0
    };
    const data: ReadonlyMap<number, number>[] = [];
    const shownSlots: (Item | null)[] = [];
    const session = stub<PlayerSession>({
        getOpenBlockContainer: () => open,
        getWorld: () => world,
        presenter: stub<SessionPresenter>({
            showContainerSlots: async (_window, slots) => void shownSlots.push(...slots.map(({ item }) => item))
        }),
        sendContainerData: async (_at, properties) => void data.push(properties)
    });
    const logged: string[] = [];
    const { context, settled } = inputContext(session, {
        log: stub<HandlerLog>({ debug: (message) => void logged.push(message) }),
        services: {
            content: {
                ...content,
                world: { ...content.world, blockWorld: { ...content.world.blockWorld, ...blockWorld } }
            }
        }
    });
    const choose = async (primary: string | null, secondary: string | null) => {
        new SetBeaconEffectsHandler().handle({ kind: 'setBeaconEffects', primary, secondary }, context);
        await settled();
    };
    return { open, stored, sounds, data, shownSlots, logged, choose };
};

const ingot = () => new Item({ name: 'minecraft:iron_ingot', count: 1, content });

describe('SetBeaconEffectsHandler', () => {
    it('spends the payment, keeps the effects on the beacon and shows the screen back', async () => {
        const { open, stored, sounds, data, shownSlots, choose } = scene(4, ingot());

        await choose('minecraft:haste', 'minecraft:regeneration');

        expect(open.inputs[0]).toBeNull();
        expect(stored()).toEqual({ primary: 'minecraft:haste', secondary: 'minecraft:regeneration' });
        expect(sounds).toEqual(['beacon.power']);
        expect(shownSlots).toEqual([null]);
        expect(data).toEqual([
            new Map([
                [0, 4],
                [1, 3],
                [2, 10]
            ])
        ]);
    });

    it('changes nothing for a choice the pyramid does not offer', async () => {
        const payment = ingot();
        const { open, stored, logged, choose } = scene(1, payment);

        await choose('minecraft:strength', null);

        expect(open.inputs[0]).toBe(payment);
        expect(stored()).toEqual({ primary: null, secondary: null });
        expect(logged).toEqual([
            "Refused a beacon's effects: a pyramid of 1 levels does not offer minecraft:strength and none"
        ]);
    });

    it('changes nothing with no payment, or one that does not pay', async () => {
        for (const payment of [null, new Item({ name: 'minecraft:stone', count: 1, content })]) {
            const { open, stored, choose } = scene(4, payment);

            await choose('minecraft:speed', null);

            expect(open.inputs[0]).toBe(payment);
            expect(stored()).toEqual({ primary: null, secondary: null });
        }
    });
});
