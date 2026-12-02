// @module-tag integration

/**
 * A villager taking a job, as both editions see it: a Bedrock client is shown its profession's
 * outfit through the `VARIANT` its job group sets, and a Java client through its villager data.
 * The villager and its job groups come from the Bedrock pack, which only the real-data job has.
 */
import { ActorDataID } from '@jsprismarine/minecraft/ActorDataID';
import { AddEntity, JavaEntityDataSerializer, SetEntityData } from '@jsprismarine/protocol/java/packet/play';
import { ENTITY_DATA, ENTITY_TYPES, VILLAGER_PROFESSIONS } from '@jsprismarine/protocol/java/versions/newest';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { onJavaPacket } from './scenarioSupport.test-utils';

describe('villager-professions', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;
    let steve: LoopbackPlayer;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'villager-professions',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        java = await loopback.joinJava('Alex');
        steve = await loopback.join('Steve');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    it('dresses a villager for the job it takes at a lectern, for a Bedrock and a Java client alike', async () => {
        // The VARIANT the Bedrock pack's librarian group sets, which a Bedrock client draws the outfit from.
        const villagerType = loopback.server.getContent()!.entities.registry.get('minecraft:villager_v2')!;
        const librarian = villagerType.entity.componentGroups.get('librarian')?.get('minecraft:variant');
        const librarianVariant =
            typeof librarian === 'object' && librarian !== null && 'value' in librarian ? librarian.value : undefined;
        expect(typeof librarianVariant).toBe('number');

        const registry = steve.client.getRegistry();
        if (!registry.has(new SetActorDataPacket().getId())) registry.register(SetActorDataPacket);
        let bedrockVariant: unknown;
        const listener = ({ packet }: { packet: unknown }) => {
            if (packet instanceof SetActorDataPacket) {
                const variant = packet.metadata.getPropertyValue(ActorDataID.VARIANT);
                if (variant === librarianVariant) bedrockVariant = variant;
            }
        };
        steve.client.on('packet', listener);

        const pose = java.getPose()!;
        const at = { x: Math.floor(pose.x) + 3, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        const spawned = java.next(AddEntity, ({ type }) => type === ENTITY_TYPES.idOf('minecraft:villager'));
        const dressed = java.next(SetEntityData, ({ entries }) =>
            entries.some(
                (entry) =>
                    entry.index === ENTITY_DATA.fieldOf('minecraft:villager', 'Villager.DATA_VILLAGER_DATA')?.index &&
                    entry.serializer === JavaEntityDataSerializer.VillagerData &&
                    entry.value.profession === VILLAGER_PROFESSIONS.idOf('minecraft:librarian')
            )
        );
        try {
            expect((await loopback.command(`summon villager ${at.x + 0.5} ${at.y} ${at.z + 0.5}`)).ran).toBe(true);
            let arrived = false;
            void spawned.then(() => {
                arrived = true;
            });
            await loopback.untilJava(() => arrived, 'the villager never reached the Java client');
            expect((await loopback.command(`setblock ${at.x + 1} ${at.y} ${at.z} lectern`)).ran).toBe(true);
            let shownToJava = false;
            void dressed.then(() => {
                shownToJava = true;
            });
            await loopback.untilJava(
                () => shownToJava && bedrockVariant !== undefined,
                'the villager was never dressed as a librarian for both clients',
                2000
            );
        } finally {
            steve.client.off('packet', listener);
        }
    });

    it("sends a zombie villager's villager data at its own index, where a Java client keeps it", async () => {
        const pose = java.getPose()!;
        const at = { x: Math.floor(pose.x) - 3, y: Math.floor(pose.y), z: Math.floor(pose.z) };
        // Both listeners run as each packet arrives, so the data that follows the spawn is caught.
        let entityId: number | undefined;
        const indices: number[] = [];
        onJavaPacket(java, AddEntity, ({ type, entityId: id }) => {
            if (type === ENTITY_TYPES.idOf('minecraft:zombie_villager')) entityId = id;
        });
        onJavaPacket(java, SetEntityData, (payload) => {
            if (payload.entityId !== entityId) return;
            for (const entry of payload.entries)
                if (entry.serializer === JavaEntityDataSerializer.VillagerData) indices.push(entry.index);
        });
        expect((await loopback.command(`summon zombie_villager ${at.x + 0.5} ${at.y} ${at.z + 0.5}`)).ran).toBe(true);
        await loopback.untilJava(() => indices.length > 0, "the zombie villager's villager data never arrived");
        expect(new Set(indices)).toEqual(
            new Set([ENTITY_DATA.fieldOf('minecraft:zombie_villager', 'ZombieVillager.DATA_VILLAGER_DATA')?.index])
        );
    });
});
