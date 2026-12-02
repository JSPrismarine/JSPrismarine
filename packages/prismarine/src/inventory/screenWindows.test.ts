import type { WorldActions } from '@jsprismarine/block-behaviors';
import { Vector3 } from '@jsprismarine/math';
import { WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import type { ServerContent } from '../content/ServerContent';
import { Item } from '../item/Item';
import type PlayerSession from '../player/PlayerSession';
import type { OpenBlockContainer } from '../player/PlayerSession';
import type Server from '../Server';
import { beaconContent } from '../testing/beaconContent.test-utils';
import { stubPlayerPort } from '../testing/playerPort.test.helper';
import { stub } from '../testing/stub.test.helper';
import type { World } from '../world/World';
import type { OpenContainerSlots } from './containerStore';
import { DISABLED_SLOTS_FIELD } from './crafterSlots';
import HumanInventory from './HumanInventory';
import { slotCapacity } from './screenWindows';

/** Content with the vanilla items, which know what burns and what is worn where. */
const content = beaconContent();

const item = (name: string, count = 1) => new Item({ name, count, content });

/** A block's slots that hold nothing. */
const emptyBlock = (size: number): OpenContainerSlots => ({
    size,
    get: () => null,
    set: () => {},
    rollBack: () => {},
    commit: () => {}
});

/** A player with `screen` open on `identifier`, a block whose record turns off `disabled` crafter slots. */
const player = (identifier: string, screen: WindowTypes, disabled: readonly number[] = []): PlayerSession => {
    const blocks = stub<WorldActions>({ getBlockData: () => ({ [DISABLED_SLOTS_FIELD]: [...disabled] }) });
    const served: ServerContent = {
        ...content,
        world: { ...content.world, blockWorld: { ...content.world.blockWorld, at: () => blocks } }
    };
    const open: OpenBlockContainer = {
        windowId: 3,
        position: new Vector3(2, 1, 0),
        identifier,
        screen,
        inputs: [null, null],
        bookshelfPower: 0
    };
    const inventory = new HumanInventory();
    return stub<PlayerSession>({
        getPlayer: () => stubPlayerPort({ getInventory: () => inventory }),
        getOpenBlockContainer: () => open,
        getServer: () => stub<Server>({ getContent: () => served }),
        getWorld: () =>
            stub<World>({
                getDimension: () => stub<ReturnType<World['getDimension']>>({ name: 'minecraft:overworld' }),
                getLevel: () => stub<ReturnType<World['getLevel']>>({ name: 'world' })
            })
    });
};

describe('slotCapacity', () => {
    it("reads a furnace's fuel and result slots from its window", () => {
        const session = player('minecraft:furnace', WindowTypes.FURNACE);
        const block = emptyBlock(3);
        const fuel = { store: 'block', index: 1 } as const;

        expect(slotCapacity(session, fuel, item('minecraft:stone'), block)).toBe(0);
        expect(slotCapacity(session, fuel, item('minecraft:coal'), block)).toBe(64);
        expect(slotCapacity(session, fuel, item('minecraft:bucket'), block)).toBe(1);
        expect(slotCapacity(session, { store: 'block', index: 2 }, item('minecraft:coal'), block)).toBe(0);
        expect(slotCapacity(session, { store: 'block', index: 0 }, item('minecraft:stone'), block)).toBe(64);
    });

    it("refuses a shulker box in a shulker box's slot", () => {
        const session = player('minecraft:undyed_shulker_box', WindowTypes.CONTAINER);
        const slot = { store: 'block', index: 0 } as const;

        expect(slotCapacity(session, slot, item('minecraft:undyed_shulker_box'), emptyBlock(27))).toBe(0);
        expect(slotCapacity(session, slot, item('minecraft:stone'), emptyBlock(27))).toBe(64);
    });

    it("refuses anything in a crafter's slot its player turned off, as a Java click is refused", () => {
        const session = player('minecraft:crafter', WindowTypes.CRAFTER, [4]);

        expect(slotCapacity(session, { store: 'block', index: 4 }, item('minecraft:stone'), emptyBlock(9))).toBe(0);
        expect(slotCapacity(session, { store: 'block', index: 0 }, item('minecraft:stone'), emptyBlock(9))).toBe(64);
    });

    it("holds a beacon's payment slot to one payment item", () => {
        const session = player('minecraft:beacon', WindowTypes.BEACON);
        const payment = { store: 'station', index: 0 } as const;

        expect(slotCapacity(session, payment, item('minecraft:stone'), null)).toBe(0);
        expect(slotCapacity(session, payment, item('minecraft:iron_ingot', 2), null)).toBe(1);
    });

    it("holds an enchanting table's item slot to one item and its lapis slot to lapis", () => {
        const session = player('minecraft:enchanting_table', WindowTypes.ENCHANTMENT);

        expect(slotCapacity(session, { store: 'station', index: 0 }, item('minecraft:book', 2), null)).toBe(1);
        expect(slotCapacity(session, { store: 'station', index: 1 }, item('minecraft:stone'), null)).toBe(0);
        expect(slotCapacity(session, { store: 'station', index: 1 }, item('minecraft:lapis_lazuli'), null)).toBe(64);
    });

    it('takes one piece of armor in the slot it is worn in, and nothing else there', () => {
        const session = player('minecraft:chest', WindowTypes.CONTAINER);

        expect(slotCapacity(session, { store: 'armor', index: 0 }, item('minecraft:iron_helmet'), null)).toBe(1);
        expect(slotCapacity(session, { store: 'armor', index: 0 }, item('minecraft:iron_chestplate'), null)).toBe(0);
        expect(slotCapacity(session, { store: 'armor', index: 1 }, item('minecraft:iron_chestplate'), null)).toBe(1);
        expect(slotCapacity(session, { store: 'armor', index: 0 }, item('minecraft:stone'), null)).toBe(0);
    });

    it('takes a full stack in a slot no window rule covers', () => {
        const session = player('minecraft:anvil', WindowTypes.ANVIL);

        expect(slotCapacity(session, { store: 'station', index: 0 }, item('minecraft:stone'), null)).toBe(64);
        expect(slotCapacity(session, { store: 'inventory', index: 0 }, item('minecraft:stone'), null)).toBe(64);
    });
});
