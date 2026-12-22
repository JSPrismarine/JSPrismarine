// @module-tag integration

/**
 * What players in the End are sent while the dragon is respawned: four end crystals placed on the
 * exit portal's rim after a kill start the sequence, which beams the crystals at the arena's
 * center and at each pillar it rebuilds, growls as the pillars wait to move and as the dragon is
 * summoned, and ends with the four crystals blowing up.
 *
 * A Bedrock and a Java Edition player watch it from beside the portal, so the scenario reads both
 * editions' packets for the same sequence. The End is flat, with its floor's top at y 66, which
 * keeps the players within the 64 blocks of (0, 128, 0) Java sends the growl to. The fight needs
 * the Bedrock pack's dragon and crystal, so the file is tagged `real-data`.
 */
import { LevelSoundEvent } from '@jsprismarine/minecraft';
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { Vector3 } from '@jsprismarine/math';
import LevelSoundEventPacket from '@jsprismarine/protocol/bedrock/packet/LevelSoundEventPacket';
import PlaySoundPacket from '@jsprismarine/protocol/bedrock/packet/PlaySoundPacket';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import { JavaEntityDataSerializer, SetEntityData, Sound } from '@jsprismarine/protocol/java/packet/play';
import type { World } from '@jsprismarine/prismarine/world/World';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { onJavaPacket, useItemOn } from './scenarioSupport.test-utils';

/** The Bedrock dimension id of the End. */
const THE_END = 2;

/** The top of the flat End's floor. */
const FLOOR_Y = 66;

/**
 * Java's growl ticks: 0, 50, 51, 52 and 95 to 99 while the pillars wait to move, and 1 to 4 and
 * 80 to 99 while the dragon is summoned.
 */
const RESPAWN_GROWLS = 9 + 4 + 20;

/** Where the respawn crystals and the dragon aim, Java's (0, 128, 0). */
const ARENA_CENTER = { x: 0, y: 128, z: 0 };

let jsp: LoopbackServer;

beforeAll(async () => {
    jsp = await startLoopbackServer({
        name: 'end-fight-scenarios',
        config: {
            'java-enabled': true,
            'java-port': 0,
            worlds: {
                world: {
                    preset: 'minecraft:flat',
                    provider: 'LevelDB',
                    seed: '1',
                    dimensions: {
                        'minecraft:the_end': {
                            type: 'minecraft:the_end',
                            generator: {
                                type: 'minecraft:flat',
                                settings: {
                                    layers: [
                                        { block: 'minecraft:bedrock', height: 1 },
                                        { block: 'minecraft:end_stone', height: FLOOR_Y }
                                    ],
                                    biome: 'minecraft:the_end',
                                    lakes: false,
                                    features: false,
                                    structure_overrides: []
                                }
                            }
                        }
                    }
                }
            }
        }
    });
    await jsp.command('gamerule doMobSpawning false');
}, 1_200_000);

afterAll(async () => {
    await jsp?.close();
}, 60_000);

/** What the Bedrock client was sent of the respawn, counted as it arrives. */
interface BedrockShown {
    growls: number;
    /** Explosion sounds that name no actor, the blasts nobody set off. */
    blasts: number;
    /** Every `BLOCK_TARGET` an actor was sent, in order. */
    beams: Vector3[];
}

const watchBedrock = (player: LoopbackPlayer): BedrockShown => {
    const registry = player.client.getRegistry();
    for (const packet of [PlaySoundPacket, LevelSoundEventPacket, SetActorDataPacket])
        if (!registry.has(new packet().getId())) registry.register(packet);
    const shown: BedrockShown = { growls: 0, blasts: 0, beams: [] };
    player.client.on('packet', ({ packet }: DecodedPacket) => {
        if (packet instanceof PlaySoundPacket && packet.name === 'mob.enderdragon.growl') shown.growls += 1;
        else if (
            packet instanceof LevelSoundEventPacket &&
            packet.sound === LevelSoundEvent.EXPLODE &&
            packet.entityUniqueId === -1n
        )
            shown.blasts += 1;
        else if (packet instanceof SetActorDataPacket) {
            const target = packet.metadata.getPropertyValue(ActorDataID.BLOCK_TARGET);
            if (target instanceof Vector3) shown.beams.push(target);
        }
    });
    return shown;
};

/** What the Java client was sent of the respawn, counted as it arrives. */
interface JavaShown {
    growls: number;
    /** Every end crystal beam target the client was sent, null for none, in order. */
    beams: ({ x: number; y: number; z: number } | null)[];
}

const watchJava = (java: JavaClient): JavaShown => {
    const shown: JavaShown = { growls: 0, beams: [] };
    onJavaPacket(java, Sound, ({ sound }) => {
        if (sound.id === 'minecraft:entity.ender_dragon.growl') shown.growls += 1;
    });
    onJavaPacket(java, SetEntityData, ({ entries }) => {
        for (const entry of entries) {
            // An optional block position at index 8 is an end crystal's beam target; an item
            // entity's stack is at the same index.
            if (entry.index === 8 && entry.serializer === JavaEntityDataSerializer.OptionalBlockPos)
                shown.beams.push(entry.value);
        }
    });
    return shown;
};

describe('dragon-respawn', { tags: ['real-data'] }, () => {
    it('beams, growls and blasts for both editions, and summons a new dragon', async () => {
        const player = await jsp.join('Respawner');
        await jsp.command(`gamemode creative ${player.name}`);
        await jsp.command(`execute in minecraft:the_end run teleport ${player.name} 10 ${FLOOR_Y + 1} 10`);
        await jsp.until(
            () => player.session()?.getWorld().getDimension().bedrockId === THE_END,
            'the Bedrock player never arrived in the End'
        );
        const java = await jsp.joinJava('RespawnWatcher');
        await jsp.command(`gamemode creative RespawnWatcher`);
        await jsp.command(`execute in minecraft:the_end run teleport RespawnWatcher -4 ${FLOOR_Y + 1} 4`);
        // Java centers the whole-number x on its block.
        await jsp.untilJava(
            () => java.getLogin()?.dimension === 'minecraft:the_end' && java.getPose()?.x === -3.5,
            'the Java client never arrived in the End'
        );

        const end: World = player.session()!.getWorld();
        const fight = () => end.getDragonFight()!.state();
        await jsp.untilJava(() => fight().dragonUniqueId !== undefined, 'the fight never spawned a dragon', 400);
        await jsp.command('execute in minecraft:the_end run kill @e[type=ender_dragon]');
        await jsp.untilJava(
            () => fight().dragonKilled && fight().dragonDeathPosition === undefined,
            'the dragon never died',
            600
        );
        const origin = fight().exitPortalLocation!;

        const bedrock = watchBedrock(player);
        const javaShown = watchJava(java);
        await jsp.command(`replaceitem entity ${player.name} slot.hotbar 0 minecraft:end_crystal 4`);
        await jsp.until(
            () => player.session()?.getInventory().equipment('mainhand')?.getName() === 'minecraft:end_crystal',
            `${player.name} was never handed the crystals`
        );
        // The bedrock rim three blocks out on each side, where a crystal stands half a block into
        // the cell the fight looks for it in.
        for (const [dx, dz] of [
            [3, 0],
            [-3, 0],
            [0, 3],
            [0, -3]
        ] as const) {
            const rim = { x: origin.x + dx, y: origin.y, z: origin.z + dz };
            // Two blocks out from the rim, within reach of it.
            const stand = `${origin.x + (dx * 5) / 3} ${FLOOR_Y + 1} ${origin.z + (dz * 5) / 3}`;
            await jsp.command(`execute in minecraft:the_end run teleport ${player.name} ${stand}`);
            await jsp.tick(5);
            await player.input();
            await useItemOn(jsp, player, rim, (end.loadedBlockRuntimeIdAt(rim.x, rim.y, rim.z) ?? 0) >>> 0);
        }
        // The placements are inputs; the fight only sees the four crystals once the client
        // has processed the last of them.
        await jsp.until(
            () => fight().respawnStage !== undefined,
            'four crystals on the rim never started the respawn',
            1_200
        );

        await jsp.untilJava(() => fight().respawnStage === undefined, 'the respawn never finished', 1_200);
        expect(fight().dragonKilled).toBe(false);
        await jsp.untilJava(
            () => bedrock.growls === RESPAWN_GROWLS && javaShown.growls === RESPAWN_GROWLS,
            'the growls never all arrived'
        );

        // The four crystals that drove it blow up beside the portal; the pillars' blasts are
        // further out than a sound carries.
        expect(bedrock.blasts).toBeGreaterThanOrEqual(4);
        const center = new Vector3(ARENA_CENTER.x, ARENA_CENTER.y, ARENA_CENTER.z);
        expect(bedrock.beams.some((beam) => beam.equals(center))).toBe(true);
        expect(javaShown.beams).toContainEqual(ARENA_CENTER);
        // The rebuilt pillars' crystals beam at the center until the dragon is back, and are then
        // told the beam is gone.
        expect(bedrock.beams.some((beam) => beam.equals(new Vector3(0, 0, 0)))).toBe(true);
        expect(javaShown.beams).toContainEqual(null);

        java.disconnect();
        player.leave();
        await jsp.tick();
    });
});
