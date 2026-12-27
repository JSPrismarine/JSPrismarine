import type { WorldActions } from '@jsprismarine/block-behaviors';
import { Vector3 } from '@jsprismarine/math';
import { Gametype, WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import type { BlockEntityData } from '../../content/world/adapter';
import type { ServerContent } from '../../content/ServerContent';
import CraftingInput from '../../crafting/CraftingInput';
import { DISABLED_SLOTS_FIELD } from '../../inventory/crafterSlots';
import HumanInventory from '../../inventory/HumanInventory';
import type { StackAnswer, StackSlot, StackStep, StackStore } from '../../inventory/stackRequest';
import { Item } from '../../item/Item';
import type { HandlerLog } from '../../player/context/HandlerContext';
import type PlayerSession from '../../player/PlayerSession';
import type { OpenBlockContainer } from '../../player/PlayerSession';
import type { SessionPresenter } from '../../player/presenter/SessionPresenter';
import type Server from '../../Server';
import { beaconContent } from '../../testing/beaconContent.test-utils';
import { inputContext } from '../../testing/handlerContext.test.helper';
import { stubPlayerPort } from '../../testing/playerPort.test.helper';
import { stub } from '../../testing/stub.test.helper';
import type { World } from '../../world/World';
import MoveStacksHandler from './MoveStacksHandler';

/** Content with the vanilla items, which know what burns and what is worn where. */
const content = beaconContent();

/** A slot of a store, labeled by the store's place in the list and the slot. */
const at = (store: StackStore, index: number): StackSlot => ({
    store,
    index,
    label: { container: ['inventory', 'armor', 'cursor', 'station', 'block'].indexOf(store), slot: index }
});

/**
 * A player with `screen` open on `identifier`, whose block record starts as `record`, and who holds
 * each of `held` in a main inventory slot of its own, the first in slot 0. Runs one request at a
 * time and gives back its answer.
 */
const scene = (
    identifier: string,
    screen: WindowTypes,
    held: readonly (readonly [string, number])[],
    record: BlockEntityData = {}
) => {
    let data = record;
    /** The block standing at the screen's position, which a test may swap out. */
    const standing = { identifier };
    const blocks = stub<WorldActions>({
        getBlockData: () => data,
        setBlockData: (_at, written) => {
            data = written;
        }
    });
    const served: ServerContent = {
        ...content,
        world: { ...content.world, blockWorld: { ...content.world.blockWorld, at: () => blocks } }
    };
    const inventory = new HumanInventory();
    for (const [slot, [name, count]] of held.entries()) {
        inventory.container('inventory').set(slot, new Item({ name, count, content }));
    }
    const open: OpenBlockContainer = {
        windowId: 3,
        position: new Vector3(2, 1, 0),
        identifier,
        screen,
        inputs: [null, null, null],
        bookshelfPower: 0
    };
    const answers: StackAnswer[] = [];
    let payouts = 0;
    /** Where the player's eyes are, which a test may move. */
    const eyes = { at: new Vector3(0, 1, 0) };
    const session: PlayerSession = stub<PlayerSession>({
        getPlayer: () =>
            stubPlayerPort({
                getInventory: () => inventory,
                getCraftingInput: () => new CraftingInput(),
                // Creative, so a creative pick reaches the slot that refuses it.
                gamemode: Gametype.CREATIVE
            }),
        getInventory: () => inventory,
        getPosition: () => eyes.at,
        getFeetY: () => 1,
        getOpenBlockContainer: () => open,
        getServer: () => stub<Server>({ getContent: () => served }),
        getWorld: () =>
            stub<World>({
                dropFromPlayer: async () => {},
                payCookingExperience: () => {
                    payouts += 1;
                },
                getDimension: () => stub<ReturnType<World['getDimension']>>({ name: 'minecraft:overworld' }),
                getLevel: () => stub<ReturnType<World['getLevel']>>({ name: 'world' }),
                getViewers: () => [session],
                loadedBlockAt: () => ({ name: standing.identifier, states: {} })
            }),
        presenter: stub<SessionPresenter>({
            answerStackRequests: () => ({ add: (answer) => void answers.push(answer), show: async () => {} })
        })
    });
    const request = async (...steps: StackStep[]): Promise<StackAnswer | undefined> => {
        const { context, settled } = inputContext(session, {
            services: { content: served },
            log: stub<HandlerLog>({ debug: () => {} })
        });
        new MoveStacksHandler().handle(
            { kind: 'moveStacks', requests: [{ id: -1, steps }], names: { station: [], grid: 0 } },
            context
        );
        await settled();
        return answers.at(-1);
    };
    /** Moves the whole stack in main inventory slot `from` to a slot. */
    const put = (from: number, to: StackSlot) => request({ kind: 'move', from: at('inventory', from), to });
    const items = () => data.items?.map((item) => (item ? [item.identifier, item.count] : null)) ?? [];
    return { inventory, open, request, put, items, payouts: () => payouts, standing, eyes };
};

/** The answer to a request a slot refused because it does not take the stack. */
const cannotPlace = { accepted: false, refusal: 'cannotPlace' };

describe("MoveStacksHandler holds a Bedrock client's moves to what a slot takes", () => {
    // @bdsSee furnace-fuel-slot
    it("refuses anything but fuel in a furnace's fuel slot", async () => {
        const { put, items } = scene('minecraft:furnace', WindowTypes.FURNACE, [
            ['minecraft:stone', 1],
            ['minecraft:coal', 1]
        ]);

        expect(await put(0, at('block', 1))).toMatchObject(cannotPlace);
        expect(await put(1, at('block', 1))).toMatchObject({ accepted: true });
        expect(items()).toEqual([null, ['minecraft:coal', 1], null]);
    });

    // @bdsSee furnace-fuel-slot
    it("takes a stack in a furnace's result slot, and pays out only for taking it back", async () => {
        const { put, request, items, payouts } = scene('minecraft:furnace', WindowTypes.FURNACE, [
            ['minecraft:stone', 1]
        ]);

        expect(await put(0, at('block', 2))).toMatchObject({ accepted: true });
        expect(items()).toEqual([null, null, ['minecraft:stone', 1]]);
        expect(payouts()).toBe(0);

        expect(await request({ kind: 'move', from: at('block', 2), to: at('inventory', 5) })).toMatchObject({
            accepted: true
        });
        expect(payouts()).toBe(1);
    });

    // @bdsSee furnace-fuel-bucket
    it("takes one empty bucket in a furnace's fuel slot and refuses two", async () => {
        const { put } = scene('minecraft:furnace', WindowTypes.FURNACE, [
            ['minecraft:bucket', 2],
            ['minecraft:bucket', 1]
        ]);

        expect(await put(0, at('block', 1))).toMatchObject(cannotPlace);
        expect(await put(1, at('block', 1))).toMatchObject({ accepted: true });
    });

    // @bdsSee shulker-box-slots
    it('refuses a shulker box in a shulker box and takes a stone', async () => {
        const { put } = scene('minecraft:undyed_shulker_box', WindowTypes.CONTAINER, [
            ['minecraft:undyed_shulker_box', 1],
            ['minecraft:stone', 1]
        ]);

        expect(await put(0, at('block', 0))).toMatchObject(cannotPlace);
        expect(await put(1, at('block', 1))).toMatchObject({ accepted: true });
    });

    // @bdsSee crafter-disabled-slot
    it("takes a stack in a crafter's slot its player turned off, as the pinned servers do", async () => {
        const { put, items } = scene('minecraft:crafter', WindowTypes.CRAFTER, [['minecraft:stone', 1]], {
            [DISABLED_SLOTS_FIELD]: [4]
        });

        expect(await put(0, at('block', 4))).toMatchObject({ accepted: true });
        expect(items()[4]).toEqual(['minecraft:stone', 1]);
    });

    // @bdsSee brewing-stand-slots
    it("takes anything in a brewing stand's ingredient slot and refuses a glass bottle or a stone elsewhere", async () => {
        const { put } = scene('minecraft:brewing_stand', WindowTypes.BREWING_STAND, [
            ['minecraft:glass_bottle', 1],
            ['minecraft:stone', 1],
            ['minecraft:stone', 1]
        ]);

        expect(await put(0, at('block', 0))).toMatchObject(cannotPlace);
        expect(await put(1, at('block', 4))).toMatchObject(cannotPlace);
        expect(await put(2, at('block', 3))).toMatchObject({ accepted: true });
    });

    it('takes a potion out of a brewing stand bottle slot', async () => {
        const { request, items } = scene('minecraft:brewing_stand', WindowTypes.BREWING_STAND, [], {
            items: [{ identifier: 'minecraft:iron_ingot', count: 1 }, undefined, undefined, undefined, undefined]
        });

        expect(await request({ kind: 'move', from: at('block', 0), to: at('inventory', 0) })).toMatchObject({
            accepted: true
        });
        expect(items()[0]).toBeNull();
    });

    // @bdsSee enchanting-table-slots
    it("refuses a stone in an enchanting table's lapis slot and two items in its item slot", async () => {
        const { put, open } = scene('minecraft:enchanting_table', WindowTypes.ENCHANTMENT, [
            ['minecraft:stone', 1],
            ['minecraft:book', 2]
        ]);

        expect(await put(0, at('station', 1))).toMatchObject(cannotPlace);
        expect(await put(1, at('station', 0))).toMatchObject(cannotPlace);
        expect(open.inputs).toEqual([null, null, null]);
    });

    // @bdsSee beacon-payment-slot
    it("refuses a stone and two iron ingots in a beacon's payment slot and takes one ingot", async () => {
        const { put } = scene('minecraft:beacon', WindowTypes.BEACON, [
            ['minecraft:stone', 1],
            ['minecraft:iron_ingot', 2],
            ['minecraft:iron_ingot', 1]
        ]);

        expect(await put(0, at('station', 0))).toMatchObject(cannotPlace);
        expect(await put(1, at('station', 0))).toMatchObject(cannotPlace);
        expect(await put(2, at('station', 0))).toMatchObject({ accepted: true });
    });

    // @bdsSee armor-slots
    it('refuses a stone and a chestplate on the head and takes a helmet', async () => {
        const { put, inventory } = scene('minecraft:chest', WindowTypes.CONTAINER, [
            ['minecraft:stone', 1],
            ['minecraft:iron_chestplate', 1],
            ['minecraft:iron_helmet', 1]
        ]);

        expect(await put(0, at('armor', 0))).toMatchObject(cannotPlace);
        expect(await put(1, at('armor', 0))).toMatchObject(cannotPlace);
        expect(await put(2, at('armor', 0))).toMatchObject({ accepted: true });
        expect(inventory.container('armor').get(0)?.getName()).toBe('minecraft:iron_helmet');
    });

    it('refuses a swap or a trade of places that would put a stack where it does not go', async () => {
        const { request, inventory, items } = scene('minecraft:furnace', WindowTypes.FURNACE, [
            ['minecraft:coal', 1],
            ['minecraft:stone', 1]
        ]);
        expect(await request({ kind: 'move', from: at('inventory', 0), to: at('block', 1) })).toMatchObject({
            accepted: true
        });

        // The stone would take the coal's place in the fuel slot either way.
        expect(await request({ kind: 'swap', first: at('inventory', 1), second: at('block', 1) })).toMatchObject(
            cannotPlace
        );
        expect(await request({ kind: 'move', from: at('block', 1), to: at('inventory', 1) })).toMatchObject(
            cannotPlace
        );
        expect(items()).toEqual([null, ['minecraft:coal', 1], null]);
        expect(inventory.container('inventory').get(1)?.getName()).toBe('minecraft:stone');
    });

    it('refuses a creative pick put where it does not go', async () => {
        const { request } = scene('minecraft:furnace', WindowTypes.FURNACE, []);
        const runtimeId = content.items.registry.idOf('minecraft:stone') ?? 0;

        expect(
            await request(
                { kind: 'create', item: { name: 'minecraft:stone', runtimeId, meta: 0 } },
                { kind: 'placeCreated', to: at('block', 1), count: 1 }
            )
        ).toMatchObject(cannotPlace);
    });
});

describe("MoveStacksHandler reaches a block's slots only while its screen is still valid", () => {
    it('refuses a move into a chest once the chest is gone', async () => {
        const { put, items, standing, inventory } = scene('minecraft:chest', WindowTypes.CONTAINER, [
            ['minecraft:stone', 1]
        ]);
        standing.identifier = 'minecraft:air';

        expect(await put(0, at('block', 0))).toMatchObject({ accepted: false });
        expect(items()).toEqual([]);
        expect(inventory.container('inventory').get(0)?.getName()).toBe('minecraft:stone');
    });

    it("refuses a move into a chest once the player's eyes are its interaction range plus 4 from the chest's box", async () => {
        const { put, eyes } = scene('minecraft:chest', WindowTypes.CONTAINER, [
            ['minecraft:stone', 1],
            ['minecraft:stone', 1]
        ]);

        // The chest's box ends at x = 3, and a creative player reaches 5 blocks, so 9 from the box.
        // From 11.9 the eyes are 8.9 from the box and 9.4 from the chest's middle.
        eyes.at = new Vector3(11.9, 1.5, 0.5);
        expect(await put(0, at('block', 0))).toMatchObject({ accepted: true });
        eyes.at = new Vector3(12, 1.5, 0.5);
        expect(await put(1, at('block', 1))).toMatchObject({ accepted: false });
    });

    it("refuses a move into a workstation's slots once the player left the block's world", async () => {
        const { put, open } = scene('minecraft:anvil', WindowTypes.ANVIL, [['minecraft:iron_sword', 1]]);
        // A world other than the one the player is in now, which the scene makes afresh per read.
        Object.assign(open, { world: {} });

        expect(await put(0, at('station', 0))).toMatchObject({ accepted: false });
        expect(open.inputs[0]).toBeNull();
    });

    it('still takes a stack in a furnace that lit while its screen was open', async () => {
        const { put, standing } = scene('minecraft:furnace', WindowTypes.FURNACE, [['minecraft:coal', 1]]);
        standing.identifier = 'minecraft:lit_furnace';

        expect(await put(0, at('block', 1))).toMatchObject({ accepted: true });
    });
});
