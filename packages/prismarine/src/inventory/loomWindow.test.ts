import { describe, expect, it } from 'vitest';

import { LOOM_BANNER, LOOM_DYE, LOOM_PATTERN } from '../crafting/loom';
import { loomContent, openLoom } from '../crafting/loom.test-utils';
import { Item } from '../item/Item';
import { clickWindow } from './containerClicks';
import HumanInventory from './HumanInventory';
import { LOOM_RESULT_SLOT, loomWindow } from './loomWindow';

/** An empty loom over a fresh inventory, with content that knows banners, dyes and pattern items. */
const scene = () => {
    const content = loomContent();
    const inventory = new HumanInventory();
    const open = openLoom(content);
    open.inputs.fill(null);
    const window = loomWindow(inventory, {
        get: (slot) => open.inputs[slot] ?? null,
        set: (slot, item) => {
            open.inputs[slot] = item;
        }
    });
    const shiftClick = (slot: number) => clickWindow(window, { slot, button: 0, input: 'quickMove' }, false);
    const give = (slot: number, name: string, count = 1) =>
        inventory.container('inventory').set(slot, new Item({ name, count, content }));
    const own = (slot: number) => inventory.container('inventory').get(slot)?.getName() ?? null;
    return { open, window, shiftClick, give, own };
};

/** The window slot of the main inventory's first slot. */
const MAIN = 4;

describe('loomWindow', () => {
    it('shift-clicks a banner, a dye and a pattern item each into its own slot', () => {
        const { open, shiftClick, give } = scene();
        give(9, 'minecraft:flower_banner_pattern');
        give(10, 'minecraft:red_dye', 4);
        give(11, 'minecraft:banner', 2);

        for (const slot of [MAIN, MAIN + 1, MAIN + 2]) shiftClick(slot);

        expect([LOOM_BANNER, LOOM_DYE, LOOM_PATTERN].map((slot) => open.inputs[slot]?.getName() ?? null)).toEqual([
            'minecraft:banner',
            'minecraft:red_dye',
            'minecraft:flower_banner_pattern'
        ]);
    });

    it('keeps any other stack out of the loom, moving it to the hotbar instead', () => {
        const { open, shiftClick, give, own } = scene();
        give(9, 'minecraft:stone', 3);

        shiftClick(MAIN);

        expect(open.inputs.every((item) => item === null)).toBe(true);
        expect(own(0)).toBe('minecraft:stone');
    });

    it('takes no click on the result', () => {
        const { window } = scene();

        expect(clickWindow(window, { slot: LOOM_RESULT_SLOT, button: 0, input: 'pickup' }, false).applied).toBe(false);
    });
});
