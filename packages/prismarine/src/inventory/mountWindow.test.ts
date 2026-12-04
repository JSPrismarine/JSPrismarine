import { describe, expect, it } from 'vitest';

import type { DataEntity } from '../entity/data/DataEntity';
import { Item } from '../item/Item';
import type { OpenMount } from '../player/PlayerSession';
import { stub } from '../testing/stub.test.helper';
import { clickWindow } from './containerClicks';
import HumanInventory from './HumanInventory';
import { ItemContainer } from './ItemContainer';
import { mountContainerSlots, mountSlotItemsOf, mountWindow } from './mountWindow';

/** A donkey's 16 slots: its saddle at 0, then its chest; the screen shows no armor slot for it. */
const donkey = () => {
    const container = new ItemContainer(16);
    const mount = stub<Pick<DataEntity, 'body'>>({
        body: stub<DataEntity['body']>({
            inventory: stub<DataEntity['body']['inventory']>({
                containerNamed: (name: string) => (name === 'inventory' ? container : undefined)
            })
        })
    });
    const open: OpenMount = {
        entity: 40n,
        slots: [0, undefined, ...Array.from({ length: 15 }, (_, index) => index + 1)],
        columns: 5
    };
    return { container, mount, open };
};

/** The window's own numbers for a donkey: saddle 0, armor 1, the chest from 2, the main inventory from 17. */
const CHEST = 2;
const MAIN = 17;

describe('mountWindow', () => {
    it("shows each screen slot's item, an armor slot the mount lacks empty", () => {
        const { container, mount, open } = donkey();
        container.set(0, new Item({ name: 'minecraft:saddle', count: 1 }));
        container.set(1, new Item({ name: 'minecraft:stick', count: 3 }));

        const items = mountSlotItemsOf(mount, open.slots).map((item) => item?.getName() ?? null);

        expect(items.slice(0, 3)).toEqual(['minecraft:saddle', null, 'minecraft:stick']);
        expect(items).toHaveLength(17);
    });

    it('moves a chest stack into the player slots, and keeps it in the mount only once committed', () => {
        const { container, mount, open } = donkey();
        container.set(1, new Item({ name: 'minecraft:stick', count: 3 }));
        const inventory = new HumanInventory();
        const slots = mountContainerSlots(mount, open);
        const window = mountWindow(slots, inventory);

        expect(clickWindow(window, { slot: CHEST, button: 0, input: 'pickup' }, false).applied).toBe(true);
        expect(clickWindow(window, { slot: MAIN, button: 0, input: 'pickup' }, false).applied).toBe(true);
        expect(container.get(1)?.getName()).toBe('minecraft:stick');

        slots.commit();
        expect(container.get(1)).toBeNull();
        expect(inventory.container('inventory').get(9)?.getAmount()).toBe(3);
    });

    it('refuses a click on the saddle or the armor slot', () => {
        const { container, mount, open } = donkey();
        container.set(0, new Item({ name: 'minecraft:saddle', count: 1 }));
        const window = mountWindow(mountContainerSlots(mount, open), new HumanInventory());

        expect(clickWindow(window, { slot: 0, button: 0, input: 'pickup' }, false).applied).toBe(false);
        expect(clickWindow(window, { slot: 1, button: 0, input: 'pickup' }, false).applied).toBe(false);
    });
});
