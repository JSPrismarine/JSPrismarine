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

    it('opens nothing for a screen with slots and properties of its own', () => {
        expect(javaScreenOf('minecraft:furnace', WindowTypes.FURNACE, 3)).toBeUndefined();
        expect(javaScreenOf('minecraft:crafting_table', WindowTypes.WORKBENCH, 0)).toBeUndefined();
    });
});
