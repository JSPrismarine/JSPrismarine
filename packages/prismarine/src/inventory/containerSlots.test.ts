import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import {
    blockSlotName,
    blockSlotOf,
    clientSlotOrder,
    mountScreenSlotOf,
    mountWindowOrder,
    screenStoresSlots
} from './containerSlots';

describe('the slots a block screen owns', () => {
    it('numbers a chest from zero under one container', () => {
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.LEVEL_ENTITY_CONTAINER, 0, 27)).toBe(0);
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.LEVEL_ENTITY_CONTAINER, 26, 27)).toBe(26);
    });

    it('stops at the block slot count, so a double chest reaches 53 and a single one does not', () => {
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.LEVEL_ENTITY_CONTAINER, 27, 27)).toBeNull();
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.LEVEL_ENTITY_CONTAINER, 53, 54)).toBe(53);
    });

    it('answers a barrel and a shulker box under their own container names too', () => {
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.BARREL_CONTAINER, 3, 27)).toBe(3);
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.SHULKER_BOX_CONTAINER, 3, 27)).toBe(3);
    });

    it("puts a furnace's three slots in Bedrock's order: input, fuel, output", () => {
        expect(blockSlotOf(WindowTypes.FURNACE, ContainerUiId.FURNACE_INGREDIENT_CONTAINER, 0, 3)).toBe(0);
        expect(blockSlotOf(WindowTypes.FURNACE, ContainerUiId.FURNACE_FUEL_CONTAINER, 1, 3)).toBe(1);
        expect(blockSlotOf(WindowTypes.FURNACE, ContainerUiId.FURNACE_RESULT_CONTAINER, 2, 3)).toBe(2);
    });

    it('gives a blast furnace and a smoker their own ingredient container', () => {
        expect(blockSlotOf(WindowTypes.BLAST_FURNACE, ContainerUiId.BLAST_FURNACE_INGREDIENT_CONTAINER, 0, 3)).toBe(0);
        expect(blockSlotOf(WindowTypes.SMOKER, ContainerUiId.SMOKER_INGREDIENT_CONTAINER, 0, 3)).toBe(0);
    });

    it("reads a brewing stand's client slots, the ingredient 0 and the bottles 1 to 3, as its own", () => {
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_INPUT_CONTAINER, 0, 5)).toBe(3);
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 1, 5)).toBe(0);
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 3, 5)).toBe(2);
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_FUEL_CONTAINER, 4, 5)).toBe(4);
    });

    it("refuses a brewing stand's client slot under another run's container", () => {
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 0, 5)).toBeNull();
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_RESULT_CONTAINER, 4, 5)).toBeNull();
        expect(blockSlotOf(WindowTypes.BREWING_STAND, ContainerUiId.BREWING_STAND_INPUT_CONTAINER, 3, 5)).toBeNull();
    });

    it("names a crafter's slots as a storage block's", () => {
        expect(blockSlotOf(WindowTypes.CRAFTER, ContainerUiId.LEVEL_ENTITY_CONTAINER, 4, 9)).toBe(4);
        expect(blockSlotOf(WindowTypes.CRAFTER, ContainerUiId.CRAFTER_LEVEL_ENTITY_CONTAINER, 4, 9)).toBeNull();
    });

    it('refuses a container name the open screen does not use', () => {
        expect(blockSlotOf(WindowTypes.CONTAINER, ContainerUiId.FURNACE_FUEL_CONTAINER, 0, 27)).toBeNull();
        expect(blockSlotOf(WindowTypes.ENCHANTMENT, ContainerUiId.LEVEL_ENTITY_CONTAINER, 0, 27)).toBeNull();
    });

    it('names a slot back the way the client numbers it', () => {
        expect(blockSlotName(WindowTypes.CONTAINER, 30)).toEqual({
            containerId: ContainerUiId.LEVEL_ENTITY_CONTAINER,
            slotId: 30
        });
        expect(blockSlotName(WindowTypes.FURNACE, 1)).toEqual({
            containerId: ContainerUiId.FURNACE_FUEL_CONTAINER,
            slotId: 1
        });
        expect(blockSlotName(WindowTypes.BREWING_STAND, 4)).toEqual({
            containerId: ContainerUiId.BREWING_STAND_FUEL_CONTAINER,
            slotId: 4
        });
        expect(blockSlotName(WindowTypes.BREWING_STAND, 0)).toEqual({
            containerId: ContainerUiId.BREWING_STAND_RESULT_CONTAINER,
            slotId: 1
        });
        expect(blockSlotName(WindowTypes.BREWING_STAND, 3)).toEqual({
            containerId: ContainerUiId.BREWING_STAND_INPUT_CONTAINER,
            slotId: 0
        });
    });

    it("orders a brewing stand's slots as the client numbers them, and a chest's as its own", () => {
        const stand = ['bottle 0', 'bottle 1', 'bottle 2', 'ingredient', 'fuel'];
        expect(clientSlotOrder(WindowTypes.BREWING_STAND, stand)).toEqual([
            'ingredient',
            'bottle 0',
            'bottle 1',
            'bottle 2',
            'fuel'
        ]);
        expect(clientSlotOrder(WindowTypes.CONTAINER, ['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
    });

    it('says which screens store slots at all, so a workstation never builds a store', () => {
        expect(screenStoresSlots(WindowTypes.CONTAINER)).toBe(true);
        expect(screenStoresSlots(WindowTypes.HOPPER)).toBe(true);
        expect(screenStoresSlots(WindowTypes.CRAFTER)).toBe(true);
        expect(screenStoresSlots(WindowTypes.ENCHANTMENT)).toBe(false);
        expect(screenStoresSlots(WindowTypes.ANVIL)).toBe(false);
        expect(screenStoresSlots(WindowTypes.WORKBENCH)).toBe(false);
    });
});

/**
 * A chested donkey's screen, saddle, no armor, then 15 chest slots, behind its container's 16, and
 * a llama's, no saddle, its carpet, then 6 chest slots, behind its container's 7.
 * @bdsSee chest-donkey
 * @bdsSee chest-llama
 */
describe("the slots of a mount's screen", () => {
    const donkey = [0, undefined, ...Array.from({ length: 15 }, (_unused, index) => index + 1)];
    const llama = [undefined, 0, 1, 2, 3, 4, 5, 6];

    it("finds the screen slot a request names under LEVEL_ENTITY_CONTAINER by the mount's container slot", () => {
        expect(mountScreenSlotOf(donkey, ContainerUiId.LEVEL_ENTITY_CONTAINER, 0)).toBe(0);
        expect(mountScreenSlotOf(donkey, ContainerUiId.LEVEL_ENTITY_CONTAINER, 1)).toBe(2);
        expect(mountScreenSlotOf(donkey, ContainerUiId.LEVEL_ENTITY_CONTAINER, 15)).toBe(16);
        expect(mountScreenSlotOf(llama, ContainerUiId.LEVEL_ENTITY_CONTAINER, 0)).toBe(1);
        expect(mountScreenSlotOf(llama, ContainerUiId.LEVEL_ENTITY_CONTAINER, 1)).toBe(2);
    });

    it('names no slot past the container, and none under another container', () => {
        expect(mountScreenSlotOf(donkey, ContainerUiId.LEVEL_ENTITY_CONTAINER, 16)).toBeNull();
        expect(mountScreenSlotOf(donkey, ContainerUiId.LEVEL_ENTITY_CONTAINER, -1)).toBeNull();
        expect(mountScreenSlotOf(donkey, ContainerUiId.HORSE_EQUIP_CONTAINER, 1)).toBeNull();
    });

    it("lays the screen's slots out in the container's order for the window, leaving out the slots it lacks", () => {
        const items = donkey.map((slot) => (slot === undefined ? 'none' : `slot ${slot}`));
        const window = mountWindowOrder(donkey, items, 'empty');
        expect(window).toHaveLength(16);
        expect(window[0]).toBe('slot 0');
        expect(window[1]).toBe('slot 1');
        expect(window[15]).toBe('slot 15');
        expect(mountWindowOrder(llama, ['none', 'carpet', 'a', 'b', 'c', 'd', 'e', 'f'], 'empty')).toEqual([
            'carpet',
            'a',
            'b',
            'c',
            'd',
            'e',
            'f'
        ]);
        expect(mountWindowOrder([0, 1], ['saddle', 'armor'], 'empty')).toEqual(['saddle', 'armor']);
    });
});
