import { ActorFlags } from '@jsprismarine/minecraft/ActorFlags';
import AddActorPacket from '@jsprismarine/protocol/bedrock/packet/AddActorPacket';
import MoveActorAbsolutePacket from '@jsprismarine/protocol/bedrock/packet/MoveActorAbsolutePacket';
import RemoveActorPacket from '@jsprismarine/protocol/bedrock/packet/RemoveActorPacket';
import { describe, expect, it } from 'vitest';

import { entityIds } from '../../../entity/entityIds';
import { ClientOnlyActors, FOLLOW_DISTANCE } from './clientOnlyActors';

/** Client-only actors over a connection that records what it is sent, with ids from 100 up. */
const actors = () => {
    const sent: unknown[] = [];
    let next = 100n;
    const shown = new ClientOnlyActors(
        {
            sendDataPacket: async (packet) => {
                sent.push(packet);
            }
        },
        () => next++
    );
    return { shown, sent };
};

describe('ClientOnlyActors', () => {
    it('shows a marker the player cannot see, hit or bump into, then what its owner sends on top', async () => {
        const { shown, sent } = actors();
        const onTop: bigint[] = [];

        const { id, sent: done } = shown.add('marker', async (actor) => {
            onTop.push(actor);
            sent.push('owner');
        });
        await done;

        expect(id).toBe(100n);
        expect(onTop).toEqual([100n]);
        const [add, owner] = sent;
        expect(owner).toBe('owner');
        if (!(add instanceof AddActorPacket)) throw new TypeError('expected AddActorPacket');
        expect(add.runtimeEntityId).toBe(100n);
        expect(add.metadata.getGenericFlag(ActorFlags.INVISIBLE)).toBe(true);
        expect(add.metadata.getGenericFlag(ActorFlags.SILENT)).toBe(true);
        expect(add.metadata.collidable).toBe(false);
        expect(add.metadata.affectedByGravity).toBe(false);
        expect(add.metadata.getScale()).toBe(0);
        expect(shown.has(100n)).toBe(true);
    });

    it("draws its ids from the pool the world's entities draw from, so no entity shares one", () => {
        const shown = new ClientOnlyActors({ sendDataPacket: async () => {} });

        const before = entityIds.next();
        const { id } = shown.add('marker');
        const after = entityIds.next();

        expect(id).toBe(BigInt(before + 1));
        expect(after).toBe(before + 2);
    });

    it('removes an actor it showed once, and leaves alone an id it never showed', async () => {
        const { shown, sent } = actors();
        const { id } = shown.add('marker');
        sent.length = 0;

        await shown.remove(id);
        await shown.remove(id);
        await shown.remove(7n);

        expect(sent).toHaveLength(1);
        expect(sent[0]).toBeInstanceOf(RemoveActorPacket);
        expect(sent[0]).toMatchObject({ uniqueEntityId: id });
        expect(shown.has(id)).toBe(false);
    });

    it('places a new actor where the player is', async () => {
        const { shown, sent } = actors();
        await shown.follow({ x: 10, y: 64, z: -3 });

        shown.add('marker');

        expect(sent[0]).toMatchObject({ position: { x: 10, y: 64, z: -3 } });
    });

    it('moves the actors to the player only once it has gone far enough from them', async () => {
        const { shown, sent } = actors();
        await shown.follow({ x: 0, y: 64, z: 0 });
        shown.add('marker');
        shown.add('marker');
        sent.length = 0;

        await shown.follow({ x: FOLLOW_DISTANCE - 1, y: 64, z: 0 });
        expect(sent).toEqual([]);

        await shown.follow({ x: FOLLOW_DISTANCE, y: 64, z: 0 });
        const moves = sent.filter((packet) => packet instanceof MoveActorAbsolutePacket);
        expect(moves.map((move) => move.runtimeEntityId)).toEqual([100n, 101n]);
        for (const move of moves) expect(move.position).toMatchObject({ x: FOLLOW_DISTANCE, y: 64, z: 0 });

        // The actors now stand at the new point, so the distance counts from there.
        sent.length = 0;
        await shown.follow({ x: FOLLOW_DISTANCE + 1, y: 64, z: 0 });
        expect(sent).toEqual([]);
    });

    it('moves actors shown before the player had a position on its first one', async () => {
        const { shown, sent } = actors();
        shown.add('marker');
        sent.length = 0;

        await shown.follow({ x: 1, y: 64, z: 1 });

        expect(sent).toHaveLength(1);
        expect(sent[0]).toBeInstanceOf(MoveActorAbsolutePacket);
    });

    it('shows every actor again where the player arrives, each with what its owner sends on top', async () => {
        const { shown, sent } = actors();
        const onTop: bigint[] = [];
        shown.add('marker', async (actor) => void onTop.push(actor));
        const { id: removed } = shown.add('marker');
        await shown.remove(removed);
        sent.length = 0;
        onTop.length = 0;

        await shown.showAgain({ x: 5, y: 70, z: 5 });

        expect(sent).toHaveLength(1);
        expect(sent[0]).toBeInstanceOf(AddActorPacket);
        expect(sent[0]).toMatchObject({ runtimeEntityId: 100n, position: { x: 5, y: 70, z: 5 } });
        expect(onTop).toEqual([100n]);
    });
});
