// @module-tag integration

/**
 * Java Edition clients riding: a rider saddles a tamed horse, gets on, opens its inventory
 * screen and jumps it, which a watching client hears and sees rear, a rider dashes a camel, which
 * the watching client sees in the camel's dash data, a rower paddles a boat, which the watching
 * client sees as the boat's paddle data, and `/ride` seats a player on an iron golem. The horse,
 * the camel, the boat and the golem are the Bedrock pack's, so the file is tagged `real-data`.
 */
import {
    AddEntity,
    ContainerCloseServerbound,
    ContainerSetContent,
    Interact,
    MountScreenOpen,
    PaddleBoat,
    PlayerCommand,
    PlayerCommandAction,
    SetEntityData,
    SetPassengers,
    Sound
} from '@jsprismarine/protocol/java/packet/play';
import { ENTITY_DATA, ENTITY_TYPES, ITEMS } from '@jsprismarine/protocol/java/versions/newest';
import { Item } from '@jsprismarine/prismarine/item/Item';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('java-riding', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let watcher: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-riding',
            config: {
                'java-enabled': true,
                'java-port': 0,
                'view-distance': 4,
                worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
            }
        });
        await loopback.command('gamerule doMobSpawning false');
        watcher = await loopback.joinJava('Watcher');
    }, 3_000_000);

    afterAll(async () => {
        await loopback?.close();
    }, 120_000);

    /** Waits for a packet the client is expected to receive, stepping the server meanwhile. */
    const untilReceived = async <T>(waiting: Promise<T>, failure: string): Promise<T> => {
        let received: { readonly value: T } | undefined;
        void waiting.then((value) => {
            received = { value };
        });
        await loopback.untilJava(() => received !== undefined, failure);
        return received!.value;
    };

    /** Summons a Bedrock entity beside a client and waits for the client to be shown it as a Java type `shownAs` accepts. */
    const summonBeside = async (java: JavaClient, entity: string, shownAs: (javaType: string) => boolean) => {
        const pose = java.getPose()!;
        const spawned = java.next(AddEntity, ({ type }) => shownAs(ENTITY_TYPES.nameOf(type) ?? ''));
        expect((await loopback.command(`summon ${entity} ${pose.x} ${pose.y} ${pose.z + 2}`)).ran).toBe(true);
        return (await untilReceived(spawned, `the ${entity} never reached the client`)).entityId;
    };

    /** The entity id the server gave a client's own player as it joined. */
    const ownId = (java: JavaClient): number => {
        const id = java.getLogin()?.entityId;
        if (id === undefined) throw new Error('the client was given no entity id');
        return id;
    };

    /** Clicks an entity with the selected hotbar slot and waits until the client is seated on it. */
    const rideOn = async (java: JavaClient, vehicle: number): Promise<void> => {
        const own = ownId(java);
        const seated = java.next(SetPassengers, (link) => link.vehicle === vehicle && link.passengers.includes(own));
        java.send(Interact, { entityId: vehicle, hand: 0, location: { x: 0, y: 1, z: 0 }, sneaking: false });
        await untilReceived(seated, 'the client was never seated on its vehicle');
    };

    it("opens a tamed horse's inventory screen with its saddle in it, plays its jump and rears it", async () => {
        const rider = await loopback.joinJava('Rider');
        const horse = await summonBeside(rider, 'horse', (type) => type === 'minecraft:horse');
        // Grown and tamed, whatever its spawn rolled: a summoned horse may be a wild foal.
        const tamed = loopback.server.getWorldManager().getEntryWorld().dataEntities().runtime.byId(horse);
        if (tamed === undefined) throw new Error('the server holds no horse by that id');
        tamed.instance.raise('minecraft:ageable_grow_up', 'self', 'test');
        tamed.instance.raise('minecraft:on_tame', 'self', 'test');
        await loopback.untilJava(() => tamed.instance.hasComponent('minecraft:is_tamed'), 'the horse was never tamed');
        expect((await loopback.command('give Rider saddle')).ran).toBe(true);
        // The saddle goes on with the first click, which empties the hand for the second.
        rider.send(Interact, { entityId: horse, hand: 0, location: { x: 0, y: 1, z: 0 }, sneaking: false });
        await loopback.tick();
        await rideOn(rider, horse);

        const opened = rider.next(MountScreenOpen, (screen) => screen.entityId === horse);
        const content = rider.next(ContainerSetContent, (set) => set.window !== 0);
        rider.send(PlayerCommand, {
            entityId: ownId(rider),
            action: PlayerCommandAction.OpenInventory,
            data: 0
        });
        const { window, inventoryColumns } = await untilReceived(opened, "the horse's screen never opened");
        expect(inventoryColumns).toBe(0);
        const { items } = await untilReceived(content, "the horse's screen was never filled");
        expect(items[0]?.item).toBe(ITEMS.idOf('minecraft:saddle'));
        expect(items).toHaveLength(2 + 36);
        rider.send(ContainerCloseServerbound, { window });

        const heard = watcher.next(Sound, ({ sound }) => sound.id === 'minecraft:entity.horse.jump');
        // A horse's flags hold its stand at bit 32, which Java's `AbstractHorse.FLAG_STANDING` names.
        const flags = ENTITY_DATA.fieldOf('minecraft:horse', 'AbstractHorse.DATA_ID_FLAGS')?.index;
        const reared = watcher.next(
            SetEntityData,
            ({ entityId, entries }) =>
                entityId === horse && entries.some((entry) => entry.index === flags && entry.value === 32)
        );
        rider.send(PlayerCommand, {
            entityId: ownId(rider),
            action: PlayerCommandAction.StartRidingJump,
            data: 80
        });
        await untilReceived(heard, "the watcher never heard the horse's jump");
        await untilReceived(reared, 'the watcher never saw the horse rear');
    });

    it('shows a watcher the dash of a camel its rider jumps', async () => {
        const rider = await loopback.joinJava('Dasher');
        const camelId = await summonBeside(rider, 'camel', (type) => type === 'minecraft:camel');
        const { runtime } = loopback.server.getWorldManager().getEntryWorld().dataEntities();
        const camel = runtime.byId(camelId);
        if (camel === undefined) throw new Error('the server holds no camel by that id');
        // Grown and saddled, whatever its spawn rolled.
        camel.instance.raise('minecraft:ageable_grow_up', 'self', 'test');
        await loopback.tick();
        runtime.writeInventorySlot(camel, 0, new Item({ name: 'minecraft:saddle', count: 1 }));
        await loopback.untilJava(
            () => camel.instance.hasComponent('minecraft:is_saddled'),
            'the camel was never saddled'
        );
        const seated = rider.next(
            SetPassengers,
            (link) => link.vehicle === camelId && link.passengers.includes(ownId(rider))
        );
        expect((await loopback.command('ride Dasher mount @e[type=camel,limit=1]')).ran).toBe(true);
        await untilReceived(seated, 'the rider was never seated on the camel');

        const dash = ENTITY_DATA.fieldOf('minecraft:camel', 'Camel.DASH')?.index;
        const dashing = watcher.next(
            SetEntityData,
            ({ entityId, entries }) =>
                entityId === camelId && entries.some((entry) => entry.index === dash && entry.value === true)
        );
        rider.send(PlayerCommand, {
            entityId: ownId(rider),
            action: PlayerCommandAction.StartRidingJump,
            data: 80
        });
        await untilReceived(dashing, 'the watcher never saw the camel dash');
    });

    it('shows a watcher a player /ride seats on an iron golem, which has no seats', async () => {
        const climber = await loopback.joinJava('Climber');
        const golem = await summonBeside(climber, 'iron_golem', (type) => type === 'minecraft:iron_golem');
        const seated = watcher.next(
            SetPassengers,
            (link) => link.vehicle === golem && link.passengers.includes(ownId(climber))
        );
        expect((await loopback.command('ride Climber mount @e[type=iron_golem,limit=1]')).ran).toBe(true);
        await untilReceived(seated, 'the watcher never saw the player seated on the golem');
    });

    it("shows a watcher the paddle its rower rows a boat's with", async () => {
        const rower = await loopback.joinJava('Rower');
        // Shown as the Java boat of its wood, which the summon rolls.
        const boat = await summonBeside(rower, 'boat', (type) => type.endsWith('_boat'));
        await rideOn(rower, boat);

        // Every wood's boat keeps its paddles in `AbstractBoat`'s fields.
        const left = ENTITY_DATA.fieldOf('minecraft:oak_boat', 'AbstractBoat.DATA_ID_PADDLE_LEFT')?.index;
        const rowing = watcher.next(
            SetEntityData,
            ({ entityId, entries }) =>
                entityId === boat && entries.some((entry) => entry.index === left && entry.value === true)
        );
        rower.send(PaddleBoat, { left: true, right: false });
        await untilReceived(rowing, "the watcher never saw the boat's left paddle turn");
    });
});
