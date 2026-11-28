import { Vector3 } from '@jsprismarine/math';
import { WindowIds, WindowTypes } from '@jsprismarine/minecraft';
import { describe, expect, it } from 'vitest';

import HumanInventory from '../inventory/HumanInventory';
import { Item } from '../item/Item';
import type { SessionPlayer } from './sessionPlayers';
import { stub } from '../testing/stub.test.helper';
import type ClientConnection from '../network/ClientConnection';
import type { ProtocolCodec } from '@jsprismarine/protocol';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import ContainerOpenPacket from '@jsprismarine/protocol/bedrock/packet/ContainerOpenPacket';
import InventoryContentPacket from '@jsprismarine/protocol/bedrock/packet/InventoryContentPacket';
import UpdateTradePacket from '@jsprismarine/protocol/bedrock/packet/UpdateTradePacket';
import { Merchant, parseTradeTable } from '@jsprismarine/trading';
import { seededRandom } from '@jsprismarine/predicates';
import { BedrockPresenter } from '../editions/bedrock/presenter/BedrockPresenter';
import PlayerSession from './PlayerSession';
import type { TradingActor } from './PlayerSession';
import { sessionPlayerFields } from '../testing/playerSession.test.helper';
import type Server from '../Server';
import { testKernel } from '../testing/kernel.test.helper';

const protocolCodec = stub<ProtocolCodec>({ context: { protocolVersion: 2193 } });

/**
 * The windows a session has opened on the client, and which `ContainerClose` it accepts for them.
 */

/**
 * A session with the window state its constructor would give it, and a connection that records
 * sends. The player's inventory is recorded by window, with how many packets had gone before it.
 */
const sessionFor = () => {
    const sent: NetworkPacket[] = [];
    // Each lid shown, with whether the session still had that container open, which is the count.
    const lids: Array<{ identifier: string; open: boolean }> = [];
    const connection = stub<ClientConnection>({
        codec: protocolCodec,
        sendDataPacket: async (packet) => void sent.push(packet)
    });
    // The player's own inventory, which hands out the stack ids: one per stack, none for air.
    const inventory = new HumanInventory();
    const player = stub<SessionPlayer>({ getRuntimeId: () => 7n, getInventory: () => inventory });

    const session: PlayerSession = Object.assign(Object.create(PlayerSession.prototype), {
        connection,
        // The Bedrock presenter opens the player's own inventory under a window the session records.
        presenter: new BedrockPresenter(connection, undefined, {
            runtimeId: 7n,
            lastInputTick: () => 0n,
            inventory: {
                inventory: () => inventory,
                codecContext: () => protocolCodec.context,
                equipment: () => ({}),
                openWindow: (containerType: number) => {
                    const windowId = session['nextWindowId']();
                    session['openWindows'].set(windowId, containerType);
                    return windowId;
                }
            }
        }),
        ...sessionPlayerFields(player, 7n),
        windowId: 0,
        openWindows: new Map<number, number>(),
        containerData: new Map<number, number>(),
        blockContainer: undefined,
        // A server whose bus no one listens on, so opening a screen raises nothing.
        server: stub<Server>({ getKernel: () => testKernel(), getTick: () => 0 }),
        // The world the lid is counted in is not part of this double.
        showLid: (container: { identifier: string }) =>
            void lids.push({ identifier: container.identifier, open: session.getOpenBlockContainer() === container })
    });

    return { session, sent, lids };
};

describe('network', () => {
    describe('PlayerSession windows', () => {
        it('opens the inventory under a fresh window id and remembers it until the close', async () => {
            const { session, sent } = sessionFor();

            await session.openMainInventory();

            const [open] = sent;
            expect(open).toBeInstanceOf(ContainerOpenPacket);
            expect(open).toMatchObject({
                windowId: WindowIds.FIRST,
                containerType: WindowTypes.INVENTORY,
                containerEntityId: 7n
            });

            expect(session.closeWindow(WindowIds.FIRST)).toBe(true);
            expect(session.closeWindow(WindowIds.FIRST)).toBe(false);
        });

        it('opens a chest on the block it stands on, and sends what it holds', async () => {
            const { session, sent, lids } = sessionFor();
            const stick = new Item({ name: 'minecraft:stick', count: 1 }).withCount(3);

            const opened = await session.openBlockContainer(new Vector3(4, 64, -7), 'minecraft:chest', [stick]);

            expect(opened).toMatchObject({ identifier: 'minecraft:chest', screen: WindowTypes.CONTAINER });
            expect(session.getOpenBlockContainer()).toBe(opened);

            const [open, contents] = sent;
            expect(open).toMatchObject({
                windowId: WindowIds.FIRST,
                containerType: WindowTypes.CONTAINER,
                containerPos: new Vector3(4, 64, -7),
                // A block is not an actor, which is what -1 means in this field.
                containerEntityId: -1n
            });
            expect(contents).toBeInstanceOf(InventoryContentPacket);
            if (!(contents instanceof InventoryContentPacket)) throw new Error('Inventory content was not sent');
            expect(contents.windowId).toBe(WindowIds.FIRST);
            expect(
                contents.items.map((item) => Item.fromStackDescriptor({ protocolVersion: 2193 }, item).getName())
            ).toEqual(['minecraft:stick']);
            expect(contents.items[0]?.stackSize).toBe(3);

            expect(session.closeWindow(WindowIds.FIRST)).toBe(true);
            expect(session.getOpenBlockContainer()).toBeUndefined();
            // The lid is counted with the window open, and again once it closed.
            expect(lids).toEqual([
                { identifier: 'minecraft:chest', open: true },
                { identifier: 'minecraft:chest', open: false }
            ]);
        });

        it.each(['minecraft:furnace', 'minecraft:blast_furnace', 'minecraft:smoker'])(
            'sends %s contents as one complete primary inventory',
            async (identifier) => {
                const { session, sent } = sessionFor();
                const contents = [
                    new Item({ name: 'minecraft:iron_ore', count: 1 }),
                    new Item({ name: 'minecraft:coal', count: 1 }).withCount(8),
                    new Item({ name: 'minecraft:iron_ingot', count: 1 })
                ];

                await session.openBlockContainer(new Vector3(0, 64, 0), identifier, contents);

                // The furnace's own window: the player's four follow it.
                const packets = sent.filter(
                    (packet): packet is InventoryContentPacket =>
                        packet instanceof InventoryContentPacket && packet.windowId === WindowIds.FIRST
                );
                expect(packets).toHaveLength(1);
                expect(packets[0]).toMatchObject({
                    windowId: WindowIds.FIRST,
                    // No container name, as the pinned servers send a block's contents.
                    containerId: 0
                });
                expect(
                    packets[0]?.items.map((item) => Item.fromStackDescriptor({ protocolVersion: 2193 }, item).getName())
                ).toEqual(['minecraft:iron_ore', 'minecraft:coal', 'minecraft:iron_ingot']);
                expect(packets[0]?.items[1]?.stackSize).toBe(8);
            }
        );

        it('names every stack a furnace shows by an id, so the client can pick it up', async () => {
            const { session, sent } = sessionFor();
            const contents = [
                new Item({ name: 'minecraft:iron_ore', count: 1 }),
                new Item({ name: 'minecraft:coal', count: 1 }).withCount(8),
                Item.air()
            ];

            await session.openBlockContainer(new Vector3(0, 64, 0), 'minecraft:furnace', contents);

            const content = sent.find((packet) => packet instanceof InventoryContentPacket);
            if (!(content instanceof InventoryContentPacket)) throw new Error('Inventory content was not sent');
            const [ore, coal, empty] = content.items.map((item) => item.stackNetId);
            expect(ore).toBeGreaterThan(0);
            expect(coal).toBeGreaterThan(0);
            expect(coal).not.toBe(ore);
            expect(empty ?? 0).toBe(0);
        });

        it('opens a workstation without a contents packet, since it stores nothing', async () => {
            const { session, sent } = sessionFor();

            const opened = await session.openBlockContainer(new Vector3(0, 64, 0), 'minecraft:enchanting_table');

            expect(opened).toMatchObject({ screen: WindowTypes.ENCHANTMENT, inputs: [null, null, null] });
            // The open, and no contents of its own: only the player's four windows follow it.
            expect(
                sent.slice(1).map((packet) => (packet instanceof InventoryContentPacket ? packet.windowId : -1))
            ).toEqual([WindowIds.INVENTORY, WindowIds.ARMOR, WindowIds.PLAYER_ONLY_UI, WindowIds.OFFHAND]);
        });

        it("follows a crafting table's open with the player's four windows, as the pinned servers do", async () => {
            const { session, sent } = sessionFor();

            await session.openBlockContainer(new Vector3(3, 64, 3), 'minecraft:crafting_table');

            // The open, then the inventory, the armor, the player's UI and the off hand, which is
            // the `open-crafting-table` capture at every protocol. The UI's size is per protocol.
            const [open, ...windows] = sent;
            expect(open).toMatchObject({ containerType: WindowTypes.WORKBENCH, containerEntityId: -1n });
            const shown = windows.map((packet) =>
                packet instanceof InventoryContentPacket ? [packet.windowId, packet.items.length] : undefined
            );
            expect(shown).toEqual([
                [WindowIds.INVENTORY, 36],
                [WindowIds.ARMOR, 5],
                [WindowIds.PLAYER_ONLY_UI, protocolCodec.context.protocolVersion >= 2225 ? 57 : 54],
                [WindowIds.OFFHAND, 1]
            ]);
        });

        it("sends a chest's contents twice more after the player's windows, as the pinned servers do", async () => {
            const { session, sent } = sessionFor();
            const stick = new Item({ name: 'minecraft:stick', count: 1 }).withCount(3);

            await session.openBlockContainer(new Vector3(4, 64, -7), 'minecraft:chest', [stick]);

            // The `open-chest` capture at every protocol: the chest, the player's four windows,
            // then the chest twice more.
            const shown = sent
                .slice(1)
                .map((packet) => (packet instanceof InventoryContentPacket ? packet.windowId : undefined));
            expect(shown).toEqual([
                WindowIds.FIRST,
                WindowIds.INVENTORY,
                WindowIds.ARMOR,
                WindowIds.PLAYER_ONLY_UI,
                WindowIds.OFFHAND,
                WindowIds.FIRST,
                WindowIds.FIRST
            ]);
        });

        it.each(['minecraft:anvil', 'minecraft:chipped_anvil', 'minecraft:damaged_anvil'])(
            'opens the anvil screen for %s, whatever state it has been knocked into',
            async (identifier) => {
                const { session } = sessionFor();

                const opened = await session.openBlockContainer(new Vector3(0, 64, 0), identifier);
                expect(opened).toMatchObject({ screen: WindowTypes.ANVIL });
            }
        );

        it.each([
            ['minecraft:chest', WindowTypes.CONTAINER],
            ['minecraft:barrel', WindowTypes.CONTAINER],
            ['minecraft:purple_shulker_box', WindowTypes.CONTAINER],
            ['minecraft:crafting_table', WindowTypes.WORKBENCH],
            ['minecraft:furnace', WindowTypes.FURNACE],
            ['minecraft:blast_furnace', WindowTypes.BLAST_FURNACE],
            ['minecraft:smoker', WindowTypes.SMOKER],
            ['minecraft:brewing_stand', WindowTypes.BREWING_STAND],
            ['minecraft:hopper', WindowTypes.HOPPER],
            ['minecraft:beacon', WindowTypes.BEACON],
            ['minecraft:lectern', WindowTypes.LECTERN],
            ['minecraft:crafter', WindowTypes.CRAFTER]
        ])('draws %s as its own screen', async (identifier, screen) => {
            const { session } = sessionFor();

            expect(await session.openBlockContainer(new Vector3(0, 64, 0), identifier)).toMatchObject({ screen });
        });

        it('opens nothing for a block with no screen', async () => {
            const { session, sent } = sessionFor();

            expect(await session.openBlockContainer(new Vector3(0, 64, 0), 'minecraft:stone')).toBeUndefined();
            expect(sent).toHaveLength(0);
        });

        it('refuses to close a window it never opened', () => {
            const { session } = sessionFor();

            expect(session.closeWindow(WindowIds.INVENTORY)).toBe(false);
            expect(session.closeWindow(42)).toBe(false);
        });

        describe('a trade screen', () => {
            const table = parseTradeTable(
                {
                    tiers: [
                        {
                            total_exp_required: 0,
                            groups: [
                                {
                                    num_to_select: -1,
                                    trades: [
                                        {
                                            wants: [{ item: 'minecraft:emerald', quantity: 1 }],
                                            gives: [{ item: 'minecraft:bread', quantity: 6 }],
                                            trader_exp: 2,
                                            max_uses: 12
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                },
                { pack: 'test' }
            )!;

            const trader = (): TradingActor => ({
                getRuntimeId: () => 42n,
                getType: () => 'minecraft:villager_v2',
                getName: () => 'Farmer',
                getPosition: () => new Vector3(1, 64, 2)
            });

            it('opens on the trader and sends its offers', async () => {
                const { session, sent } = sessionFor();
                const released: string[] = [];
                const merchant = new Merchant({ table, random: seededRandom(1) });

                const opened = await session.openTradeWindow({
                    trader: trader(),
                    source: merchant,
                    context: () => ({}),
                    release: () => void released.push('released')
                });

                // The `open-trade` capture at every protocol: the offers open the screen, and the
                // payments and the result follow, with no `ContainerOpen` and none of the
                // player's own windows.
                const [offers, slots, ...rest] = sent;
                if (!(offers instanceof UpdateTradePacket)) throw new Error('the offers were not sent first');
                if (!(slots instanceof InventoryContentPacket)) throw new Error("the trade's slots did not follow");
                expect(slots).toMatchObject({ windowId: WindowIds.FIRST, containerId: 0 });
                expect(slots.items).toHaveLength(3);
                expect(rest).toEqual([]);
                expect(offers.getPacketData()).toMatchObject({
                    containerId: WindowIds.FIRST,
                    size: 1,
                    traderTier: 0,
                    entityUniqueId: 42n,
                    displayName: 'Farmer'
                });
                expect(opened?.inputs).toEqual([null, null]);
                expect(released).toEqual([]);
            });

            it('releases the trader when the client closes the screen', async () => {
                const { session } = sessionFor();
                const released: string[] = [];
                await session.openTradeWindow({
                    trader: trader(),
                    source: new Merchant({ table, random: seededRandom(1) }),
                    context: () => ({}),
                    release: () => void released.push('released')
                });

                expect(session.closeWindow(WindowIds.FIRST)).toBe(true);

                expect(released).toEqual(['released']);
                expect(session.getOpenBlockContainer()).toBeUndefined();
            });

            it('does not open a second screen on the trader it already has open', async () => {
                const { session, sent } = sessionFor();
                const same = trader();
                const open = () =>
                    session.openTradeWindow({
                        trader: same,
                        source: new Merchant({ table, random: seededRandom(1) }),
                        context: () => ({}),
                        release: () => undefined
                    });
                await open();
                const before = sent.length;

                expect(await open()).toBeUndefined();
                expect(sent.length).toBe(before);
            });
        });
    });
});
