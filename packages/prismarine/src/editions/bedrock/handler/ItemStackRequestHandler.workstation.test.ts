/**
 * A player enchanting an item and repairing one, through the real request path.
 *
 * Both rules were already written and tested in `enchantment/`, and neither had a caller: the
 * table and the anvil opened no screen and nothing turned a client's `ItemStackRequest` into a
 * `takeEnchantingRow` or a `takeFromAnvil`. What this file checks is the path between the two,
 * from the `PLACE` that drops an item into the table to the stack that comes back enchanted.
 *
 * The enchantment bodies are copied from Java 26.3's `data/minecraft/enchantment/`.
 */
import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';
import { Vector3 } from '@jsprismarine/math';
import { describe, expect, it } from 'vitest';

import { definitionOf, definitionsOf } from '../../../content/ContentOptions';
import { buildServerContent } from '../../../content/ServerContent';
import type { ServerContent } from '../../../content/ServerContent';
import { fixtureBlockPalette, fixtureItemDefinitions } from '../../../content/testing';
import CraftingInput from '../../../crafting/CraftingInput';
import { AttributeIds, Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import HumanInventory from '../../../inventory/HumanInventory';
import { Item } from '../../../item/Item';
import { stubPlayerPort } from '../../../testing/playerPort.test.helper';
import type Server from '../../../Server';
import { enchantingRows, enchantmentSeedOf } from '../../../enchantment/enchantingTable';
import { stub } from '../../../testing/stub.test.helper';
import { serverInputContext } from '../../../testing/serverInputContext.test.helper';
import { playerKeyOf } from '../../../playerIdentity';
import { experienceIn } from '../../../testing/storePlayer.test.helper';
import type { World } from '../../../world/World';
import type { Logger } from '@jsprismarine/logger';
import type { OpenBlockContainer } from '../../../player/PlayerSession';
import type PlayerSession from '../../../player/PlayerSession';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import ItemStackResponsePacket, {
    ItemStackResponseResult
} from '@jsprismarine/protocol/bedrock/packet/ItemStackResponsePacket';
import type { ItemStackRequest, ItemStackRequestSlotInfo } from '@jsprismarine/protocol';
import { ItemStackRequestActionType } from '@jsprismarine/protocol';
import ItemStackRequestHandler from './ItemStackRequestHandler';
import { bedrockStackAnswers } from '../stackAnswers';
import { refreshEnchantOptions } from '../../../enchantment/enchantingTable';
import type { SessionPresenter, ShownEnchantOffer } from '../../../player/presenter/SessionPresenter';

/** Both enchantments are mainhand mining ones, which is what a pickaxe can take. */
const MINING = {
    anvil_cost: 1,
    description: { translate: 'enchantment' },
    slots: ['mainhand'],
    supported_items: '#minecraft:enchantable/mining',
    primary_items: '#minecraft:enchantable/mining',
    weight: 10
};

const content = (): ServerContent =>
    buildServerContent({
        load: () => ({
            definitions: definitionsOf({
                enchantments: new Map([
                    [
                        'minecraft:efficiency',
                        definitionOf('enchantments', 'minecraft:efficiency', {
                            ...MINING,
                            max_level: 5,
                            max_cost: { base: 51, per_level_above_first: 10 },
                            min_cost: { base: 1, per_level_above_first: 10 },
                            effects: {}
                        })
                    ],
                    [
                        'minecraft:unbreaking',
                        definitionOf('enchantments', 'minecraft:unbreaking', {
                            ...MINING,
                            anvil_cost: 2,
                            max_level: 3,
                            max_cost: { base: 56, per_level_above_first: 8 },
                            min_cost: { base: 5, per_level_above_first: 8 },
                            weight: 5,
                            effects: {}
                        })
                    ]
                ]),
                tags: new Map([
                    [
                        'item/minecraft:enchantable/mining',
                        definitionOf('tags', 'item/minecraft:enchantable/mining', {
                            values: ['minecraft:diamond_pickaxe']
                        })
                    ],
                    [
                        'enchantment/minecraft:in_enchanting_table',
                        definitionOf('tags', 'enchantment/minecraft:in_enchanting_table', {
                            values: ['minecraft:efficiency', 'minecraft:unbreaking']
                        })
                    ]
                ])
            }),
            diagnostics: []
        }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: fixtureItemDefinitions()
    });

const slot = (slotId: number, containerId = ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY): ItemStackRequestSlotInfo => ({
    container: { containerId, dynamicId: null },
    slotId,
    stackNetId: 0
});

const pickaxe = () => new Item({ name: 'minecraft:diamond_pickaxe' });

/** A table or an anvil standing at the origin, with nothing in it yet. */
const openScreen = (screen: WindowTypes): OpenBlockContainer => ({
    windowId: 1,
    position: new Vector3(0, 64, 0),
    identifier: screen === WindowTypes.ANVIL ? 'minecraft:anvil' : 'minecraft:enchanting_table',
    screen,
    inputs: [null, null, null],
    // Fifteen bookshelves' worth, which is what gives the table rows worth taking. The real
    // path fills this from `refreshEnchantOptions`, which counts them.
    bookshelfPower: 15
});

/** Each scene's player runtime id. Distinct from each other and from
 * real entities' ids, because the enchantment seed is kept by it. */
let nextRuntimeId = 1n << 40n;

/** A player at a workstation, with the levels to pay for what it offers. */
const scene = (open: OpenBlockContainer) => {
    const built = content();
    const inventory = new HumanInventory();
    const attributes = new Attributes(Attributes.getPlayerDefaults());
    const sent: NetworkPacket[] = [];
    /** Each set of rows the table was shown. */
    const shown: (readonly ShownEnchantOffer[])[] = [];
    /** The experience each orb the world was asked to drop carried. */
    const orbs: number[] = [];

    const server = stub<Server>({
        getLogger: () => stub<Logger>({ debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }),
        getContent: () => built,
        // Table seed creation and post-enchant rerolls share the server RNG, so keep this path repeatable.
        getRandom: () => () => 0.25
    });

    const runtimeId = nextRuntimeId++;
    const name = `workstation-tester-${runtimeId}`;
    // The player as the request's steps read it, through its session.
    const player: PlayerSession = stub<PlayerSession>({
        getType: () => 'minecraft:player',
        // Its own name, because per-player services are keyed by the name of a player with no XUID.
        getName: () => name,
        keyed: () => ({ key: playerKeyOf({ name, xuid: '' }), server }),
        getRuntimeId: () => runtimeId,
        getServer: () => server,
        getWorld: () =>
            stub<World>({
                // The workstation itself, ringed by bookshelves.
                loadedBlockAt: (x: number, y: number, z: number) => ({
                    name: x === 0 && y === 64 && z === 0 ? open.identifier : 'minecraft:bookshelf',
                    states: {}
                }),
                getViewers: () => [],
                dataEntities: () =>
                    stub<ReturnType<World['dataEntities']>>({
                        runtime: stub<ReturnType<World['dataEntities']>['runtime']>({
                            experienceOrbs: stub<ReturnType<World['dataEntities']>['runtime']['experienceOrbs']>({
                                award: (_at, amount) => {
                                    orbs.push(amount);
                                    return [];
                                }
                            })
                        })
                    })
            }),
        getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }) as never,
        getEquipment: () => ({}),
        getInventory: () => inventory,
        attributes,
        getExperience: () => experienceIn(attributes),
        isSprinting: () => false,
        gamemode: 0,
        isSneaking: () => false,
        isFlying: () => false,
        getFood: () => 20,
        getSaturation: () => 5,
        // What the request's steps move.
        getPlayer: () => stubPlayerPort({ getInventory: () => inventory, getCraftingInput: () => new CraftingInput() }),
        getOpenBlockContainer: () => open,
        send: async (packet: NetworkPacket) => void sent.push(packet),
        presenter: stub<SessionPresenter>({
            showEnchantOffers: async (_window, offers) => void shown.push(offers),
            answerStackRequests: () => bedrockStackAnswers(inventory, async (packet) => void sent.push(packet))
        })
    });
    const session = player;

    attributes.setValue(AttributeIds.PlayerLevel, 30);

    // Pinned, because an unseeded player draws one at random and which of the three rows has
    // anything in it is a function of the seed.
    const seed = enchantmentSeedOf(player.keyed(), 1234);

    const run = async (requests: ItemStackRequest[]) => {
        const { context, settled } = serverInputContext(server, session);
        new ItemStackRequestHandler().handle(Object.assign(new ItemStackRequestPacket(), { requests }), context);
        await settled();

        // The answer to these requests, not to an earlier run's.
        const response = sent.findLast((packet): packet is ItemStackResponsePacket => {
            return packet instanceof ItemStackResponsePacket;
        });
        if (!response) throw new Error('no ItemStackResponsePacket was sent');
        return response;
    };

    /** The one-based net id of the first row with something in it at this seed and power. */
    const filledRow = (stack: Item): number => {
        if (built === undefined) throw new Error('no content to draw rows from');

        const rows = enchantingRows(built.enchantments, stack, seed, open.bookshelfPower);
        const index = rows.findIndex((row) => row.picks.length > 0);
        if (index === -1) throw new Error('no row has anything in it');

        return index + 1;
    };

    return { player, inventory, attributes, sent, shown, orbs, run, open, filledRow, seed };
};

/** One request moving the stack in slot 0 into the workstation's item slot. */
const placeInWorkstation = (containerId: number): ItemStackRequest => ({
    requestId: -1,
    actions: [
        {
            type: ItemStackRequestActionType.PLACE,
            count: 1,
            source: slot(0),
            destination: slot(0, containerId)
        }
    ],
    filterStrings: [],
    filterStringCause: 0
});

describe('a workstation screen', () => {
    describe('the enchanting table', () => {
        it('takes a stack into its input slot and redraws the rows', async () => {
            const { inventory, run, open, shown } = scene(openScreen(WindowTypes.ENCHANTMENT));
            inventory.container('inventory').set(0, pickaxe().withCount(1));

            const response = await run([placeInWorkstation(ContainerUiId.ENCHANTING_INPUT_CONTAINER)]);

            expect(response.responses[0]?.result).toBe(ItemStackResponseResult.OK);
            expect(open.inputs[0]?.getName()).toBe('minecraft:diamond_pickaxe');
            expect(inventory.container('inventory').get(0)).toBeNull();

            // The table's offers are a function of the stack, so putting one in redraws them.
            expect(shown.at(-1)?.some((offer) => offer.cost > 0)).toBe(true);

            // And the answer names the container the client knows that slot by.
            const named = response.responses[0]?.containers.map((container) => container.container.containerId);
            expect(named).toContain(ContainerUiId.ENCHANTING_INPUT_CONTAINER);
        });

        it('counts the bookshelves from loaded blocks only', async () => {
            // The count runs in the input step, which must not load a chunk to look at a block.
            const open = openScreen(WindowTypes.ENCHANTMENT);
            open.inputs[0] = pickaxe();
            const { player } = scene(open);
            const { enchantments } = content();
            const asked: string[] = [];

            await refreshEnchantOptions(player, open, enchantments, {
                loadedBlockAt: (x: number, y: number, z: number) => void asked.push(`${x} ${y} ${z}`)
            });
            expect(open.bookshelfPower).toBe(0);
            expect(asked.length).toBeGreaterThan(0);

            // A full ring two blocks out, with the gap around the table empty.
            await refreshEnchantOptions(player, open, enchantments, {
                loadedBlockAt: (x: number, _y: number, z: number) => ({
                    name: Math.max(Math.abs(x), Math.abs(z)) === 2 ? 'minecraft:bookshelf' : 'minecraft:air',
                    states: {}
                })
            });
            expect(open.bookshelfPower).toBe(15);
        });

        /** A pickaxe in the table and `lapis` lapis beside it, with the row worth taking. */
        const tableWith = async (lapis: number) => {
            const table = scene(openScreen(WindowTypes.ENCHANTMENT));
            table.inventory.container('inventory').set(0, pickaxe().withCount(1));
            await table.run([placeInWorkstation(ContainerUiId.ENCHANTING_INPUT_CONTAINER)]);
            if (lapis > 0) table.open.inputs[1] = new Item({ name: 'minecraft:lapis_lazuli', count: lapis });
            return { ...table, row: table.filledRow(pickaxe()) };
        };

        /** A request taking row `row` (one-based) and placing the result in `to`, after `steps`. */
        const takeRow = (
            row: number,
            to: ItemStackRequestSlotInfo,
            steps: ItemStackRequest['actions'] = []
        ): ItemStackRequest => ({
            requestId: -3,
            actions: [
                { type: ItemStackRequestActionType.CRAFTING_RECIPE, recipeNetId: row, repetitions: 1 },
                ...steps,
                {
                    type: ItemStackRequestActionType.PLACE,
                    count: 1,
                    source: slot(0, ContainerUiId.CREATED_OUTPUT),
                    destination: to
                }
            ],
            filterStrings: [],
            filterStringCause: 0
        });

        it('enchants the stack and charges the levels and the lapis when a row is taken', async () => {
            const { inventory, attributes, run, open, row } = await tableWith(3);

            const response = await run([takeRow(row, slot(5))]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.OK);

            const enchanted = inventory.container('inventory').get(5);
            expect(enchanted?.getName()).toBe('minecraft:diamond_pickaxe');
            expect(enchanted?.getEnchantments().size).toBeGreaterThan(0);

            // Paid for in levels and in lapis, one per place of the row, and the item is gone.
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30 - row);
            expect(open.inputs[0]).toBeNull();
            expect(open.inputs[1]?.getAmount() ?? 0).toBe(3 - row);
        });

        it('takes a row whose steps spend the item and the lapis, and puts it back in the table', async () => {
            const { attributes, run, open, row } = await tableWith(3);

            const response = await run([
                takeRow(row, slot(0, ContainerUiId.ENCHANTING_INPUT_CONTAINER), [
                    {
                        type: ItemStackRequestActionType.CRAFTING_CONSUME_INPUT,
                        count: 1,
                        source: slot(0, ContainerUiId.ENCHANTING_INPUT_CONTAINER)
                    },
                    {
                        type: ItemStackRequestActionType.CRAFTING_CONSUME_INPUT,
                        count: row,
                        source: slot(0, ContainerUiId.ENCHANTING_MATERIAL_CONTAINER)
                    }
                ])
            ]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.OK);
            expect(open.inputs[0]?.getEnchantments().size).toBeGreaterThan(0);
            expect(open.inputs[1]?.getAmount() ?? 0).toBe(3 - row);
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30 - row);
        });

        it('refuses a row with no lapis in the table to pay for it', async () => {
            const { attributes, run, open, row } = await tableWith(0);

            const response = await run([takeRow(row, slot(5))]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.ERROR);
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30);
            expect(open.inputs[0]?.getEnchantments().size).toBe(0);
        });

        it('charges nothing and keeps the seed when a later action refuses the request', async () => {
            const { player, attributes, run, open, row } = await tableWith(3);
            const before = enchantmentSeedOf(player.keyed());

            // Slot 99 is no slot of the inventory, so the place is refused.
            const response = await run([takeRow(row, slot(99))]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.ERROR);
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30);
            expect(enchantmentSeedOf(player.keyed())).toBe(before);
            expect(open.inputs[0]?.getEnchantments().size).toBe(0);
            expect(open.inputs[1]?.getAmount()).toBe(3);
        });

        it('refuses a row with nothing in the table', async () => {
            const { run } = scene(openScreen(WindowTypes.ENCHANTMENT));

            const response = await run([
                {
                    requestId: -5,
                    actions: [{ type: ItemStackRequestActionType.CRAFTING_RECIPE, recipeNetId: 1, repetitions: 1 }],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);

            expect(response.responses[0]?.result).toBe(ItemStackResponseResult.ERROR);
        });
    });

    describe('the grindstone', () => {
        it('merges two worn tools of one kind with 5 % of the maximum besides, and spends both', async () => {
            const { inventory, run, open } = scene(openScreen(WindowTypes.GRINDSTONE));
            const max = pickaxe().getMaxDurability();
            const worn = () => {
                const tool = pickaxe();
                tool.durability = 100;
                return tool;
            };
            inventory.container('inventory').set(0, worn());
            inventory.container('inventory').set(1, worn());

            await run([placeInWorkstation(ContainerUiId.GRINDSTONE_INPUT_CONTAINER)]);
            await run([
                {
                    requestId: -7,
                    actions: [
                        {
                            type: ItemStackRequestActionType.PLACE,
                            count: 1,
                            source: slot(1),
                            destination: slot(0, ContainerUiId.GRINDSTONE_ADDITIONAL_CONTAINER)
                        }
                    ],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);
            const response = await run([
                {
                    requestId: -9,
                    actions: [
                        { type: ItemStackRequestActionType.CRAFT_REPAIR_AND_DISENCHANT, repetitions: 1 },
                        {
                            type: ItemStackRequestActionType.PLACE,
                            count: 1,
                            source: slot(0, ContainerUiId.CREATED_OUTPUT),
                            destination: slot(9)
                        }
                    ],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.OK);
            // Java's `GrindstoneMenu.mergeItems`: both durabilities and `max * 5 / 100`.
            expect(inventory.container('inventory').get(9)?.getDurability()).toBe(
                Math.min(max, 200 + Math.trunc((max * 5) / 100))
            );
            expect(open.inputs[0]).toBeNull();
            expect(open.inputs[1]).toBeNull();
        });

        it('drops no experience when a later action refuses the request', async () => {
            const { run, open, orbs } = scene(openScreen(WindowTypes.GRINDSTONE));
            const enchanted = pickaxe().withEnchantments(new Map([['minecraft:efficiency', 5]]));
            open.inputs[0] = enchanted;

            const take = (to: ItemStackRequestSlotInfo): ItemStackRequest => ({
                requestId: -9,
                actions: [
                    { type: ItemStackRequestActionType.CRAFT_REPAIR_AND_DISENCHANT, repetitions: 1 },
                    {
                        type: ItemStackRequestActionType.PLACE,
                        count: 1,
                        source: slot(0, ContainerUiId.CREATED_OUTPUT),
                        destination: to
                    }
                ],
                filterStrings: [],
                filterStringCause: 0
            });

            // Slot 99 is no slot of the inventory, so the place is refused.
            expect((await run([take(slot(99))])).responses.at(-1)?.result).toBe(ItemStackResponseResult.ERROR);
            expect(orbs).toEqual([]);
            expect(open.inputs[0]).toBe(enchanted);

            // The same take, accepted, drops what the enchantment was worth.
            expect((await run([take(slot(9))])).responses.at(-1)?.result).toBe(ItemStackResponseResult.OK);
            expect(orbs).toHaveLength(1);
            expect(orbs[0]).toBeGreaterThan(0);
        });

        it('refuses a grindstone craft with no grindstone open', async () => {
            const { run } = scene(openScreen(WindowTypes.ANVIL));

            const response = await run([
                {
                    requestId: -11,
                    actions: [{ type: ItemStackRequestActionType.CRAFT_REPAIR_AND_DISENCHANT, repetitions: 1 }],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);

            expect(response.responses[0]?.result).toBe(ItemStackResponseResult.ERROR);
        });
    });

    describe('the anvil', () => {
        it('repairs two of the same item and gives it the typed name', async () => {
            const { inventory, run, open } = scene(openScreen(WindowTypes.ANVIL));
            const base = pickaxe();
            const addition = pickaxe();
            base.durability = Math.floor(base.getMaxDurability() / 2);
            addition.durability = Math.floor(addition.getMaxDurability() / 2);

            inventory.container('inventory').set(0, base);
            inventory.container('inventory').set(1, addition);

            await run([placeInWorkstation(ContainerUiId.ANVIL_INPUT_CONTAINER)]);
            await run([
                {
                    requestId: -7,
                    actions: [
                        {
                            type: ItemStackRequestActionType.PLACE,
                            count: 1,
                            source: slot(1),
                            destination: slot(0, ContainerUiId.ANVIL_MATERIAL_CONTAINER)
                        }
                    ],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);

            expect(open.inputs[0]?.getName()).toBe('minecraft:diamond_pickaxe');
            expect(open.inputs[1]?.getName()).toBe('minecraft:diamond_pickaxe');

            const response = await run([
                {
                    requestId: -9,
                    actions: [
                        {
                            type: ItemStackRequestActionType.CRAFTING_RECIPE_OPTIONAL,
                            recipeNetId: 0,
                            repetitions: 0
                        },
                        {
                            type: ItemStackRequestActionType.PLACE,
                            count: 1,
                            source: slot(0, ContainerUiId.CREATED_OUTPUT),
                            destination: slot(9)
                        }
                    ],
                    filterStrings: ['Hole Maker'],
                    filterStringCause: 0
                }
            ]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.OK);

            const repaired = inventory.container('inventory').get(9);
            expect(repaired?.getName()).toBe('minecraft:diamond_pickaxe');
            expect(repaired?.getDurability()).toBeGreaterThan(base.getMaxDurability() / 2);
            expect(repaired?.getCustomName()).toBe('Hole Maker');
            expect(open.inputs[0]).toBeNull();
            expect(open.inputs[1]).toBeNull();
        });

        it('charges no levels when a later action refuses the request', async () => {
            const { attributes, run, open } = scene(openScreen(WindowTypes.ANVIL));
            const base = pickaxe();
            base.durability = Math.floor(base.getMaxDurability() / 2);
            const addition = pickaxe();
            open.inputs[0] = base;
            open.inputs[1] = addition;

            const response = await run([
                {
                    requestId: -9,
                    actions: [
                        { type: ItemStackRequestActionType.CRAFTING_RECIPE_OPTIONAL, recipeNetId: 0, repetitions: 0 },
                        {
                            type: ItemStackRequestActionType.PLACE,
                            count: 1,
                            source: slot(0, ContainerUiId.CREATED_OUTPUT),
                            destination: slot(99)
                        }
                    ],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);

            expect(response.responses.at(-1)?.result).toBe(ItemStackResponseResult.ERROR);
            expect(attributes.getValue(AttributeIds.PlayerLevel)).toBe(30);
            expect(open.inputs[0]).toBe(base);
            expect(open.inputs[1]).toBe(addition);
        });

        it('refuses a craft with no anvil open', async () => {
            const { run } = scene(openScreen(WindowTypes.ENCHANTMENT));

            const response = await run([
                {
                    requestId: -11,
                    actions: [
                        {
                            type: ItemStackRequestActionType.CRAFTING_RECIPE_OPTIONAL,
                            recipeNetId: 0,
                            repetitions: 0
                        }
                    ],
                    filterStrings: [],
                    filterStringCause: 0
                }
            ]);

            expect(response.responses[0]?.result).toBe(ItemStackResponseResult.ERROR);
        });
    });
});
