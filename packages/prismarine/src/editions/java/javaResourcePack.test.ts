import { JavaResourcePackAction } from '@jsprismarine/protocol/java/packet/configuration';
import type { JavaPacketDefinition, JavaPayload } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { describe, expect, it } from 'vitest';

import type { JavaResourcePack } from '../../resourcePacks/JavaResourcePacks';
import { stub } from '../../testing/stub.test.helper';
import type { JavaConnection } from './JavaConnection';
import type { JavaContext, JavaServices } from './handler/JavaPacketHandler';
import type { JavaResourcePackOffer } from './javaResourcePack';
import { offerResourcePackOrFinish, RESOURCE_PACK_HANDLERS, updateResourcePack } from './javaResourcePack';

const packOf = (name: string): JavaResourcePack => ({
    id: `00000000-0000-4000-8000-00000000000${name}`,
    key: name.repeat(64),
    slot: `addon:${name}`,
    sha1: name.repeat(40),
    bytes: new Uint8Array()
});

const a = packOf('a');
const b = packOf('b');
const c = packOf('c');
const d = packOf('d');

/**
 * A connection that records what it is sent, an offer of whatever packs the test sets, and a client
 * that answers through the server's own handlers.
 */
const harness = (required = false) => {
    const sent: string[] = [];
    let closed = false;
    const connection = stub<JavaConnection>({
        transport: stub<JavaConnection['transport']>({ id: 1 }),
        send: <D extends JavaPacketDefinition>(packet: D, payload: JavaPayload<D>) => {
            // The pack packets name the pack by `id`; read back as JSON, which needs no cast.
            const { id }: { id?: string | null } = JSON.parse(JSON.stringify(payload));
            const kind = packet.name.startsWith('Add')
                ? 'push'
                : packet.name.startsWith('Remove')
                  ? 'pop'
                  : packet.name === 'Finish Configuration'
                    ? 'finish'
                    : 'disconnect';
            sent.push(id === undefined ? kind : `${kind} ${id}`);
        },
        close: async () => {
            closed = true;
        }
    });
    let current: readonly JavaResourcePack[] = [];
    const offer: JavaResourcePackOffer = {
        current: async () => current,
        urlOf: (pack) => `http://localhost/${pack.sha1}.zip`,
        required: () => required
    };
    const context: JavaContext = {
        connection,
        services: stub<JavaServices>({
            options: stub<JavaServices['options']>({
                resourcePacks: offer,
                log: stub<JavaServices['options']['log']>({ debug: () => {}, warn: () => {} })
            })
        })
    };
    const answer = async (phase: 'configuration' | 'play', pack: JavaResourcePack, action: JavaResourcePackAction) => {
        const handler = RESOURCE_PACK_HANDLERS.find(({ packet }) => packet.phase === phase)!;
        await handler.handle({ id: pack.id, action }, context);
    };
    return {
        sent,
        connection,
        closed: () => closed,
        offer: (packs: readonly JavaResourcePack[]) => {
            current = packs;
        },
        configure: () => offerResourcePackOrFinish(context),
        update: async (packs: readonly JavaResourcePack[]) => {
            current = packs;
            await updateResourcePack(connection, offer);
        },
        load: (phase: 'configuration' | 'play', ...packs: JavaResourcePack[]) =>
            Promise.all(packs.map((pack) => answer(phase, pack, JavaResourcePackAction.SuccessfullyLoaded))),
        decline: (pack: JavaResourcePack) => answer('configuration', pack, JavaResourcePackAction.Declined)
    };
};

describe('the Java resource pack exchange in configuration', () => {
    it('pushes every pack in order, and finishes once the last is answered', async () => {
        const client = harness();
        client.offer([a, b]);

        await client.configure();
        await client.load('configuration', b);
        expect(client.sent).toEqual([`push ${a.id}`, `push ${b.id}`]);
        await client.load('configuration', a);
        expect(client.sent).toEqual([`push ${a.id}`, `push ${b.id}`, 'finish']);
    });

    it('finishes at once with no packs to push', async () => {
        const client = harness();
        await client.configure();
        expect(client.sent).toEqual(['finish']);
    });

    it('turns away a client that declines one pack the server requires', async () => {
        const client = harness(true);
        client.offer([a, b]);

        await client.configure();
        await client.load('configuration', a);
        await client.decline(b);
        expect(client.sent).toEqual([`push ${a.id}`, `push ${b.id}`, 'disconnect']);
        expect(client.closed()).toBe(true);
    });
});

describe('updateResourcePack', () => {
    /** A client in play that loaded `packs`. */
    const playing = async (...packs: JavaResourcePack[]) => {
        const client = harness();
        client.offer(packs);
        await client.configure();
        await client.load('configuration', ...packs);
        client.sent.length = 0;
        return client;
    };

    it('pushes a changed pack and those above it again, and pops the old one once they load', async () => {
        const client = await playing(a, b, c);

        // b changed into d: a stays, d and the c above it go again, in order.
        await client.update([a, d, c]);
        expect(client.sent).toEqual([`push ${d.id}`, `push ${c.id}`]);
        await client.load('play', d);
        expect(client.sent).toEqual([`push ${d.id}`, `push ${c.id}`]);
        await client.load('play', c);
        expect(client.sent).toEqual([`push ${d.id}`, `push ${c.id}`, `pop ${b.id}`]);
    });

    it('pops the packs the server no longer has, and pushes nothing for the ones it kept', async () => {
        const client = await playing(a, b);

        await client.update([a]);
        await client.update([]);
        expect(client.sent).toEqual([`pop ${b.id}`, `pop ${a.id}`]);
    });

    it('removes a pack still downloading when the server moves on, or back to what the client has', async () => {
        const client = await playing(a);

        await client.update([b]);
        await client.update([c]);
        await client.update([a]);
        expect(client.sent).toEqual([`push ${b.id}`, `pop ${b.id}`, `push ${c.id}`, `pop ${c.id}`, `push ${a.id}`]);
        await client.load('play', a);
        expect(client.connection.resourcePack?.loaded).toEqual(new Map([[a.id, a]]));
    });
});
