// @module-tag integration

/**
 * A joined player getting on and off the server's vehicles: the client clicks a boat, is shown
 * the link that seats it, a second player sees the same link, and the client's leave button takes
 * it off again.
 *
 * The vehicles are the Bedrock pack's, so the file is tagged `real-data`.
 */
import {
    ContainerUiId,
    emptyItemStackDescriptor,
    HandSlot,
    ItemStackRequestActionType,
    ItemUseOnActorActionType,
    TransactionType,
    UpdateEquipPacket
} from '@jsprismarine/protocol';
import { WindowTypes } from '@jsprismarine/minecraft';
import ItemStackRequestPacket from '@jsprismarine/protocol/bedrock/packet/ItemStackRequestPacket';
import { PlayerAuthInputData } from '@jsprismarine/protocol/bedrock/wire/structures/PlayerAuthInput';
import InteractPacket, { InteractAction } from '@jsprismarine/protocol/bedrock/packet/InteractPacket';
import InventoryTransactionPacket from '@jsprismarine/protocol/bedrock/packet/InventoryTransactionPacket';
import AnimatePacket from '@jsprismarine/protocol/bedrock/packet/AnimatePacket';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import SetActorLinkPacket from '@jsprismarine/protocol/bedrock/packet/SetActorLinkPacket';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import type { ActorLink } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';
import { ActorLinkType } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';
import { Vector3 } from '@jsprismarine/math';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { leaveAndWait } from './scenarioSupport.test-utils';

let jsp: LoopbackServer;

beforeAll(async () => {
    jsp = await startLoopbackServer({
        name: 'riding-scenarios',
        config: {
            'view-distance': 4,
            worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
        }
    });
    await jsp.command('gamerule doMobSpawning false');
}, 3_000_000);

afterAll(async () => {
    await jsp?.close();
}, 120_000);

/** Joins a player, has it record every link it is sent, and waits for the chunks around it. */
const joinRecordingLinks = async (name: string): Promise<{ player: LoopbackPlayer; links: ActorLink[] }> => {
    const player = await jsp.join(name);
    const links: ActorLink[] = [];
    const registry = player.client.getRegistry();
    if (!registry.has(new SetActorLinkPacket().getId())) registry.register(SetActorLinkPacket);
    player.client.on('packet', ({ packet }: DecodedPacket) => {
        if (packet instanceof SetActorLinkPacket) links.push(packet.link);
    });
    await jsp.until(() => player.world.chunksLoadedAround(2), `${name} never loaded the chunks around it`);
    return { player, links };
};

/** Clicks an actor with an empty hand, as a client's interact button does. */
const interactWith = async (player: LoopbackPlayer, runtimeId: bigint): Promise<void> => {
    const position = player.world.getPosition();
    if (position === undefined) throw new Error(`${player.name} has no position to click from`);
    await player.client.getSession().send(
        new InventoryTransactionPacket({
            legacyRequest: { legacyRequestId: 0, legacySlotChanges: [] },
            transactionType: TransactionType.USE_ITEM_ON_ENTITY,
            inventoryActions: [],
            hand: HandSlot.MAINHAND,
            transactionData: {
                kind: 'useItemOnEntity',
                entityRuntimeId: runtimeId,
                actionType: ItemUseOnActorActionType.INTERACT,
                hotbarSlot: 0,
                itemInHand: emptyItemStackDescriptor(),
                playerPosition: new Vector3(position.x, position.y, position.z),
                clickPosition: new Vector3(0, 0.5, 0)
            }
        })
    );
    await jsp.tick();
};

describe('ride-boat', { tags: ['real-data'] }, () => {
    it('seats a player who clicks a boat, shows the link to another player, and lets it off', async () => {
        const { player: rider, links: riderLinks } = await joinRecordingLinks('Rower');
        const { player: watcher, links: watcherLinks } = await joinRecordingLinks('Watcher');
        const feet = rider.world.getPosition();
        if (feet === undefined) throw new Error('the rider has no position');

        await jsp.command(`summon minecraft:boat ${feet.x + 1} ${Math.floor(feet.y - 1.62)} ${feet.z}`);
        await jsp.until(() => rider.world.actorsOfType('minecraft:boat').length > 0, 'the rider never saw the boat');
        await jsp.until(() => watcher.world.actorsOfType('minecraft:boat').length > 0, 'the watcher never saw it');
        const boat = rider.world.actorsOfType('minecraft:boat')[0]!;
        const riderId = rider.client.getStartGame()?.runtimeEntityId ?? 0n;

        await interactWith(rider, boat.runtimeId);
        const seated = { targetA: boat.runtimeId, targetB: riderId, type: ActorLinkType.Riding };
        await jsp.until(() => riderLinks.length > 0, 'the rider was never shown its seat');
        await jsp.until(() => watcherLinks.length > 0, 'the watcher was never shown the rider seated');
        expect(riderLinks[0]).toMatchObject(seated);
        expect(watcherLinks[0]).toMatchObject(seated);

        const leave = new InteractPacket();
        leave.action = InteractAction.StopRiding;
        leave.target = boat.runtimeId;
        await rider.client.getSession().send(leave);
        await jsp.tick();
        const off = { targetA: boat.runtimeId, targetB: riderId, type: ActorLinkType.None };
        await jsp.until(() => watcherLinks.length > 1, 'the watcher never saw the rider get off');
        expect(riderLinks.at(-1)).toMatchObject(off);
        expect(watcherLinks.at(-1)).toMatchObject(off);

        await leaveAndWait(jsp, watcher);
        await leaveAndWait(jsp, rider);
    });

    /**
     * The pinned servers send a player watching a rowed boat no paddle times on the boat or the
     * rower and no row animation, only the link that ends the ride.
     * @bdsSee row-boat-watched
     */
    it('rows with the paddles a rower holds and sends a watcher nothing of them', async () => {
        // The boats earlier tests left behind, so the one summoned here is the only one.
        await jsp.command('kill @e[type=boat]');
        const { player: rower, links: rowerLinks } = await joinRecordingLinks('Oarsman');
        const { player: watcher } = await joinRecordingLinks('Onlooker');
        const feet = rower.world.getPosition();
        if (feet === undefined) throw new Error('the rower has no position');
        await jsp.command(`summon minecraft:boat ${feet.x} ${Math.floor(feet.y - 1.62)} ${feet.z + 1}`);
        await jsp.until(() => rower.world.actorsOfType('minecraft:boat').length > 0, 'the rower never saw the boat');
        await jsp.until(() => watcher.world.actorsOfType('minecraft:boat').length > 0, 'the watcher never saw it');
        const [boat] = rower.world.actorsOfType('minecraft:boat');
        if (boat === undefined) throw new Error('the rower lost sight of the boat');
        const rowerId = rower.client.getStartGame()?.runtimeEntityId ?? 0n;
        await interactWith(rower, boat.runtimeId);
        await jsp.until(() => rowerLinks.length > 0, 'the rower was never seated');

        const paddleNews: string[] = [];
        watcher.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof AnimatePacket && [boat.runtimeId, rowerId].includes(packet.runtimeEntityId)) {
                paddleNews.push(`Animate ${packet.action}`);
            }
            if (!(packet instanceof SetActorDataPacket)) return;
            if (![boat.runtimeId, rowerId].includes(packet.runtimeEntityId)) return;
            for (const id of [ActorDataID.ROW_TIME_LEFT, ActorDataID.ROW_TIME_RIGHT]) {
                if (packet.metadata.getPropertyValue(id) !== null) paddleNews.push(`SetActorData ${id}`);
            }
        });
        const { runtime } = jsp.server.getWorldManager().getEntryWorld().dataEntities();
        const row = async (held: PlayerAuthInputData[]): Promise<void> => {
            for (let tick = 0; tick < 10; tick++) {
                await rower.input({ held });
                await watcher.input();
                await jsp.tick();
            }
        };
        await row([PlayerAuthInputData.PADDLING_LEFT]);
        expect(runtime.byId(Number(boat.runtimeId))?.body.paddles).toBe(1);
        await row([PlayerAuthInputData.PADDLING_LEFT, PlayerAuthInputData.PADDLING_RIGHT]);
        expect(runtime.byId(Number(boat.runtimeId))?.body.paddles).toBe(3);
        await row([]);
        expect(runtime.byId(Number(boat.runtimeId))?.body.paddles).toBe(0);
        expect(paddleNews).toEqual([]);

        await leaveAndWait(jsp, watcher);
        await leaveAndWait(jsp, rower);
    });

    it('shows a player who arrives later the rider already seated', async () => {
        const { player: rider } = await joinRecordingLinks('Sailor');
        const feet = rider.world.getPosition();
        if (feet === undefined) throw new Error('the rider has no position');
        await jsp.command(`summon minecraft:boat ${feet.x - 1} ${Math.floor(feet.y - 1.62)} ${feet.z}`);
        await jsp.until(() => rider.world.actorsOfType('minecraft:boat').length > 0, 'the rider never saw the boat');
        const boats = rider.world.actorsOfType('minecraft:boat');
        const boat = boats[boats.length - 1]!;
        await interactWith(rider, boat.runtimeId);
        const riderSession = rider.session();
        expect(riderSession?.getWorld().dataEntities().runtime.vehicleIdOf(Number(riderSession.runtimeId))).toBe(
            Number(boat.runtimeId)
        );

        // The links a join brings arrive before a listener can be added, so the latecomer walks
        // away until it loses sight of the pair, and is shown them afresh on its way back.
        const { player: late, links } = await joinRecordingLinks('Latecomer');
        const home = late.world.getPosition();
        if (home === undefined) throw new Error('the latecomer has no position');
        await jsp.command(`teleport Latecomer ${home.x + 400} ${home.y - 1.62} ${home.z}`);
        await jsp.until(
            () => late.world.actor(boat.runtimeId) === undefined,
            'the latecomer never lost sight of the boat'
        );
        links.length = 0;
        await jsp.command(`teleport Latecomer ${home.x} ${home.y - 1.62} ${home.z}`);
        const riderId = rider.client.getStartGame()?.runtimeEntityId ?? 0n;
        await jsp.until(
            () => links.some((link) => link.targetA === boat.runtimeId && link.targetB === riderId),
            'the latecomer was never shown the rider seated'
        );

        await leaveAndWait(jsp, late);
        await leaveAndWait(jsp, rider);
    });
});

describe('ride-pig', { tags: ['real-data'] }, () => {
    it('saddles a pig with the saddle in hand, which leaves the hand, then seats the player on it', async () => {
        const { player, links } = await joinRecordingLinks('Swineherd');
        const feet = player.world.getPosition();
        if (feet === undefined) throw new Error('the player has no position');
        await jsp.command(`summon minecraft:pig ${feet.x + 1} ${Math.floor(feet.y - 1.62)} ${feet.z}`);
        await jsp.until(() => player.world.actorsOfType('minecraft:pig').length > 0, 'the player never saw the pig');
        const pig = player.world.actorsOfType('minecraft:pig')[0]!;
        await jsp.command('replaceitem entity Swineherd slot.hotbar 0 minecraft:saddle 1');
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle never reached the hand');

        await interactWith(player, pig.runtimeId);
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) === 0, 'the saddle never left the hand');
        await jsp.tick(2);
        await interactWith(player, pig.runtimeId);
        await jsp.until(() => links.some((link) => link.targetA === pig.runtimeId), 'the player never sat on the pig');

        await leaveAndWait(jsp, player);
    });
});

describe('ride-horse', { tags: ['real-data'] }, () => {
    it("saddles a tamed horse through its saddle slot's on_equip, which lets the player steer it", async () => {
        const { player, links } = await joinRecordingLinks('Horseman');
        const feet = player.world.getPosition();
        if (feet === undefined) throw new Error('the player has no position');
        await jsp.command(`summon minecraft:horse ${feet.x + 1} ${Math.floor(feet.y - 1.62)} ${feet.z}`);
        await jsp.until(
            () => player.world.actorsOfType('minecraft:horse').length > 0,
            'the player never saw the horse'
        );
        const horse = player.world.actorsOfType('minecraft:horse')[0]!;
        /**
         * The horse's `WASD_CONTROLLED` flag as each `SetActorData` showed it.
         * @bdsSee ride-horse
         */
        const wasd: boolean[] = [];
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof SetActorDataPacket && packet.runtimeEntityId === horse.runtimeId)
                wasd.push(packet.metadata.getGenericFlag(ActorFlags.WASD_CONTROLLED));
        });
        const { runtime } = jsp.server.getWorldManager().getEntryWorld().dataEntities();
        const mount = runtime.byId(Number(horse.runtimeId));
        if (mount === undefined) throw new Error('the server holds no horse by that id');
        // Grown and tamed, whatever its spawn rolled: a summoned horse may be a wild foal.
        mount.instance.raise('minecraft:ageable_grow_up', 'self', 'test');
        mount.instance.raise('minecraft:on_tame', 'self', 'test');
        await jsp.until(() => mount.instance.hasComponent('minecraft:is_tamed'), 'the horse was never tamed');
        await jsp.command('replaceitem entity Horseman slot.hotbar 0 minecraft:saddle 1');
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle never reached the hand');

        await interactWith(player, horse.runtimeId);
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) === 0, 'the saddle never left the hand');
        await jsp.until(
            () => mount.instance.hasComponent('minecraft:is_saddled'),
            'the saddle never made the horse saddled'
        );
        await interactWith(player, horse.runtimeId);
        await jsp.until(
            () => links.some((link) => link.targetA === horse.runtimeId),
            'the player never sat on the horse'
        );
        const riderId = Number(player.client.getStartGame()?.runtimeEntityId ?? 0n);
        expect(runtime.controllingPlayerOf(mount)).toBe(riderId);
        await jsp.until(() => wasd.at(-1) === true, 'the horse was never shown steered');

        // Off again, the saddle still on: the pinned servers clear the flag with the rider gone.
        const leave = new InteractPacket();
        leave.action = InteractAction.StopRiding;
        leave.target = horse.runtimeId;
        await player.client.getSession().send(leave);
        await jsp.until(() => wasd.at(-1) === false, 'the horse was still shown steered with nobody on it');
        expect(mount.instance.hasComponent('minecraft:is_saddled')).toBe(true);

        await leaveAndWait(jsp, player);
    });

    it('leaves the saddle in the hand of a player who uses it on a wild horse, which stays unridden (#4156)', async () => {
        const { player, links } = await joinRecordingLinks('Wrangler');
        const feet = player.world.getPosition();
        if (feet === undefined) throw new Error('the player has no position');
        const world = jsp.server.getWorldManager().getEntryWorld();
        // The horse the test before left, which this one is not about.
        const earlier = new Set(world.getActors().map((actor) => actor.getRuntimeId()));
        await jsp.command(
            `summon minecraft:horse ${feet.x - 1} ${Math.floor(feet.y - 1.62)} ${feet.z} 0 0 minecraft:spawn_adult`
        );
        const wild = () =>
            player.world.actorsOfType('minecraft:horse').find(({ runtimeId }) => !earlier.has(runtimeId));
        await jsp.until(() => wild() !== undefined, 'the player never saw the horse');
        const horse = wild()!;
        const { runtime } = world.dataEntities();
        const mount = runtime.byId(Number(horse.runtimeId));
        if (mount === undefined) throw new Error('the server holds no horse by that id');
        expect(mount.instance.hasComponent('minecraft:is_tamed')).toBe(false);
        await jsp.command('replaceitem entity Wrangler slot.hotbar 0 minecraft:saddle 1');
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle never reached the hand');

        await interactWith(player, horse.runtimeId);
        await jsp.tick(5);
        expect(player.world.inventory(0)[0]?.stackSize ?? 0).toBe(1);
        expect(player.session()?.getInventory().equipment('mainhand')?.getName()).toBe('minecraft:saddle');
        expect(mount.instance.hasComponent('minecraft:is_saddled')).toBe(false);
        expect(mount.body.inventory.container('inventory').isEmpty(0)).toBe(true);
        // Java's `Horse.mobInteract` makes the horse mad instead of letting the player on.
        expect(links.some((link) => link.targetA === horse.runtimeId)).toBe(false);

        await leaveAndWait(jsp, player);
    });

    it("leaps a Bedrock rider's saddled horse as it lets go of jump, and opens its screen for the saddle", async () => {
        const { player, links } = await joinRecordingLinks('Jockey');
        const feet = player.world.getPosition();
        if (feet === undefined) throw new Error('the player has no position');
        const world = jsp.server.getWorldManager().getEntryWorld();
        const earlier = new Set(world.getActors().map((actor) => actor.getRuntimeId()));
        // Bedrock's spawn event overload, which makes the horse grown and tamed.
        await jsp.command(
            `summon minecraft:horse ${feet.x} ${Math.floor(feet.y - 1.62)} ${feet.z + 1} 0 0 minecraft:spawn_tame_adult`
        );
        const tame = () =>
            player.world.actorsOfType('minecraft:horse').find(({ runtimeId }) => !earlier.has(runtimeId));
        await jsp.until(() => tame() !== undefined, 'the player never saw the horse');
        const horse = tame()!;
        const { runtime } = world.dataEntities();
        const mount = runtime.byId(Number(horse.runtimeId));
        if (mount === undefined) throw new Error('the server holds no horse by that id');
        expect(mount.instance.hasComponent('minecraft:is_tamed')).toBe(true);

        await jsp.command('replaceitem entity Jockey slot.hotbar 0 minecraft:saddle 1');
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle never reached the hand');
        await interactWith(player, horse.runtimeId);
        await jsp.until(() => mount.instance.hasComponent('minecraft:is_saddled'), 'the horse was never saddled');
        await interactWith(player, horse.runtimeId);
        await jsp.until(
            () => links.some((link) => link.targetA === horse.runtimeId),
            'the player never sat on the horse'
        );

        /** The horse's `STANDING` flag as each `SetActorData` showed it. */
        const standing: boolean[] = [];
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof SetActorDataPacket && packet.runtimeEntityId === horse.runtimeId)
                standing.push(packet.metadata.getGenericFlag(ActorFlags.STANDING));
        });

        // Held three inputs, then let go.
        const jumps = vi.spyOn(runtime, 'startRidingJump');
        for (let tick = 0; tick < 3; tick++) {
            await player.input({ held: [PlayerAuthInputData.JUMP_DOWN] });
            await jsp.tick();
        }
        expect(jumps).not.toHaveBeenCalled();
        await player.input();
        await jsp.tick();
        expect(jumps).toHaveBeenCalledTimes(1);
        expect(jumps.mock.results[0]?.value).toBe(true);
        jumps.mockRestore();
        // The pinned servers rear the horse for the jump, and set it down again.
        // @bdsSee rear-horse
        await jsp.until(() => standing.at(-1) === true, 'the horse was never shown rearing');
        await jsp.until(() => standing.at(-1) === false, 'the horse was never shown down again');

        const screens: UpdateEquipPacket[] = [];
        const registry = player.client.getRegistry();
        if (!registry.has(new UpdateEquipPacket().getId())) registry.register(UpdateEquipPacket);
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof UpdateEquipPacket) screens.push(packet);
        });
        const open = new InteractPacket();
        open.action = InteractAction.OpenInventory;
        open.target = horse.runtimeId;
        open.position = new Vector3(0, 0, 0);
        await player.client.getSession().send(open);
        await jsp.until(() => screens.length > 0, "the horse's screen never opened");
        const [screen] = screens;
        expect(screen).toMatchObject({ type: WindowTypes.HORSE, entityUniqueId: horse.runtimeId });
        const windowId = screen!.containerId;
        await jsp.until(() => player.world.inventory(windowId).length === 2, "the screen's slots never came");
        expect(player.world.inventory(windowId)[0]?.stackSize).toBe(1);

        // The saddle out of its slot, which leaves the horse unsaddled.
        const saddle = player.world.inventory(windowId)[0]?.stackNetId ?? 0;
        const take = new ItemStackRequestPacket();
        take.requests = [
            {
                requestId: -1,
                actions: [
                    {
                        type: ItemStackRequestActionType.TAKE,
                        count: 1,
                        source: {
                            container: { containerId: ContainerUiId.HORSE_EQUIP_CONTAINER, dynamicId: null },
                            slotId: 0,
                            stackNetId: saddle
                        },
                        destination: {
                            container: { containerId: ContainerUiId.HOTBAR, dynamicId: null },
                            slotId: 1,
                            stackNetId: 0
                        }
                    }
                ],
                filterStrings: [],
                filterStringCause: 0
            }
        ];
        await player.client.getSession().send(take);
        await jsp.until(() => !mount.instance.hasComponent('minecraft:is_saddled'), 'the saddle never came off');
        expect(player.session()?.getInventory().container('inventory').get(1)?.getName()).toBe('minecraft:saddle');

        await leaveAndWait(jsp, player);
    });
});

describe('chest-donkey', { tags: ['real-data'] }, () => {
    /**
     * A Bedrock client numbers a chested mount's window as the mount's container, and names its
     * chest slots under `LEVEL_ENTITY_CONTAINER`, as the pinned servers number and take them.
     * @bdsSee chest-donkey
     */
    it("opens a chested donkey's container whole and takes a stack into a chest slot it names by container slot", async () => {
        const { player, links } = await joinRecordingLinks('Muleteer');
        const feet = player.world.getPosition();
        if (feet === undefined) throw new Error('the player has no position');
        const world = jsp.server.getWorldManager().getEntryWorld();
        await jsp.command(
            `summon minecraft:donkey ${feet.x + 1} ${Math.floor(feet.y - 1.62)} ${feet.z} 0 0 minecraft:spawn_tame_adult`
        );
        await jsp.until(
            () => player.world.actorsOfType('minecraft:donkey').length > 0,
            'the player never saw the donkey'
        );
        const donkey = player.world.actorsOfType('minecraft:donkey')[0]!;
        const { runtime } = world.dataEntities();
        const mount = runtime.byId(Number(donkey.runtimeId));
        if (mount === undefined) throw new Error('the server holds no donkey by that id');

        await jsp.command('replaceitem entity Muleteer slot.hotbar 0 minecraft:chest 1');
        await jsp.command('replaceitem entity Muleteer slot.hotbar 2 minecraft:dirt 4');
        await jsp.until(() => (player.world.inventory(0)[2]?.stackSize ?? 0) > 0, 'the dirt never reached the hotbar');
        await interactWith(player, donkey.runtimeId);
        await jsp.until(() => mount.instance.hasComponent('minecraft:is_chested'), 'the donkey never took the chest');
        await interactWith(player, donkey.runtimeId);
        await jsp.until(
            () => links.some((link) => link.targetA === donkey.runtimeId),
            'the player never sat on the donkey'
        );

        const screens: UpdateEquipPacket[] = [];
        const registry = player.client.getRegistry();
        if (!registry.has(new UpdateEquipPacket().getId())) registry.register(UpdateEquipPacket);
        player.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof UpdateEquipPacket) screens.push(packet);
        });
        const open = new InteractPacket();
        open.action = InteractAction.OpenInventory;
        open.target = donkey.runtimeId;
        open.position = new Vector3(0, 0, 0);
        await player.client.getSession().send(open);
        await jsp.until(() => screens.length > 0, "the donkey's screen never opened");
        const windowId = screens[0]!.containerId;
        // The donkey's 16: its saddle at 0 and its chest after it.
        await jsp.until(() => player.world.inventory(windowId).length === 16, "the screen's slots never came");

        const place = new ItemStackRequestPacket();
        place.requests = [
            {
                requestId: -1,
                actions: [
                    {
                        type: ItemStackRequestActionType.PLACE,
                        count: 1,
                        source: {
                            container: { containerId: ContainerUiId.HOTBAR, dynamicId: null },
                            slotId: 2,
                            stackNetId: player.world.inventory(0)[2]?.stackNetId ?? 0
                        },
                        destination: {
                            container: { containerId: ContainerUiId.LEVEL_ENTITY_CONTAINER, dynamicId: null },
                            slotId: 1,
                            stackNetId: 0
                        }
                    }
                ],
                filterStrings: [],
                filterStringCause: 0
            }
        ];
        await player.client.getSession().send(place);
        const chest = mount.body.inventory.container('inventory');
        await jsp.until(
            () => chest.get(1)?.getName() === 'minecraft:dirt',
            'the dirt never reached the first chest slot'
        );
        expect(chest.get(1)?.getAmount()).toBe(1);
        expect(chest.isEmpty(0)).toBe(true);

        await leaveAndWait(jsp, player);
    });
});

describe('dash-camel', { tags: ['real-data'] }, () => {
    /**
     * The pinned servers show a camel's `HAS_DASH_COOLDOWN` flag from its dash until it can dash
     * again, to its rider and to a player watching it.
     * @bdsSee dash-camel
     */
    it('shows the rider and a watcher the cooldown of a dash until the camel can dash again', async () => {
        const { player, links } = await joinRecordingLinks('Cameleer');
        const { player: watcher } = await joinRecordingLinks('Caravan');
        const feet = player.world.getPosition();
        if (feet === undefined) throw new Error('the player has no position');
        await jsp.command(
            `summon minecraft:camel ${feet.x} ${Math.floor(feet.y - 1.62)} ${feet.z + 1} 0 0 minecraft:spawn_adult`
        );
        await jsp.until(
            () => player.world.actorsOfType('minecraft:camel').length > 0,
            'the player never saw the camel'
        );
        await jsp.until(() => watcher.world.actorsOfType('minecraft:camel').length > 0, 'the watcher never saw it');
        const camel = player.world.actorsOfType('minecraft:camel')[0]!;
        const { runtime } = jsp.server.getWorldManager().getEntryWorld().dataEntities();
        const mount = runtime.byId(Number(camel.runtimeId));
        if (mount === undefined) throw new Error('the server holds no camel by that id');
        /** The camel's `HAS_DASH_COOLDOWN` flag as each `SetActorData` showed it, by viewer. */
        const cooling = new Map<LoopbackPlayer, boolean[]>([
            [player, []],
            [watcher, []]
        ]);
        for (const [viewer, shown] of cooling)
            viewer.client.on('packet', ({ packet }: DecodedPacket) => {
                if (packet instanceof SetActorDataPacket && packet.runtimeEntityId === camel.runtimeId)
                    shown.push(packet.metadata.getGenericFlag(ActorFlags.HAS_DASH_COOLDOWN));
            });

        await jsp.command('replaceitem entity Cameleer slot.hotbar 0 minecraft:saddle 1');
        await jsp.until(() => (player.world.inventory(0)[0]?.stackSize ?? 0) > 0, 'the saddle never reached the hand');
        await interactWith(player, camel.runtimeId);
        await jsp.until(() => mount.instance.hasComponent('minecraft:is_saddled'), 'the camel was never saddled');
        await interactWith(player, camel.runtimeId);
        await jsp.until(
            () => links.some((link) => link.targetA === camel.runtimeId),
            'the player never sat on the camel'
        );

        const ride = async (held: PlayerAuthInputData[]): Promise<void> => {
            await player.input({ held });
            await watcher.input();
            await jsp.tick();
        };
        for (let tick = 0; tick < 3; tick++) await ride([PlayerAuthInputData.JUMP_DOWN]);
        await ride([]);
        for (const [viewer, shown] of cooling)
            await jsp.until(() => shown.at(-1) === true, `${viewer.name} was never shown the dash cooling down`);
        expect(mount.body.dashCooldown).toBeGreaterThan(0);

        // About Java's 55 ticks later, the camel can dash again.
        for (let tick = 0; tick < 60; tick++) await ride([]);
        for (const [viewer, shown] of cooling) expect(shown.at(-1), viewer.name).toBe(false);

        await leaveAndWait(jsp, watcher);
        await leaveAndWait(jsp, player);
    });
});
