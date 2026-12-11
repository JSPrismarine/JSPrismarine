// @module-tag integration

/**
 * What a Java Edition client is shown of a teleport that faces something and of a lead: `Look At`
 * turns its player to face a point or an entity, and `Link Entities` ties a lead to a mob as it
 * changes holders and as a client that has just joined starts seeing it.
 *
 * The leads need the Bedrock pack's leashable pig, so those tests are tagged `real-data`.
 */
import { AddEntity, JavaEntityAnchor, PlayerLookAt, SetEntityLink } from '@jsprismarine/protocol/java/packet/play';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { JavaClient } from '../java/JavaClient';
import type { LoopbackServer } from '../testing/loopbackServer.test-utils';
import { startLoopbackServer } from '../testing/loopbackServer.test-utils';

describe('a Java Edition client', () => {
    let loopback: LoopbackServer;
    let java: JavaClient;

    beforeAll(async () => {
        loopback = await startLoopbackServer({
            name: 'java-look-and-leash',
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

    /** What a packet the client waits for holds, ticking the stepped server until it comes. */
    const arrival = async <T>(packet: Promise<T>, what: string): Promise<T> => {
        let received: { readonly value: T } | undefined;
        void packet.then((value) => {
            received = { value };
        });
        await loopback.untilJava(() => received !== undefined, what);
        return received!.value;
    };

    /** The entity runtime of the world the players are in. */
    const runtime = () => loopback.server.getWorldManager().getEntryWorld().dataEntities().runtime;

    /** Alex's entity id, which a Java client names its own player by. */
    const alexId = (): number => {
        const alex = loopback.server
            .getSessionManager()
            .getSessions()
            .find((entry) => entry.getName() === 'Alex');
        if (alex === undefined) throw new Error('Alex should be on');
        return Number(alex.getPlayer().getRuntimeId());
    };

    it('is turned to face the point a teleport faces, from its feet', async () => {
        const look = java.next(PlayerLookAt);
        expect((await loopback.command('teleport Alex 0 -60 0 facing 4 -60 0')).ran).toBe(true);

        // Java centers the whole-number x and z of the point on its block.
        expect(await arrival(look, 'Alex was never turned to the point')).toEqual({
            fromAnchor: JavaEntityAnchor.Feet,
            x: 4.5,
            y: -60,
            z: 0.5,
            entity: null
        });
    });

    it("is turned to face an entity's eyes, which it aims at as it sees them", async () => {
        const look = java.next(PlayerLookAt);
        expect((await loopback.command('teleport Alex 0 -60 0 facing entity Alex eyes')).ran).toBe(true);

        expect((await arrival(look, 'Alex was never turned to the entity')).entity).toEqual({
            entityId: alexId(),
            toAnchor: JavaEntityAnchor.Eyes
        });
    });

    it(
        "sees a lead tied to a mob, and a client joining later sees it too, until the holder's gone",
        { tags: ['real-data'] },
        async () => {
            const pose = java.getPose()!;
            const at = { x: pose.x + 2, y: pose.y, z: pose.z };
            const shown = java.next(AddEntity);
            const pig = runtime().spawn('minecraft:pig', at);
            const post = runtime().spawn('minecraft:pig', { ...at, x: at.x + 1 });
            if (pig === undefined || post === undefined) throw new Error('the pigs should have spawned');
            await arrival(shown, 'Alex was never shown the pigs');

            const tied = java.next(SetEntityLink, ({ sourceId }) => sourceId === pig.id);
            expect(runtime().attachLead(post.id, pig.id)).toBe(true);
            expect(await arrival(tied, 'Alex never saw the lead tied')).toEqual({ sourceId: pig.id, destId: post.id });

            // A client that starts seeing a led mob is told who leads it.
            let paired: Promise<{ readonly sourceId: number; readonly destId: number }> | undefined;
            await loopback.joinJava('Bob', {
                beforeConnect: (bob) => {
                    paired = bob.next(SetEntityLink, ({ sourceId }) => sourceId === pig.id);
                }
            });
            expect(await arrival(paired!, 'Bob never saw the lead')).toEqual({ sourceId: pig.id, destId: post.id });

            // The holder going cuts the lead, which reads as the holder 0.
            const cut = java.next(SetEntityLink, ({ sourceId }) => sourceId === pig.id);
            runtime().remove(post.id, 'test');
            expect(await arrival(cut, 'Alex never saw the lead cut')).toEqual({ sourceId: pig.id, destId: 0 });
        }
    );
});
