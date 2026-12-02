import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import CraftingInput from '../../crafting/CraftingInput';
import HumanInventory from '../../inventory/HumanInventory';
import { bundleItemToTake } from '../../item/bundleContents';
import { Item } from '../../item/Item';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { stub } from '../../testing/stub.test.helper';
import SelectBundleItemHandler from './SelectBundleItemHandler';

/** A bundle holding three stacks, newest first. */
const filledBundle = (): Item =>
    new Item({ name: 'minecraft:bundle' }).withComponents({
        'minecraft:bundle_contents': [
            { id: 'minecraft:diamond', count: 3 },
            { id: 'minecraft:stick', count: 10 },
            { id: 'minecraft:apple', count: 1 }
        ]
    });

/** An anvil's screen with the bundle in its first input. */
const anvilWith = (item: Item): OpenBlockContainer => ({
    windowId: 2,
    position: new Vector3(0, 0, 0),
    identifier: 'minecraft:anvil',
    screen: WindowTypes.ANVIL,
    inputs: [item, null],
    bookshelfPower: 0
});

/** Hands the handler a pick, and reports what it sent. */
const pick = async (
    { slot, index }: { slot: number; index: number },
    inventory: HumanInventory,
    open?: OpenBlockContainer
) => {
    const craftingInput = new CraftingInput();
    const session = stub<PlayerSession>({
        getPlayer: () => stubPlayerPort({ getInventory: () => inventory, getCraftingInput: () => craftingInput }),
        getOpenBlockContainer: () => open
    });
    const { context, outputs, settled } = inputContext(session);
    new SelectBundleItemHandler().handle({ kind: 'selectBundleItem', slot, index }, context);
    await settled();
    return { outputs };
};

describe('SelectBundleItemHandler', () => {
    it('puts the pick on the bundle in a hotbar slot of the inventory window, and sends nothing', async () => {
        const inventory = new HumanInventory();
        const bundle = filledBundle();
        inventory.container('inventory').set(0, bundle);

        // The inventory window shows the hotbar from slot 36.
        const { outputs } = await pick({ slot: 36, index: 2 }, inventory);

        expect(inventory.container('inventory').get(0)).toBe(bundle);
        expect(bundle.selectedBundleItem).toBe(2);
        expect(bundleItemToTake(bundle)).toBe(2);
        expect(outputs).toEqual([]);
    });

    it("numbers the slots as the open screen does, its own first and then the player's", async () => {
        const inventory = new HumanInventory();
        const inAnvil = filledBundle();
        const inHotbar = filledBundle();
        inventory.container('inventory').set(0, inHotbar);
        const open = anvilWith(inAnvil);

        await pick({ slot: 0, index: 1 }, inventory, open);
        // An anvil's screen shows three slots of its own, then the main inventory and the hotbar.
        await pick({ slot: 3 + 27, index: 2 }, inventory, open);

        expect(inAnvil.selectedBundleItem).toBe(1);
        expect(inHotbar.selectedBundleItem).toBe(2);
    });

    it('clears the pick for -1, and leaves a slot without a bundle alone', async () => {
        const inventory = new HumanInventory();
        const bundle = filledBundle();
        const stick = new Item({ name: 'minecraft:stick' });
        inventory.container('inventory').set(0, bundle);
        inventory.container('inventory').set(1, stick);

        await pick({ slot: 36, index: 1 }, inventory);
        await pick({ slot: 36, index: -1 }, inventory);
        await pick({ slot: 37, index: 0 }, inventory);
        await pick({ slot: 99, index: 0 }, inventory);

        expect(bundle.selectedBundleItem).toBe(-1);
        expect(stick.selectedBundleItem).toBe(-1);
    });
});
