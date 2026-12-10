// @module-tag integration

/**
 * A silent mob, and the sound a blow of Thorns makes: `/data` makes a pig silent, which a Bedrock
 * client is shown as the `SILENT` actor flag and a Java client as `Entity.DATA_SILENT`, and a blow
 * of the thorns damage type plays Java's thorns sound where the pig stands unless, from 26.4 on,
 * the pig is silent. The pig is the Bedrock pack's, so the file is tagged `real-data`.
 */
import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import SetActorDataPacket from '@jsprismarine/protocol/bedrock/packet/SetActorDataPacket';
import { JavaEntityDataSerializer, SetEntityData, Sound } from '@jsprismarine/protocol/java/packet/play';
import { ENTITY_DATA } from '@jsprismarine/protocol/java/versions/newest';
import { DEFAULT_JAVA_DATA_TARGET, readsSince } from '@jsprismarine/packs/javaDataTarget';
import { SINCE_SILENT_THORNS, THORNS_HIT_SOUND } from '@jsprismarine/prismarine/entity/data/EntityRuntime';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { DecodedPacket } from '../net/ClientPacketRegistry';
import type { LoopbackPlayer, LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';
import { onJavaPacket } from './scenarioSupport.test-utils';

/** The pig the scenario hits, by the selector the commands use. */
const PIG = '@e[type=minecraft:pig,limit=1]';

/** Ticks enough for the pig's grace period after a blow to run out, so the next blow is fresh. */
const PAST_GRACE = 20;

describe('a silent pig hurt by Thorns', { tags: ['real-data'] }, () => {
    let loopback: LoopbackServer;
    let steve: LoopbackPlayer;
    let alex: JavaClient;
    /** Whether the Bedrock client was ever shown an actor's `SILENT` flag set. */
    let bedrockShownSilent = false;
    /** Whether the Java client last saw the pig's silent field set, by entity id. */
    const javaSilent = new Map<number, boolean>();
    /** How many thorns sounds the Java client heard. */
    let thornsHeard = 0;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'silent-thorns',
            config: { 'java-enabled': true, 'java-port': 0 }
        });
        await loopback.command('gamerule doMobSpawning false');
        steve = await loopback.join('Steve');
        alex = await loopback.joinJava('Alex');

        const registry = steve.client.getRegistry();
        if (!registry.has(new SetActorDataPacket().getId())) registry.register(SetActorDataPacket);
        steve.client.on('packet', ({ packet }: DecodedPacket) => {
            if (packet instanceof SetActorDataPacket && packet.metadata.getGenericFlag(ActorFlags.SILENT))
                bedrockShownSilent = true;
        });
        const silentAt = ENTITY_DATA.fieldOf('minecraft:pig', 'Entity.DATA_SILENT')?.index;
        onJavaPacket(alex, SetEntityData, ({ entityId, entries }) => {
            for (const entry of entries)
                if (entry.index === silentAt && entry.serializer === JavaEntityDataSerializer.Boolean)
                    javaSilent.set(entityId, entry.value);
        });
        onJavaPacket(alex, Sound, ({ sound }) => {
            if (sound.id === THORNS_HIT_SOUND) thornsHeard += 1;
        });

        expect((await loopback.command('execute at Steve run summon minecraft:pig ~2 ~ ~')).ran).toBe(true);
    }, 120_000);

    afterAll(async () => {
        await loopback?.close();
    });

    const thorns = async (): Promise<void> => {
        await loopback.tick(PAST_GRACE);
        expect((await loopback.command(`damage ${PIG} 1 minecraft:thorns`)).ran).toBe(true);
    };

    it('plays the thorns sound for a pig that is not silent', async () => {
        await thorns();
        await loopback.untilJava(() => thornsHeard === 1, "Alex's client never heard the thorns sound");
    });

    it("shows a silent pig as silent to both editions' clients", async () => {
        expect((await loopback.command(`data merge entity ${PIG} {Silent: 1b}`)).ran).toBe(true);
        await loopback.until(() => bedrockShownSilent, "Steve's client was never shown the pig's SILENT flag");
        await loopback.untilJava(
            () => [...javaSilent.values()].includes(true),
            "Alex's client was never sent the pig's silent field"
        );
    });

    it('plays no thorns sound for a silent pig from 26.4 on', async () => {
        await thorns();
        // Making the pig loud again goes out after anything the blow sent, so once Alex's client
        // has it, any thorns sound the blow played has arrived too.
        expect((await loopback.command(`data merge entity ${PIG} {Silent: 0b}`)).ran).toBe(true);
        await loopback.untilJava(
            () => [...javaSilent.values()].includes(false),
            "Alex's client was never sent the pig's silent field cleared"
        );
        // The loopback server runs the default Java release.
        expect(thornsHeard).toBe(readsSince(DEFAULT_JAVA_DATA_TARGET.dataVersion, SINCE_SILENT_THORNS) ? 1 : 2);
    });
});
