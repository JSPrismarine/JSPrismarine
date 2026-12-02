/**
 * A player trading with a villager, through the real item stack request path.
 *
 * The offers and the economy are tested in `@jsprismarine/trading`; what this checks is the path
 * between the two: the payment moved into the screen, the request that names an offer by its
 * `netId`, the payment spent and the result taken, and the villager's state moving only when the
 * request went through.
 */
import { ContainerUiId, WindowTypes } from '@jsprismarine/minecraft';
import { Vector3 } from '@jsprismarine/math';
import { seededRandom } from '@jsprismarine/predicates';
import { Merchant, parseTradeTable } from '@jsprismarine/trading';
import type { LiveOffer, TradeContext, TradeStack } from '@jsprismarine/trading';
import { describe, expect, it } from 'vitest';

import { fixtureBlockPalette, fixtureItemDefinitions } from '../../../content/testing';
import { definitionsOf } from '../../../content/ContentOptions';
import { buildServerContent } from '../../../content/ServerContent';
import CraftingInput from '../../../crafting/CraftingInput';
import { AttributeIds, Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import HumanInventory from '../../../inventory/HumanInventory';
import { Item } from '../../../item/Item';
import type Server from '../../../Server';
import { stubPlayerPort } from '../../../testing/playerPort.test.helper';
import { stub } from '../../../testing/stub.test.helper';
import { serverInputContext } from '../../../testing/serverInputContext.test.helper';
import { PlayerComponents } from '../../../entity/playerComponents';
import type { World } from '../../../world/World';
import type { StoreActor } from '../../../entity/data/storeActors';
import type { Logger } from '@jsprismarine/logger';
import type { OpenBlockContainer, OpenTrade, TradeSource } from '../../../player/PlayerSession';
import { storedTradeStack } from '../tradeOffers';
import { itemStackToNbt } from '../../../inventory/itemNbt';
import { takeMerchantOffer } from '../../../inventory/merchantTrade';
import type { Trader } from '../../../inventory/merchantTrade';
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
import type { SessionPresenter } from '../../../player/presenter/SessionPresenter';

const FARMER = parseTradeTable(
    {
        tiers: [
            {
                total_exp_required: 0,
                groups: [
                    {
                        num_to_select: -1,
                        trades: [
                            {
                                wants: [{ item: 'minecraft:emerald', quantity: 3 }],
                                gives: [{ item: 'minecraft:bread', quantity: 6 }],
                                trader_exp: 5,
                                max_uses: 2,
                                reward_exp: true
                            }
                        ]
                    }
                ]
            },
            {
                total_exp_required: 10,
                groups: [
                    {
                        num_to_select: -1,
                        trades: [
                            {
                                wants: [{ item: 'minecraft:wheat', quantity: 20 }],
                                gives: [{ item: 'minecraft:emerald', quantity: 1 }],
                                trader_exp: 2,
                                max_uses: 16,
                                reward_exp: false
                            }
                        ]
                    }
                ]
            }
        ]
    },
    { pack: 'test' }
)!;

const slot = (slotId: number, containerId = ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY): ItemStackRequestSlotInfo => ({
    container: { containerId, dynamicId: null },
    slotId,
    stackNetId: 0
});

const scene = () => {
    const merchant = new Merchant({ table: FARMER, random: seededRandom(1) });
    const inventory = new HumanInventory();
    const attributes = new Attributes(Attributes.getPlayerDefaults());
    const craftingInput = new CraftingInput();
    const sent: NetworkPacket[] = [];
    const log: string[] = [];
    const content = buildServerContent({
        load: () => ({ definitions: definitionsOf({}), diagnostics: [] }),
        blockPalette: fixtureBlockPalette(),
        itemDefinitions: fixtureItemDefinitions()
    });
    const server = stub<Server>({
        getLogger: () => stub<Logger>({ debug: () => {}, info: () => {}, warn: () => {}, error: () => {} }),
        getContent: () => content
    });
    const open: OpenBlockContainer = {
        windowId: 1,
        position: new Vector3(0, 64, 0),
        identifier: 'minecraft:villager_v2',
        screen: WindowTypes.TRADE,
        inputs: [null, null],
        bookshelfPower: 0,
        trade: {
            trader: stub<StoreActor>({}),
            source: merchant,
            context: () => ({}),
            release: () => undefined,
            traded: (result) => void log.push(`traded ${result.traded}`)
        }
    };

    // What the request's steps move, and the components the trade pays experience into.
    const player = stubPlayerPort({
        getInventory: () => inventory,
        getCraftingInput: () => craftingInput,
        getComponents: () => new PlayerComponents(attributes, () => {})
    });

    const redraws: number[] = [];
    // The player as the request's steps hand it on, through its session.
    const session: PlayerSession = stub<PlayerSession>({
        getType: () => 'minecraft:player',
        getName: () => 'tester',
        getServer: () => server,
        getPosition: () => ({ getX: () => 0, getY: () => 64, getZ: () => 0 }) as never,
        getEquipment: () => ({}),
        getInventory: () => inventory,
        attributes,
        isSprinting: () => false,
        gamemode: 0,
        isSneaking: () => false,
        isFlying: () => false,
        getPlayer: () => player,
        getWorld: () => stub<World>({ getViewers: () => [] }),
        getOpenBlockContainer: () => open,
        send: async (packet: NetworkPacket) => void sent.push(packet),
        sendTradeOffers: async () => void redraws.push(merchant.offers()[0]?.uses ?? -1),
        presenter: stub<SessionPresenter>({
            answerStackRequests: () => bedrockStackAnswers(inventory, async (packet) => void sent.push(packet))
        })
    });

    const run = async (request: ItemStackRequest): Promise<ItemStackResponsePacket> => {
        sent.length = 0;
        const { context, settled } = serverInputContext(server, session);
        new ItemStackRequestHandler().handle(
            Object.assign(new ItemStackRequestPacket(), { requests: [request] }),
            context
        );
        await settled();
        const response = sent.find(
            (packet): packet is ItemStackResponsePacket => packet instanceof ItemStackResponsePacket
        );
        if (!response) throw new Error('no ItemStackResponsePacket was sent');
        return response;
    };

    return { merchant, inventory, attributes, open, run, log, redraws };
};

const request = (requestId: number, ...actions: ItemStackRequest['actions']): ItemStackRequest => ({
    requestId,
    actions,
    filterStrings: [],
    filterStringCause: 0
});

/** Moves `count` of the stack in inventory slot 0 into a payment slot. */
const pay = (count: number, paymentSlot = 0) =>
    request(-1, {
        type: ItemStackRequestActionType.PLACE,
        count,
        source: slot(0),
        destination: slot(
            0,
            paymentSlot === 0 ? ContainerUiId.TRADE2_INGREDIENT1_CONTAINER : ContainerUiId.TRADE2_INGREDIENT2_CONTAINER
        )
    });

/** Makes offer `netId`, spending `spend` from the first payment slot, and takes the result into slot 5. */
const makeOffer = (netId: number, spend: number) =>
    request(
        -3,
        { type: ItemStackRequestActionType.CRAFTING_RECIPE, recipeNetId: netId, repetitions: 1 },
        {
            type: ItemStackRequestActionType.CRAFTING_CONSUME_INPUT,
            count: spend,
            source: slot(0, ContainerUiId.TRADE2_INGREDIENT1_CONTAINER)
        },
        {
            type: ItemStackRequestActionType.PLACE,
            count: 6,
            source: slot(0, ContainerUiId.CREATED_OUTPUT),
            destination: slot(5)
        }
    );

describe('a villager trade screen', () => {
    it('spends the payment, hands over the result and moves the villager', async () => {
        const { merchant, inventory, open, run, log, redraws } = scene();
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:emerald', count: 3 }));
        await run(pay(3));

        const response = await run(makeOffer(1, 3));

        expect(response.responses[0]?.result).toBe(ItemStackResponseResult.OK);
        expect(inventory.container('inventory').get(5)?.getName()).toBe('minecraft:bread');
        expect(inventory.container('inventory').get(5)?.getAmount()).toBe(6);
        expect(open.inputs[0]).toBeNull();
        expect(merchant.offers()[0]?.uses).toBe(1);
        expect(merchant.experience).toBe(5);
        expect(log).toEqual(['traded true']);
        // Not redrawn here: the trade writes the trader's offers, and replication sends the
        // screen the new ones from that entry after the tick seals.
        expect(redraws).toEqual([]);
    });

    it('pays the player the offer’s experience', async () => {
        const { attributes, inventory, run } = scene();
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:emerald', count: 3 }));
        await run(pay(3));
        expect(attributes.getValue(AttributeIds.PlayerLevel) + attributes.getValue(AttributeIds.PlayerExperience)).toBe(
            0
        );

        await run(makeOffer(1, 3));

        expect(
            attributes.getValue(AttributeIds.PlayerLevel) * 10 + attributes.getValue(AttributeIds.PlayerExperience)
        ).toBeGreaterThan(0);
    });

    it('refuses an offer the payment does not cover, and leaves the villager and the payment alone', async () => {
        const { merchant, inventory, open, run, log } = scene();
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:emerald', count: 2 }));
        await run(pay(2));

        const response = await run(makeOffer(1, 2));

        expect(response.responses[0]?.result).toBe(ItemStackResponseResult.ERROR);
        expect(open.inputs[0]?.getAmount()).toBe(2);
        expect(inventory.container('inventory').get(5)).toBeNull();
        expect(merchant.offers()[0]?.uses).toBe(0);
        expect(log).toEqual([]);
    });

    it('refuses the wrong item as payment', async () => {
        const { merchant, inventory, run } = scene();
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:diamond', count: 3 }));
        await run(pay(3));

        const response = await run(makeOffer(1, 3));

        expect(response.responses[0]?.result).toBe(ItemStackResponseResult.ERROR);
        expect(merchant.offers()[0]?.uses).toBe(0);
    });

    it('refuses an offer that does not exist and one that is sold out', async () => {
        const { merchant, inventory, run } = scene();
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:emerald', count: 9 }));

        await run(pay(3));
        expect((await run(makeOffer(7, 3))).responses[0]?.result).toBe(ItemStackResponseResult.ERROR);

        // Two uses are all it has: the third request finds the offer sold out.
        await run(makeOffer(1, 3));
        await run(pay(3));
        await run(makeOffer(1, 3));
        await run(pay(3));
        const third = await run(makeOffer(1, 3));

        expect(merchant.offers()[0]?.uses).toBe(2);
        expect(third.responses[0]?.result).toBe(ItemStackResponseResult.ERROR);
    });

    it('unlocks the next tier once the experience arrives', async () => {
        const { merchant, inventory, run } = scene();
        inventory.container('inventory').set(0, new Item({ name: 'minecraft:emerald', count: 9 }));
        await run(pay(3));
        await run(makeOffer(1, 3));
        await run(pay(3));
        await run(makeOffer(1, 3));

        expect(merchant.level).toBe(2);
        expect(merchant.offers()).toHaveLength(2);
    });
});

describe('an explorer map trade', () => {
    it('hands over the filled map with the map id its offer carries', () => {
        const map: TradeStack = {
            item: 'minecraft:filled_map',
            count: 1,
            components: new Map<string, unknown>([
                ['minecraft:aux_value', 3],
                ['minecraft:map_id', 6]
            ])
        };
        const emeralds: TradeStack = { item: 'minecraft:emerald', count: 13, components: new Map() };
        const live: LiveOffer = {
            offer: {
                tier: 2,
                wants: [emeralds],
                gives: [map],
                priceMultipliers: [0.2],
                traderExp: 10,
                maxUses: 12,
                rewardExp: true
            },
            uses: 0,
            demand: 0,
            available: true,
            wants: [emeralds]
        };
        const open = stub<OpenBlockContainer>({
            inputs: [new Item({ name: 'minecraft:emerald', count: 13 })],
            trade: stub<OpenTrade>({
                context: () => stub<TradeContext>(),
                source: stub<TradeSource>({ offers: () => [live] })
            })
        });

        const selected = takeMerchantOffer(
            stub<Trader>(),
            open,
            0,
            buildServerContent({
                load: () => ({ definitions: definitionsOf({}), diagnostics: [] }),
                blockPalette: fixtureBlockPalette(),
                itemDefinitions: fixtureItemDefinitions()
            })
        );

        expect(selected?.stack.getName()).toBe('minecraft:filled_map');
        expect(selected?.stack.meta).toBe(3);
        expect(selected?.stack.getMapId()).toBe(6);
    });
});

describe('a dyed armor trade', () => {
    // A leatherworker's `set_random_dyes` writes `minecraft:dyed_color`, which the traded stack
    // and the trade screen used to drop (#3531).
    it('hands over the armor in the color its modifier drew, and shows it in that color', () => {
        const tunic: TradeStack = {
            item: 'minecraft:leather_chestplate',
            count: 1,
            components: new Map<string, unknown>([['minecraft:dyed_color', 0x3c44aa]])
        };
        const emeralds: TradeStack = { item: 'minecraft:emerald', count: 7, components: new Map() };
        const live: LiveOffer = {
            offer: {
                tier: 3,
                wants: [emeralds],
                gives: [tunic],
                priceMultipliers: [0.2],
                traderExp: 10,
                maxUses: 12,
                rewardExp: true
            },
            uses: 0,
            demand: 0,
            available: true,
            wants: [emeralds]
        };
        const open = stub<OpenBlockContainer>({
            inputs: [new Item({ name: 'minecraft:emerald', count: 7 })],
            trade: stub<OpenTrade>({
                context: () => stub<TradeContext>(),
                source: stub<TradeSource>({ offers: () => [live] })
            })
        });

        const selected = takeMerchantOffer(
            stub<Trader>(),
            open,
            0,
            buildServerContent({
                load: () => ({ definitions: definitionsOf({}), diagnostics: [] }),
                blockPalette: fixtureBlockPalette(),
                itemDefinitions: fixtureItemDefinitions()
            })
        );

        expect(selected?.stack.getComponents()).toEqual({ 'minecraft:dyed_color': 0x3c44aa });
        expect(storedTradeStack(tunic).components).toEqual({ 'minecraft:dyed_color': 0x3c44aa });
        expect(itemStackToNbt(storedTradeStack(tunic)).getCompound('tag', false)?.getNumber('customColor', 0)).toBe(
            0xff3c44aa | 0
        );
    });
});
