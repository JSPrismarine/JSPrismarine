// @module-tag integration

/**
 * Vehicles taking riders on without a click: `/ride` seating a player and taking it off, on a
 * boat or on an iron golem that has no seats of its own, a boat seating a cow it touches, and a
 * player in a minecart pushing it along its rail with the forward key.
 *
 * The boat, the golem, the cow and the minecart are the Bedrock pack's, so the file is tagged
 * `real-data`.
 */
import SetActorLinkPacket from '@jsprismarine/protocol/bedrock/packet/SetActorLinkPacket';
import type { ActorLink } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';
import { ActorLinkType } from '@jsprismarine/protocol/bedrock/wire/definitions/addActor';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DecodedPacket } from '../net/ClientPacketRegistry';
import { playerAuthInput } from '../playerAuthInput';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { leaveAndWait } from './scenarioSupport.test-utils';

let jsp: LoopbackServer;

beforeAll(async () => {
    jsp = await startLoopbackServer({
        name: 'vehicle-boarding-scenarios',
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

/** Where a player's feet stand: the block it stands in, from the eyes its client reports. */
const feetOf = (player: LoopbackPlayer): { x: number; y: number; z: number } => {
    const eyes = player.world.getPosition();
    if (eyes === undefined) throw new Error(`${player.name} has no position`);
    return { x: Math.floor(eyes.x), y: Math.floor(eyes.y - 1.62), z: Math.floor(eyes.z) };
};

/** Summons an entity and waits for the player to be shown it, returning the newest of its type. */
const summonSeen = async (player: LoopbackPlayer, type: string, at: { x: number; y: number; z: number }) => {
    const before = player.world.actorsOfType(type).length;
    await jsp.command(`summon ${type} ${at.x} ${at.y} ${at.z}`);
    await jsp.until(() => player.world.actorsOfType(type).length > before, `${player.name} never saw the ${type}`);
    return player.world.actorsOfType(type).at(-1)!;
};

describe('ride-command', { tags: ['real-data'] }, () => {
    it('seats a player on a boat and takes it off, as the client is shown', async () => {
        const { player, links } = await joinRecordingLinks('Passenger');
        const feet = feetOf(player);
        const boat = await summonSeen(player, 'minecraft:boat', { x: feet.x + 2.5, y: feet.y, z: feet.z + 0.5 });
        const playerId = player.client.getStartGame()?.runtimeEntityId ?? 0n;

        const mounted = await jsp.command(`ride Passenger mount @e[type=boat,limit=1]`);
        expect(mounted.messages.join('\n')).toContain('Passenger started riding');
        await jsp.until(() => links.length > 0, 'the player was never shown its seat');
        expect(links.at(-1)).toMatchObject({ targetA: boat.runtimeId, targetB: playerId, type: ActorLinkType.Riding });

        const dismounted = await jsp.command('ride Passenger dismount');
        expect(dismounted.messages.join('\n')).toContain('Passenger stopped riding');
        await jsp.until(() => links.at(-1)?.type === ActorLinkType.None, 'the player was never shown off the boat');

        const again = await jsp.command('ride Passenger dismount');
        expect(again.messages.join('\n')).toContain('Passenger is not riding any vehicle');

        await jsp.command('kill @e[type=boat]');
        await leaveAndWait(jsp, player);
    });
});

describe('ride-command-without-rideable', { tags: ['real-data'] }, () => {
    it('seats a player on an iron golem, which has no seats, and keeps it there', async () => {
        const { player, links } = await joinRecordingLinks('Climber');
        const feet = feetOf(player);
        const golem = await summonSeen(player, 'minecraft:iron_golem', { x: feet.x + 2.5, y: feet.y, z: feet.z + 0.5 });
        const playerId = player.client.getStartGame()?.runtimeEntityId ?? 0n;

        const mounted = await jsp.command('ride Climber mount @e[type=iron_golem,limit=1]');
        expect(mounted.messages.join('\n')).toContain('Climber started riding');
        await jsp.until(() => links.length > 0, 'the player was never shown on the golem');
        expect(links.at(-1)).toMatchObject({ targetA: golem.runtimeId, targetB: playerId, type: ActorLinkType.Riding });

        // A vehicle that lost its seats throws its riders off on its next tick; one that never had any keeps them.
        await jsp.tick(20);
        expect(links.at(-1)?.type).toBe(ActorLinkType.Riding);

        await jsp.command('ride Climber dismount');
        await jsp.command('kill @e[type=iron_golem]');
        await leaveAndWait(jsp, player);
    });
});

describe('boat-picks-up-mob', { tags: ['real-data'] }, () => {
    it('seats a cow that touches a boat, which a watching player is shown', async () => {
        const { player, links } = await joinRecordingLinks('Watcher');
        const feet = feetOf(player);
        const at = { x: feet.x + 3.5, y: feet.y, z: feet.z + 0.5 };
        const cow = await summonSeen(player, 'minecraft:cow', at);
        const boat = await summonSeen(player, 'minecraft:boat', { ...at, x: at.x + 0.8 });

        await jsp.until(
            () => links.some((link) => link.targetA === boat.runtimeId && link.targetB === cow.runtimeId),
            'the watcher was never shown the cow seated in the boat'
        );
        expect(links.find((link) => link.targetB === cow.runtimeId)).toMatchObject({ type: ActorLinkType.Riding });

        await jsp.command('kill @e[type=boat]');
        await jsp.command('kill @e[type=cow]');
        await leaveAndWait(jsp, player);
    });
});

describe('minecart-rider-pushes', { tags: ['real-data'] }, () => {
    it('rolls a minecart along its rail while its rider holds forward', async () => {
        const { player, links } = await joinRecordingLinks('Pusher');
        const feet = feetOf(player);
        const start = { x: feet.x + 2, y: feet.y, z: feet.z };
        // A north-south rail, the default shape, sixteen blocks south of the cart.
        await jsp.command(`fill ${start.x} ${start.y} ${start.z} ${start.x} ${start.y} ${start.z + 16} minecraft:rail`);
        const cart = await summonSeen(player, 'minecraft:minecart', { x: start.x + 0.5, y: start.y, z: start.z + 0.5 });
        await jsp.command('ride Pusher mount @e[type=minecart,limit=1]');
        await jsp.until(() => links.length > 0, 'the player was never seated in the cart');
        const from = cart.position.z;

        // Facing south, a yaw of 0, with the forward key down: the walk sets the client's `Up` flag.
        let tick = 1_000n;
        await jsp.until(
            () => {
                const position = player.world.getPosition();
                if (position !== undefined)
                    void player.client
                        .getSession()
                        .send(
                            playerAuthInput(
                                { position, pitch: 0, yaw: 0, headYaw: 0 },
                                { tick: (tick += 1n), walk: { x: 0, z: 0.2 } }
                            )
                        );
                return (player.world.actor(cart.runtimeId)?.position.z ?? from) - from > 0.05;
            },
            'the minecart never rolled south under its rider',
            200
        );

        await jsp.command('ride Pusher dismount');
        await jsp.command('kill @e[type=minecart]');
        await leaveAndWait(jsp, player);
    });
});
