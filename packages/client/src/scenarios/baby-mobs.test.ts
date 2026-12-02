// @module-tag integration

/**
 * Baby mobs as a Java client sees them. A Java client draws a baby's own model only from the
 * type's baby field; the smaller `minecraft:scale` a Bedrock baby group sets reaches it as nothing,
 * so without that field a baby zombie is drawn as a grown one. The baby groups come from the
 * Bedrock pack, which only the real-data job has.
 */
import { AddEntity, JavaEntityDataSerializer, SetEntityData } from '@jsprismarine/protocol/java/packet/play';
import { ENTITY_DATA, ENTITY_TYPES } from '@jsprismarine/protocol/java/versions/newest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { onJavaPacket } from './scenarioSupport.test-utils';

describe('baby-mobs', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'baby-mobs',
            config: {
                'java-enabled': true,
                'java-port': 0,
                worlds: { world: { preset: 'minecraft:flat', provider: 'LevelDB', seed: '1' } }
            }
        });
        await loopback.command('gamerule doMobSpawning false');
        java = await loopback.joinJava('Alex');
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    /**
     * Summons a mob beside the Java player, fires the event that makes it a baby, and returns
     * each value the client was sent for the type's baby field, in order.
     */
    const babyValuesAfter = async (
        bedrockType: string,
        javaType: string,
        field: string,
        event: string,
        east: number
    ): Promise<unknown[]> => {
        const babyAt = ENTITY_DATA.fieldOf(javaType, field)?.index;
        expect(babyAt).toBeTypeOf('number');
        let entityId: number | undefined;
        const values: unknown[] = [];
        onJavaPacket(java, AddEntity, ({ type, entityId: id }) => {
            if (type === ENTITY_TYPES.idOf(javaType)) entityId = id;
        });
        onJavaPacket(java, SetEntityData, (payload) => {
            if (payload.entityId !== entityId) return;
            for (const entry of payload.entries)
                if (entry.index === babyAt && entry.serializer === JavaEntityDataSerializer.Boolean)
                    values.push(entry.value);
        });

        const pose = java.getPose()!;
        const at = { x: Math.floor(pose.x) + east + 0.5, y: Math.floor(pose.y), z: Math.floor(pose.z) + 0.5 };
        expect((await loopback.command(`summon ${bedrockType} ${at.x} ${at.y} ${at.z}`)).ran).toBe(true);
        await loopback.untilJava(() => entityId !== undefined, `the ${javaType} never reached the Java client`);
        expect((await loopback.command(`event entity @e[type=${bedrockType}] ${event}`)).ran).toBe(true);
        await loopback.untilJava(
            () => values.includes(true),
            `the Java client was never told the ${javaType} is a baby`
        );
        return values;
    };

    it('shows a zombie made a baby as a baby zombie', async () => {
        const values = await babyValuesAfter(
            'minecraft:zombie',
            'minecraft:zombie',
            'Zombie.DATA_BABY_ID',
            'minecraft:as_baby',
            3
        );
        expect(values.at(-1)).toBe(true);
    });

    it('shows a newborn pig as a piglet', async () => {
        const values = await babyValuesAfter(
            'minecraft:pig',
            'minecraft:pig',
            'AgeableMob.DATA_BABY_ID',
            'minecraft:entity_born',
            -3
        );
        expect(values.at(-1)).toBe(true);
    });
});
