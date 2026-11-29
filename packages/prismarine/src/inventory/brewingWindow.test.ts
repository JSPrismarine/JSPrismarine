import { describe, expect, it } from 'vitest';

import { Item } from '../item/Item';
import { brewingWindow } from './brewingWindow';
import { clickWindow } from './containerClicks';
import type { ContainerClick } from './containerClicks';
import type { OpenContainerSlots } from './containerStore';
import HumanInventory from './HumanInventory';

/** A brewing stand's five slots, which keep what is written to them. */
const standSlots = (): OpenContainerSlots => {
    const held: (Item | null)[] = [null, null, null, null, null];
    return {
        size: held.length,
        get: (slot) => held[slot] ?? null,
        set: (slot, item) => {
            held[slot] = item;
        },
        rollBack: () => {},
        commit: () => {}
    };
};

const POTION_INPUTS = new Set(['minecraft:potion', 'minecraft:glass_bottle']);
const REAGENTS = new Set(['minecraft:nether_wart', 'minecraft:blaze_powder']);

/** A stand that brews potions with nether wart or blaze powder and burns blaze powder, over a fresh inventory. */
const scene = () => {
    const inventory = new HumanInventory();
    const block = standSlots();
    const window = brewingWindow(block, inventory, {
        potionInput: (item) => POTION_INPUTS.has(item.getName()),
        reagent: (item) => REAGENTS.has(item.getName()),
        fuel: (item) => item.getName() === 'minecraft:blaze_powder'
    });
    const click = (slot: number, button: number, input: ContainerClick['input'] = 'pickup') =>
        clickWindow(window, { slot, button, input }, false);
    const held = (item: Item | null) => (item === null ? null : [item.getName(), item.getAmount()]);
    const own = (slot: number) => inventory.container('inventory').get(slot);
    const give = (slot: number, name: string, count: number) =>
        inventory.container('inventory').set(slot, new Item({ name, count }));
    return { inventory, block, click, held, own, give };
};

/** The main inventory's first slot in the window: after the three bottles, the ingredient and the fuel. */
const MAIN = 5;

describe('brewingWindow', () => {
    it('shift-clicks bottles one to a slot, the ingredient above them and blaze powder into the fuel', () => {
        const { block, click, held, own, give } = scene();
        give(9, 'minecraft:potion', 1);
        give(10, 'minecraft:glass_bottle', 4);
        give(11, 'minecraft:nether_wart', 3);
        give(12, 'minecraft:blaze_powder', 2);

        click(MAIN, 0, 'quickMove');
        click(MAIN + 1, 0, 'quickMove');
        click(MAIN + 2, 0, 'quickMove');
        click(MAIN + 3, 0, 'quickMove');

        expect([0, 1, 2, 3, 4].map((slot) => held(block.get(slot)))).toEqual([
            ['minecraft:potion', 1],
            ['minecraft:glass_bottle', 1],
            ['minecraft:glass_bottle', 1],
            ['minecraft:nether_wart', 3],
            ['minecraft:blaze_powder', 2]
        ]);
        expect(held(own(10))).toEqual(['minecraft:glass_bottle', 2]);
    });

    it('shift-clicks blaze powder into the ingredient only when none of it fits in the fuel', () => {
        const { block, click, held, give } = scene();
        block.set(4, new Item({ name: 'minecraft:blaze_powder', count: 64 }));
        give(9, 'minecraft:blaze_powder', 5);

        click(MAIN, 0, 'quickMove');

        expect([held(block.get(3)), held(block.get(4))]).toEqual([
            ['minecraft:blaze_powder', 5],
            ['minecraft:blaze_powder', 64]
        ]);
    });

    it('takes only what each slot takes, and one bottle in a bottle slot', () => {
        const { inventory, block, click } = scene();
        inventory.container('cursor').set(0, new Item({ name: 'minecraft:glass_bottle', count: 3 }));

        expect(click(3, 0).applied).toBe(false);
        expect(click(4, 0).applied).toBe(false);
        expect(click(0, 0).applied).toBe(true);
        expect([block.get(0)?.getAmount(), inventory.container('cursor').get(0)?.getAmount()]).toEqual([1, 2]);

        inventory.container('cursor').set(0, new Item({ name: 'minecraft:stone', count: 1 }));
        expect(click(1, 0).applied).toBe(false);
    });

    it("shift-clicks a stand's stack into the hotbar from its end", () => {
        const { block, click, held, own } = scene();
        block.set(0, new Item({ name: 'minecraft:potion', count: 1 }));

        click(0, 0, 'quickMove');

        expect([held(block.get(0)), held(own(8))]).toEqual([null, ['minecraft:potion', 1]]);
    });

    it('shift-clicks what the stand takes nothing of between the main inventory and the hotbar', () => {
        const { click, held, own, give } = scene();
        give(9, 'minecraft:stone', 1);

        click(MAIN, 0, 'quickMove');

        expect([held(own(9)), held(own(0))]).toEqual([null, ['minecraft:stone', 1]]);
    });
});
