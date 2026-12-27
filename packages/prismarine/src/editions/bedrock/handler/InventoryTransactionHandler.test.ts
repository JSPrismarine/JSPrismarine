import type { Logger } from '@jsprismarine/logger';
import { Vector3 } from '@jsprismarine/math';
import { ContainerUiId, Gametype } from '@jsprismarine/minecraft';
import { Attributes } from '@jsprismarine/protocol/bedrock/wire/structures/Attribute';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { EntityRuntime } from '../../../entity/data/EntityRuntime';
import { EntityStore } from '../../../entity/data/EntityStore';
import type { LiveEntityRuntime } from '../../../entity/data/live';
import { PlayerComponents } from '../../../entity/playerComponents';
import * as archery from '../../../entity/Archery';
import { loose } from '../../../entity/Archery';
import * as combat from '../../../entity/Combat';
import { meleeAttack } from '../../../entity/Combat';
import type { StoreActor } from '../../../entity/data/storeActors';
import HumanInventory from '../../../inventory/HumanInventory';
import { Item } from '../../../item/Item';
import { inputContext } from '../../../testing/handlerContext.test.helper';
import { identityNamed } from '../../../testing/sessionIdentity.test.helper';
import { stubPlayerPort } from '../../../testing/playerPort.test.helper';
import { stub } from '../../../testing/stub.test.helper';
import type Server from '../../../Server';
import { testKernel } from '../../../testing/kernel.test.helper';
import BlockPosition from '../../../world/BlockPosition';
import { Dimensions } from '../../../world/DimensionType';
import type { Level } from '../../../world/Level';
import { Position } from '../../../world/Position';
import type { World } from '../../../world/World';
import { WorldBorder } from '../../../world/WorldBorder';
import type Chunk from '../../../world/chunk/Chunk';
import type PlayerSession from '../../../player/PlayerSession';
import type {
    ReleaseItemData,
    ServerInventoryTransaction,
    UseItemData,
    UseItemOnEntityData
} from '../InventoryTransactionAdapter';
import { InventoryAction, inventoryTransactionToProtocol } from '../InventoryTransactionAdapter';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import InventorySlotPacket from '@jsprismarine/protocol/bedrock/packet/InventorySlotPacket';
import {
    HandSlot,
    InventorySourceType,
    ItemReleaseActionType,
    TransactionType,
    ItemUseActionType,
    ItemUseOnActorActionType
} from '@jsprismarine/protocol';
import Codec2193 from '../../../network/codec/Codec2193';
import InventoryTransactionHandler, { rejectionReason } from './InventoryTransactionHandler';
import type { StorePlayerActor } from '../../../entity/data/storePlayers';
import * as interaction from '../../../item/interaction';
import { useItemInAir, useItemOnBlock } from '../../../item/interaction';
import type { InteractionResult } from '../../../item/interaction';
import type { ServerWorldHandle } from '../../../content/world/serverSource';
import type { ServerItemActorPort } from '../../../item/actorPort';
import { testContent } from '../../../testing/entityServer';

// The blow and the shot have modules and tests of their own. Here they are recorded, so a
// test can say what the handler asked for without a world to fight in. So is the click on a
// block, which `item/interaction.test.ts` places against a real world. Spies rather than
// `vi.mock`, because test files share their worker and a module mock would outlive this file.
beforeAll(() => {
    vi.spyOn(combat, 'meleeAttack').mockImplementation(() => true);
    vi.spyOn(archery, 'loose').mockImplementation(() => true);
    vi.spyOn(interaction, 'useItemOnBlock').mockImplementation((): InteractionResult => 'handled');
    vi.spyOn(interaction, 'useItemInAir').mockImplementation((): InteractionResult => 'handled');
});

afterAll(() => {
    vi.restoreAllMocks();
});

const TICK = 400;

/**
 * Each fake player's runtime id. Distinct, as on a server, because per-player state such as the
 * eye of ender echo is keyed by it and must not carry from one test's player to the next.
 */
let nextPlayerRuntimeId = 100n;

/**
 * A player standing at (0, 64, 0) holding stone in hotbar slot 2, in a world that records
 * what it is asked to break and knows one entity, runtime id 42. The clicks passed on to
 * `useItemOnBlock` are read back from its mock, as what the hand held at each.
 *
 * The inventory is a real one, because the point of half these tests is that the server's
 * copy of the hand decides what happens and not the item the client sent.
 */
const fake = (
    gamemode = Gametype.SURVIVAL,
    held: Item = new Item({ runtimeId: 1, name: 'minecraft:stone' }),
    { serverAuthoritativeBreaking = false } = {}
) => {
    const broken: BlockPosition[] = [];
    const resent: string[] = [];
    const logged: string[] = [];
    const itemUse: string[] = [];
    const meals: string[] = [];
    const entityInteractions: number[] = [];
    const performed: unknown[] = [];
    const dropped: Item[] = [];
    const inventorySyncs: Array<readonly [number, number, number, Item | null]> = [];
    let exhaustion = 0;

    let zombie: StoreActor;
    const world = stub<World>({
        breakBlock: (position) => {
            broken.push(BlockPosition.fromVector3(position));
            return true;
        },
        resendBlock: (x, y, z) => void resent.push(`${x},${y},${z}`),
        getWorldBorder: () => new WorldBorder(),
        getActor: (runtimeId) => (runtimeId === 42n ? zombie : null),
        getEntityStore: () => new EntityStore(),
        // Every chunk is loaded but those past x 1000, so a break there finds none.
        getLoadedChunk: (cx) => (cx < 1000 >> 4 ? stub<Chunk>({}) : null),
        getDimension: () => Dimensions.Overworld,
        // The content actor port is looked up by the world's level as well as its dimension.
        getLevel: () => stub<Level>({ name: 'world' }),
        dropFromPlayer: async (_player, contents) => {
            for (const content of contents) if (content instanceof Item) dropped.push(content);
        }
    });
    zombie = stub<StoreActor>({
        getRuntimeId: () => 42n,
        getType: () => 'minecraft:zombie',
        getPosition: () => new Position(0, 64, 0, world)
    });

    const inventory = new HumanInventory();
    inventory.container('inventory').set(2, held);
    inventory.setHandSlot(2);

    const runtimeId = nextPlayerRuntimeId++;
    // Standing still on the ground, so a swing is no critical and carries no sprint.
    const components = new PlayerComponents(new Attributes(Attributes.getPlayerDefaults()), () => {});
    const player = stubPlayerPort({
        gamemode,
        // Alive, since a dead player's world intents are dropped.
        getHealth: () => 20,
        getRuntimeId: () => runtimeId,
        getPosition: () => new Position(0, 64, 0, world),
        getInventory: () => inventory,
        isOnGround: () => true,
        isFlying: () => false,
        // No strength or weakness, so the blow is the held item's own damage.
        getStatusEffects: () => [],
        getComponents: () => components,
        beginItemUse: (tick) => void itemUse.push(`begin ${tick}`),
        takeItemUseTicks: (tick) => {
            itemUse.push(`take ${tick}`);
            return 15;
        }
    });
    // What entity code is handed in the player's place: a swing's attacker, an arrow's shooter.
    const actor = stub<StorePlayerActor>({ getRuntimeId: () => runtimeId });
    // The runtime that takes the player's inputs.
    const inputs = stub<EntityRuntime>({
        exhaustPlayer: (_player, amount) => {
            exhaustion += amount;
        },
        beginPlayerMeal: () => true,
        cancelPlayerMeal: () => void meals.push('cancel')
    });
    Object.assign(world, { dataEntities: () => stub<LiveEntityRuntime>({ runtime: inputs }) });

    // What the handler's context is built from: the tick, the setting, the content and the log.
    const parts = {
        tick: TICK,
        config: { getServerAuthoritativeBlockBreaking: () => serverAuthoritativeBreaking },
        services: {
            // The two-block fixture. Nothing here reads it, since the click itself is recorded
            // rather than run, but the handler hands it on.
            content: testContent(),
            contentWorld: stub<ServerWorldHandle>({
                actorsAt: () =>
                    stub<ServerItemActorPort>({
                        duringInteraction: (_source, _target, body) => body(),
                        interactWithEntity: () => {
                            entityInteractions.push(42);
                            return true;
                        },
                        perform: (action) => performed.push(action)
                    })
            })
        },
        log: stub<Logger>({
            debug: (...message) => void logged.push(`debug: ${String(message[0] ?? '')}`),
            verbose: (...message) => void logged.push(`verbose: ${String(message[0] ?? '')}`),
            error: (...message) => void logged.push(`error: ${String(message[0] ?? '')}`)
        })
    };
    const kernel = testKernel();
    const session = stub<PlayerSession>({
        runtimeId,
        identity: identityNamed('tester'),
        hasPlayer: () => true,
        getPlayer: () => player,
        getActor: () => actor,
        getWorld: () => world,
        inputs: () => inputs,
        // What the content path reads of the player who clicked. Its click guards post the
        // server's player events, which nothing in these tests listens to.
        getRuntimeId: () => runtimeId,
        getServer: () => stub<Server>({ getKernel: () => kernel, getTick: () => TICK }),
        getInventory: () => inventory,
        isConnected: () => true,
        // The slot the drop empties goes out as an `InventorySlot`, recorded by what it names.
        getConnection: () =>
            stub<ReturnType<PlayerSession['getConnection']>>({
                codec: Codec2193,
                sendDataPacket: async (packet) => {
                    if (!(packet instanceof InventorySlotPacket)) return;
                    const item = packet.item === null ? null : Item.fromStackDescriptor(Codec2193.context, packet.item);
                    inventorySyncs.push([packet.windowId, packet.containerId, packet.inventorySlot, item]);
                }
            })
    });

    return {
        get clicked() {
            return vi
                .mocked(useItemOnBlock)
                .mock.calls.filter(([interaction]) => interaction.player === session)
                .map(([{ player: clicker, position, face }]) => {
                    const held = clicker.getInventory().equipment('mainhand')?.getName();
                    return `${held} at ${position.x},${position.y},${position.z} face ${face}`;
                });
        },
        broken,
        resent,
        logged,
        itemUse,
        meals,
        entityInteractions,
        dropped,
        inventorySyncs,
        exhaustion: () => exhaustion,
        zombie,
        player,
        actor,
        inventory,
        parts,
        session,
        performed
    };
};

/** A click on the top of the block under the player's feet, from slot 2. */
const useItem = (overrides: Partial<UseItemData> = {}): UseItemData => ({
    kind: 'useItem',
    actionType: ItemUseActionType.PLACE,
    triggerType: 1,
    blockPosition: new BlockPosition(0, 62, 0),
    blockFace: 1,
    hotbarSlot: 2,
    hand: HandSlot.MAINHAND,
    // What the client believes it holds. The handler must not act on it.
    itemInHand: new Item({ runtimeId: 5, name: 'minecraft:diamond_block' }),
    playerPosition: new Vector3(0, 64, 0),
    clickPosition: new Vector3(0.5, 1, 0.5),
    blockRuntimeId: 0,
    clientInteractPrediction: 1,
    clientCooldownState: 0,
    ...overrides
});

const useItemOnEntity = (overrides: Partial<UseItemOnEntityData> = {}): UseItemOnEntityData => ({
    kind: 'useItemOnEntity',
    entityRuntimeId: 42n,
    actionType: ItemUseOnActorActionType.ATTACK,
    hotbarSlot: 2,
    itemInHand: Item.air(),
    playerPosition: new Vector3(0, 64, 0),
    clickPosition: new Vector3(0, 1, 0),
    ...overrides
});

const releaseItem = (overrides: Partial<ReleaseItemData> = {}): ReleaseItemData => ({
    kind: 'releaseItem',
    actionType: ItemReleaseActionType.RELEASE,
    hotbarSlot: 2,
    itemInHand: Item.air(),
    playerPosition: new Vector3(0, 64, 0),
    ...overrides
});

const transaction = (
    type: TransactionType,
    data: UseItemData | UseItemOnEntityData | ReleaseItemData | null,
    actions: InventoryAction[] = []
): ServerInventoryTransaction => ({
    legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
    transactionType: type,
    inventoryActions: actions,
    transactionData: data,
    hand: HandSlot.MAINHAND
});

/** Applies one transaction as the input step does: the handler, then what it sent. */
const handle = async (transaction: ServerInventoryTransaction, world: ReturnType<typeof fake>): Promise<void> => {
    const { context, settled } = inputContext(world.session, world.parts);
    new InventoryTransactionHandler().handle(
        new InventoryTransactionPacket(
            inventoryTransactionToProtocol(transaction, world.session.getConnection().codec.context)
        ),
        context
    );
    await settled();
};

describe('InventoryTransactionHandler', () => {
    describe('rejectionReason', () => {
        it('accepts what a client sends', () => {
            expect(rejectionReason(transaction(TransactionType.USE_ITEM, useItem()))).toBeNull();
            expect(rejectionReason(transaction(TransactionType.USE_ITEM_ON_ENTITY, useItemOnEntity()))).toBeNull();
            expect(rejectionReason(transaction(TransactionType.RELEASE_ITEM, releaseItem()))).toBeNull();
            expect(rejectionReason(transaction(TransactionType.NORMAL, null))).toBeNull();
            expect(rejectionReason(transaction(TransactionType.MISMATCH, null))).toBeNull();
        });

        it('names a type the packet does not carry, as read off the wire', () => {
            const packet = transaction(TransactionType.NORMAL, null);
            packet.transactionType = 7;

            expect(rejectionReason(packet)).toBe('transaction type 7 is not one the packet may carry');
        });

        it('names an action source that does not exist, and knows the one that is 99999', () => {
            const action = (source: number) => new InventoryAction(source, null, null, 0, Item.air(), Item.air());

            expect(rejectionReason(transaction(TransactionType.NORMAL, null, [action(4)]))).toBe(
                'action source 4 does not exist'
            );
            expect(
                rejectionReason(
                    transaction(TransactionType.NORMAL, null, [action(InventorySourceType.NON_IMPLEMENTED_TODO)])
                )
            ).toBeNull();
        });

        it('wants the body the type selects, and no body for the types without one', () => {
            expect(rejectionReason(transaction(TransactionType.USE_ITEM, null))).toBe(
                'a USE_ITEM transaction has no body'
            );
            expect(rejectionReason(transaction(TransactionType.USE_ITEM, releaseItem()))).toBe(
                'a USE_ITEM transaction carries a release body'
            );
            expect(rejectionReason(transaction(TransactionType.NORMAL, useItem()))).toBe(
                'a NORMAL transaction carries a useItem body'
            );
        });

        it('holds each field against the docs', () => {
            const use = (overrides: Partial<UseItemData>) =>
                rejectionReason(transaction(TransactionType.USE_ITEM, useItem(overrides)));

            expect(use({ hotbarSlot: 9 })).toBe('hotbar slot 9 is outside the hotbar');
            expect(use({ hotbarSlot: -1 })).toBe('hotbar slot -1 is outside the hotbar');
            expect(use({ actionType: 4 })).toBe('item use action 4 does not exist');
            // @ts-expect-error - 2 names no hand; the guard rejecting it is the point.
            expect(use({ hand: 2 })).toBe('hand 2 does not exist');
            expect(use({ blockFace: 6 })).toBe("face 6 is not one of a block's six");
            expect(use({ blockFace: 255, actionType: ItemUseActionType.DESTROY })).toBeNull();
            expect(use({ clickPosition: new Vector3(Number.NaN, 0, 0) })).toBe('a position is not finite');

            expect(
                rejectionReason(transaction(TransactionType.USE_ITEM_ON_ENTITY, useItemOnEntity({ actionType: 3 })))
            ).toBe('item use on entity action 3 does not exist');
            expect(rejectionReason(transaction(TransactionType.RELEASE_ITEM, releaseItem({ actionType: 2 })))).toBe(
                'item release action 2 does not exist'
            );
        });
    });

    it('drops a transaction of a type it does not know at debug level, without throwing', async () => {
        const world = fake();
        const packet = transaction(TransactionType.USE_ITEM, null);
        packet.transactionType = 9;

        await expect(handle(packet, world)).resolves.toBeUndefined();

        expect(world.logged).toEqual([
            'debug: Dropped an inventory transaction from tester: transaction type 9 is not one the packet may carry'
        ]);
        expect(world.clicked).toEqual([]);
    });

    it("passes a click on to the content path with the server's hand, not what the client said it held", async () => {
        const world = fake();

        await handle(transaction(TransactionType.USE_ITEM, useItem()), world);

        expect(world.clicked).toEqual(['minecraft:stone at 0,62,0 face 1']);
    });

    it('refuses a face a block does not have before the world can trip on it', async () => {
        const world = fake();

        await handle(transaction(TransactionType.USE_ITEM, useItem({ blockFace: 6 })), world);

        expect(world.clicked).toEqual([]);
        expect(world.logged[0]).toContain("face 6 is not one of a block's six");
    });

    it('refuses a block out of reach of where the server has the player', async () => {
        const world = fake(Gametype.CREATIVE);
        const far = new BlockPosition(0, 64, 8);

        await handle(transaction(TransactionType.USE_ITEM, useItem({ blockPosition: far })), world);
        await handle(
            transaction(
                TransactionType.USE_ITEM,
                useItem({ blockPosition: far, actionType: ItemUseActionType.DESTROY })
            ),
            world
        );

        expect(world.clicked).toEqual([]);
        expect(world.broken).toEqual([]);
        expect(world.logged).toEqual([
            'verbose: Dropped a use on a block 8.0 away from tester',
            'verbose: Dropped mining step finish from tester on a block 8.0 away'
        ]);
    });

    it('refuses a hotbar slot that is not the one the server has selected', async () => {
        const world = fake();

        await handle(transaction(TransactionType.USE_ITEM, useItem({ hotbarSlot: 3 })), world);

        expect(world.clicked).toEqual([]);
        expect(world.logged).toEqual([
            'verbose: Dropped an inventory transaction from tester: it names hotbar slot 3 and the server has 2 selected'
        ]);
    });

    it('breaks a nearby block when survival says it did, with the client timing breaks', async () => {
        const world = fake();

        await handle(
            transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.DESTROY, blockFace: 255 })),
            world
        );

        expect(world.broken).toEqual([new BlockPosition(0, 62, 0)]);
    });

    it('breaks nothing for an adventure player who says a block broke, and shows the block again', async () => {
        const world = fake(Gametype.ADVENTURE);

        await handle(
            transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.DESTROY, blockFace: 255 })),
            world
        );

        expect(world.broken).toEqual([]);
        expect(world.resent).toEqual(['0,62,0']);
    });

    it('breaks nothing in a chunk that is not loaded, which the input step cannot wait for', async () => {
        const world = fake(Gametype.SURVIVAL);
        world.player.getPosition = () => new Position(1003, 64, 0, world.session.getWorld());

        await handle(
            transaction(
                TransactionType.USE_ITEM,
                useItem({
                    actionType: ItemUseActionType.DESTROY,
                    blockFace: 255,
                    blockPosition: new BlockPosition(1003, 62, 0)
                })
            ),
            world
        );

        expect(world.broken).toEqual([]);
        expect(world.logged).toEqual([
            'verbose: Dropped mining step finish from tester on a block in a chunk that is not loaded'
        ]);
    });

    it('breaks nothing on a transaction when the server times breaks', async () => {
        // The client reports a break as `PREDICT_DESTROY_BLOCK` in that mode. A transaction
        // saying a block broke skipped the mining the server is timing.
        const world = fake(Gametype.SURVIVAL, undefined, { serverAuthoritativeBreaking: true });

        await handle(
            transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.DESTROY, blockFace: 255 })),
            world
        );

        expect(world.broken).toEqual([]);
        expect(world.logged).toEqual([
            'verbose: Dropped a block break transaction from tester: block breaking is server-authoritative'
        ]);
    });

    it('starts the bow clock on a click at nothing, and only for a bow', async () => {
        const withBow = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:bow' }));
        const withStone = fake();
        const clickAir = () => transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE }));

        await handle(clickAir(), withBow);
        await handle(clickAir(), withStone);

        expect(withBow.itemUse).toEqual([`begin ${TICK}`]);
        expect(withStone.itemUse).toEqual([]);
    });

    it('keeps the bow clock running through the draw the client reports held each tick', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:bow' }));
        const use = (triggerType: number) =>
            transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE, triggerType }));

        await handle(use(1), world);
        await handle(use(2), world);
        await handle(use(2), world);

        expect(world.itemUse).toEqual([`begin ${TICK}`]);
    });

    it('forgets an unfinished meal when the button is let go', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:bread' }));

        await handle(transaction(TransactionType.RELEASE_ITEM, releaseItem()), world);

        expect(world.meals).toEqual(['cancel']);
    });

    it('offers a click at nothing to the item in hand', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:ender_eye' }));
        vi.mocked(useItemInAir).mockClear();

        await handle(transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE })), world);

        expect(vi.mocked(useItemInAir)).toHaveBeenCalledTimes(1);
        expect(vi.mocked(useItemInAir).mock.calls[0]?.[0].player).toBe(world.session);
        expect(world.logged).toEqual([]);
    });

    it('does not throw an eye of ender again for a held input tick', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:ender_eye' }));
        vi.mocked(useItemInAir).mockClear();

        await handle(
            transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE, triggerType: 2 })),
            world
        );

        expect(vi.mocked(useItemInAir)).not.toHaveBeenCalled();
        expect(world.itemUse).toEqual([]);
        expect(world.logged).toEqual([]);
    });

    it('does not throw an eye of ender for the air-use echo of a click on a block', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:ender_eye' }));
        vi.mocked(useItemInAir).mockClear();

        await handle(transaction(TransactionType.USE_ITEM, useItem()), world);
        await handle(transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE })), world);

        expect(vi.mocked(useItemInAir)).not.toHaveBeenCalled();
    });

    it('empties one item from a held bundle each tick into inventory', async () => {
        const world = fake(
            Gametype.SURVIVAL,
            new Item({ runtimeId: 2, name: 'minecraft:bundle' }).withComponents({
                'minecraft:bundle_contents': [{ id: 'minecraft:stone', count: 3 }]
            })
        );
        vi.mocked(useItemInAir).mockClear();

        await handle(
            transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE, triggerType: 2 })),
            world
        );

        // One stone is delivered to the player's inventory
        const give = world.performed.find((action) => (action as { kind: string }).kind === 'give-item');
        expect(give).toBeDefined();
        const stack = (give as { item: { identifier: string; count: number } }).item;
        expect(stack.identifier).toBe('minecraft:stone');
        expect(stack.count).toBe(1);

        // The held bundle is reduced (one stone removed), keeping its stack network id
        const held = world.inventory.equipment('mainhand');
        expect(held?.getName()).toBe('minecraft:bundle');
        expect(held?.getComponents()['minecraft:bundle_contents']).toEqual([{ id: 'minecraft:stone', count: 2 }]);
    });
    it("throws another player's eye of ender in the tick somebody else used one on a block", async () => {
        const clicker = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:ender_eye' }));
        const thrower = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:ender_eye' }));
        vi.mocked(useItemInAir).mockClear();

        await handle(transaction(TransactionType.USE_ITEM, useItem()), clicker);
        await handle(transaction(TransactionType.USE_ITEM, useItem({ actionType: ItemUseActionType.USE })), thrower);

        expect(vi.mocked(useItemInAir)).toHaveBeenCalledTimes(1);
        expect(vi.mocked(useItemInAir).mock.calls[0]?.[0].player).toBe(thrower.session);
    });

    it('swings at the entity the runtime id names, with the damage of the item the server holds', async () => {
        const world = fake();
        vi.mocked(meleeAttack).mockClear();

        await handle(transaction(TransactionType.USE_ITEM_ON_ENTITY, useItemOnEntity()), world);

        expect(vi.mocked(meleeAttack)).toHaveBeenCalledTimes(1);
        const [attacker, target, options] = vi.mocked(meleeAttack).mock.calls[0]!;
        expect(attacker).toBe(world.actor);
        expect(target).toBe(world.zombie);
        expect(options).toMatchObject({ reach: 3, damage: 1, critical: false, knockbackLevels: 0 });
        expect(world.exhaustion()).toBeCloseTo(0.1);
    });

    it('swings in the input unit, since the blow and its sounds are written before it returns', () => {
        const world = fake();
        vi.mocked(meleeAttack).mockClear();
        const { context, outputs } = inputContext(world.session, world.parts);

        new InventoryTransactionHandler().handle(
            new InventoryTransactionPacket(
                inventoryTransactionToProtocol(
                    transaction(TransactionType.USE_ITEM_ON_ENTITY, useItemOnEntity()),
                    world.session.getConnection().codec.context
                )
            ),
            context
        );
        expect(outputs).toHaveLength(0);
        expect(vi.mocked(meleeAttack)).toHaveBeenCalledTimes(1);
        expect(world.exhaustion()).toBeCloseTo(0.1);
    });

    it('drops a swing at a runtime id the world does not track, at verbose level', async () => {
        const world = fake();
        vi.mocked(meleeAttack).mockClear();

        await handle(transaction(TransactionType.USE_ITEM_ON_ENTITY, useItemOnEntity({ entityRuntimeId: 43n })), world);

        expect(vi.mocked(meleeAttack)).not.toHaveBeenCalled();
        expect(world.logged).toEqual(['verbose: tester swung at runtime id 43, which is not an entity here']);
    });

    it('does not swing on an interact', async () => {
        const world = fake();
        vi.mocked(meleeAttack).mockClear();

        await handle(
            transaction(
                TransactionType.USE_ITEM_ON_ENTITY,
                useItemOnEntity({ actionType: ItemUseOnActorActionType.INTERACT })
            ),
            world
        );

        expect(vi.mocked(meleeAttack)).not.toHaveBeenCalled();
    });

    it('routes an item interaction on an entity through content', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:sheep_spawn_egg' }));

        await handle(
            transaction(
                TransactionType.USE_ITEM_ON_ENTITY,
                useItemOnEntity({ actionType: ItemUseOnActorActionType.ITEM_INTERACT })
            ),
            world
        );

        expect(world.logged).toEqual([]);
        expect(world.entityInteractions).toEqual([42]);
        expect(vi.mocked(meleeAttack)).not.toHaveBeenCalled();
    });

    it('drops an item interaction on an entity out of reach, at verbose level', async () => {
        const world = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:sheep_spawn_egg' }));
        world.player.getPosition = () => new Position(20, 64, 0, world.session.getWorld());

        await handle(
            transaction(
                TransactionType.USE_ITEM_ON_ENTITY,
                useItemOnEntity({ actionType: ItemUseOnActorActionType.ITEM_INTERACT })
            ),
            world
        );

        expect(world.entityInteractions).toEqual([]);
        expect(world.logged).toEqual(['verbose: Dropped a use on actor 42 from tester: it is 20.0 away']);
    });

    it('looses an arrow for as long as the bow was drawn, and nothing for a stone', async () => {
        const withBow = fake(Gametype.SURVIVAL, new Item({ runtimeId: 2, name: 'minecraft:bow' }));
        const withStone = fake();
        vi.mocked(loose).mockClear();

        await handle(transaction(TransactionType.RELEASE_ITEM, releaseItem()), withBow);
        await handle(transaction(TransactionType.RELEASE_ITEM, releaseItem()), withStone);

        expect(vi.mocked(loose)).toHaveBeenCalledTimes(1);
        expect(vi.mocked(loose)).toHaveBeenCalledWith(withBow.actor, 15);
        // The clock is taken either way, so a release with nothing to fire still ends the use.
        expect(withStone.itemUse).toEqual([`take ${TICK}`]);
    });

    it('refuses everything from a spectator', async () => {
        const world = fake(Gametype.SPECTATOR);
        vi.mocked(meleeAttack).mockClear();

        await handle(transaction(TransactionType.USE_ITEM, useItem()), world);
        await handle(transaction(TransactionType.USE_ITEM_ON_ENTITY, useItemOnEntity()), world);

        expect(world.clicked).toEqual([]);
        expect(vi.mocked(meleeAttack)).not.toHaveBeenCalled();
    });

    it('logs a Normal transaction and applies none of its actions', async () => {
        const world = fake();
        const actions = [
            new InventoryAction(InventorySourceType.CONTAINER, 0, null, 2, Item.air(), Item.air()),
            new InventoryAction(InventorySourceType.WORLD, null, 0, 0, Item.air(), Item.air())
        ];

        await handle(transaction(TransactionType.NORMAL, null, actions), world);

        expect(world?.inventory.equipment('mainhand')?.getName()).toBe('minecraft:stone');
        expect(world.logged).toEqual([
            'debug: Ignored a Normal inventory transaction from tester with 2 actions (CONTAINER, WORLD); item moves go through ItemStackRequest'
        ]);
    });

    it('drops the item a balanced Normal transaction removes from inventory', async () => {
        const world = fake();
        const held = new Item({ runtimeId: 1, name: 'minecraft:stone', count: 3 });
        world.inventory.container('inventory').set(2, held);

        await handle(
            transaction(TransactionType.NORMAL, null, [
                new InventoryAction(InventorySourceType.CONTAINER, 0, null, 2, held, held.withCount(2)),
                new InventoryAction(InventorySourceType.WORLD, null, 0, 0, Item.air(), held.withCount(1))
            ]),
            world
        );

        expect(world?.inventory.container('inventory').get(2)?.getAmount()).toBe(2);
        expect(world.dropped.map((item) => [item.getName(), item.getAmount()])).toEqual([['minecraft:stone', 1]]);
        expect(world.inventorySyncs).toEqual([
            [0, ContainerUiId.COMBINED_HOTBAR_AND_INVENTORY, 2, world.inventory.container('inventory').get(2)]
        ]);
    });

    it('ignores a Normal drop whose inventory and world changes do not balance', async () => {
        const world = fake();
        const held = new Item({ runtimeId: 1, name: 'minecraft:stone', count: 3 });
        world.inventory.container('inventory').set(2, held);

        await handle(
            transaction(TransactionType.NORMAL, null, [
                new InventoryAction(InventorySourceType.CONTAINER, 0, null, 2, held, held.withCount(2)),
                new InventoryAction(InventorySourceType.WORLD, null, 0, 0, Item.air(), held.withCount(2))
            ]),
            world
        );

        expect(world?.inventory.container('inventory').get(2)?.getAmount()).toBe(3);
        expect(world.dropped).toEqual([]);
        expect(world.inventorySyncs).toEqual([]);
    });

    it('takes a mismatch report as ordinary traffic', async () => {
        const world = fake();

        await handle(transaction(TransactionType.MISMATCH, null), world);

        expect(world.logged).toEqual(['verbose: tester reported an inventory mismatch']);
    });
});
