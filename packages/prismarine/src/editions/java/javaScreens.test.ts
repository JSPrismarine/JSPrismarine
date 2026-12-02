import { WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import { javaScreenOf } from './javaScreens';

describe('javaScreenOf', () => {
    it('opens a chest as three rows, and two side by side as six under the double chest title', () => {
        expect(javaScreenOf('minecraft:chest', WindowTypes.CONTAINER, 27)).toEqual({
            menu: 'minecraft:generic_9x3',
            title: 'container.chest'
        });
        expect(javaScreenOf('minecraft:trapped_chest', WindowTypes.CONTAINER, 54)).toEqual({
            menu: 'minecraft:generic_9x6',
            title: 'container.chestDouble'
        });
    });

    it('names each storage block as vanilla does', () => {
        expect(javaScreenOf('minecraft:barrel', WindowTypes.CONTAINER, 27)?.title).toBe('container.barrel');
        expect(javaScreenOf('minecraft:ender_chest', WindowTypes.CONTAINER, 27)?.title).toBe('container.enderchest');
        expect(javaScreenOf('minecraft:red_shulker_box', WindowTypes.CONTAINER, 27)).toEqual({
            menu: 'minecraft:shulker_box',
            title: 'container.shulkerBox'
        });
        expect(javaScreenOf('minecraft:hopper', WindowTypes.HOPPER, 5)?.menu).toBe('minecraft:hopper');
        expect(javaScreenOf('minecraft:dropper', WindowTypes.DROPPER, 9)).toEqual({
            menu: 'minecraft:generic_3x3',
            title: 'container.dropper'
        });
    });

    it('opens each cooking station under its own menu and title', () => {
        expect(javaScreenOf('minecraft:lit_furnace', WindowTypes.FURNACE, 3)).toEqual({
            menu: 'minecraft:furnace',
            title: 'container.furnace'
        });
        expect(javaScreenOf('minecraft:blast_furnace', WindowTypes.BLAST_FURNACE, 3)?.menu).toBe(
            'minecraft:blast_furnace'
        );
        expect(javaScreenOf('minecraft:smoker', WindowTypes.SMOKER, 3)?.title).toBe('container.smoker');
    });

    it('opens a crafting table under the crafting menu, with its result and grid before the player', () => {
        expect(javaScreenOf('minecraft:crafting_table', WindowTypes.WORKBENCH, 0)).toEqual({
            menu: 'minecraft:crafting',
            title: 'container.crafting',
            slots: 10
        });
    });

    it('opens a brewing stand under its menu and title', () => {
        expect(javaScreenOf('minecraft:brewing_stand', WindowTypes.BREWING_STAND, 5)).toEqual({
            menu: 'minecraft:brewing_stand',
            title: 'container.brewing'
        });
    });

    it('opens an anvil under the anvil menu, with its two inputs and its result above the player slots', () => {
        expect(javaScreenOf('minecraft:chipped_anvil', WindowTypes.ANVIL, 0)).toEqual({
            menu: 'minecraft:anvil',
            title: 'container.repair',
            slots: 3
        });
    });

    it('opens a grindstone and a loom under their menus, with their inputs and result above the player slots', () => {
        expect(javaScreenOf('minecraft:grindstone', WindowTypes.GRINDSTONE, 0)).toEqual({
            menu: 'minecraft:grindstone',
            title: 'container.grindstone_title',
            slots: 3
        });
        expect(javaScreenOf('minecraft:loom', WindowTypes.LOOM, 0)).toEqual({
            menu: 'minecraft:loom',
            title: 'container.loom',
            slots: 4
        });
    });

    it('opens a beacon under the beacon menu, with its payment slot above the player slots', () => {
        expect(javaScreenOf('minecraft:beacon', WindowTypes.BEACON, 0)).toEqual({
            menu: 'minecraft:beacon',
            title: 'container.beacon',
            slots: 1
        });
    });

    it('opens the stonecutter, the cartography table and the smithing table with their inputs and result above the player slots', () => {
        expect(javaScreenOf('minecraft:stonecutter_block', WindowTypes.STONECUTTER, 0)).toEqual({
            menu: 'minecraft:stonecutter',
            title: 'container.stonecutter',
            slots: 2
        });
        expect(javaScreenOf('minecraft:cartography_table', WindowTypes.CARTOGRAPHY, 0)).toEqual({
            menu: 'minecraft:cartography_table',
            title: 'container.cartography_table',
            slots: 3
        });
        expect(javaScreenOf('minecraft:smithing_table', WindowTypes.SMITHING_TABLE, 0)).toEqual({
            menu: 'minecraft:smithing',
            title: 'container.upgrade',
            slots: 4
        });
    });

    it('opens nothing for a screen with slots and properties of its own', () => {
        expect(javaScreenOf('minecraft:lectern', WindowTypes.LECTERN, 0)).toBeUndefined();
    });
});
