import { Gametype } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import HumanInventory from '../../inventory/HumanInventory';
import { Item } from '../../item/Item';
import type PlayerSession from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { stub } from '../../testing/stub.test.helper';
import SwapHandsHandler from './SwapHandsHandler';

/** A player in `gamemode` with a torch in hotbar slot 3 and a shield in its off hand. */
const scene = (gamemode: Gametype) => {
    const inventory = new HumanInventory();
    inventory.setHandSlot(3);
    inventory.container('inventory').set(3, new Item({ runtimeId: 5, name: 'minecraft:torch', count: 16 }));
    inventory.container('offhand').set(0, new Item({ runtimeId: 6, name: 'minecraft:shield', count: 1 }));
    const resent: string[] = [];
    const session = stub<PlayerSession>({
        getPlayer: () => stubPlayerPort({ gamemode, getInventory: () => inventory, takeItemUseTicks: () => 0 }),
        inputs: () => stub<ReturnType<PlayerSession['inputs']>>({ cancelPlayerMeal: () => {} }),
        sendOwnSlot: async (container, slot) => void resent.push(`${container} ${slot}`)
    });
    const swap = async () => {
        const { context, settled } = inputContext(session);
        new SwapHandsHandler().handle({ kind: 'swapHands' }, context);
        await settled();
    };
    const hands = () => [
        inventory.container('inventory').get(3)?.getName() ?? null,
        inventory.container('offhand').get(0)?.getName() ?? null
    ];
    return { swap, resent, hands, inventory };
};

describe('SwapHandsHandler', () => {
    it('swaps the stacks in the two hands and shows the client both slots', async () => {
        const { swap, resent, hands } = scene(Gametype.SURVIVAL);

        await swap();

        expect(hands()).toEqual(['minecraft:shield', 'minecraft:torch']);
        expect(resent).toEqual(['inventory 3', 'offhand 0']);
    });

    it('moves a stack into an empty hand', async () => {
        const { swap, hands, inventory } = scene(Gametype.SURVIVAL);
        inventory.container('offhand').set(0, null);

        await swap();

        expect(hands()).toEqual([null, 'minecraft:torch']);
    });

    it('swaps nothing for a spectator', async () => {
        const { swap, resent, hands } = scene(Gametype.SPECTATOR);

        await swap();

        expect(hands()).toEqual(['minecraft:torch', 'minecraft:shield']);
        expect(resent).toEqual([]);
    });
});
