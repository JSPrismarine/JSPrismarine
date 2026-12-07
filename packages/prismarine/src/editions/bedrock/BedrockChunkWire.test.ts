import ClientCacheBlobStatusPacket from '@jsprismarine/protocol/bedrock/packet/ClientCacheBlobStatusPacket';
import SubChunkPacket from '@jsprismarine/protocol/bedrock/packet/SubChunkPacket';
import SubChunkRequestPacket from '@jsprismarine/protocol/bedrock/packet/SubChunkRequestPacket';
import type NetworkPacket from '@jsprismarine/protocol/NetworkPacket';
import { describe, expect, it } from 'vitest';

import type ClientConnection from '../../network/ClientConnection';
import { BedrockChunkWire } from './BedrockChunkWire';

/** A connection that records which send path each packet took. */
const recordingConnection = () => {
    const asyncSends: NetworkPacket<unknown>[] = [];
    const queuedSends: NetworkPacket<unknown>[] = [];
    const connection: Pick<ClientConnection, 'sendPacketsAsync' | 'sendDataPacket'> = {
        sendPacketsAsync: async (packets) => {
            asyncSends.push(...packets);
        },
        sendDataPacket: async (packet) => {
            queuedSends.push(packet);
        }
    };
    // The wire only sends on this path; the rest of ClientConnection is never reached.
    return { connection: connection as ClientConnection, asyncSends, queuedSends };
};

describe('BedrockChunkWire', () => {
    it('answers a sub chunk request on the asynchronous send path', async () => {
        const { connection, asyncSends, queuedSends } = recordingConnection();
        const wire = new BedrockChunkWire(connection, {
            world: () => undefined,
            holds: () => false,
            name: 'Steve',
            debug: () => {},
            compressionLevel: () => 7
        });
        const request = new SubChunkRequestPacket();
        request.dimensionType = 0;
        request.centerPos = { x: 0, y: 0, z: 0 };
        request.offsets = [{ x: 0, y: 0, z: 0 }];

        await expect(wire.answerSubChunkRequest(request)).resolves.toBe(1);

        expect(queuedSends).toEqual([]);
        expect(asyncSends).toHaveLength(1);
        expect(asyncSends[0]).toBeInstanceOf(SubChunkPacket);
    });

    it('answers a blob status on the asynchronous send path', async () => {
        const { connection, asyncSends, queuedSends } = recordingConnection();
        const wire = new BedrockChunkWire(connection, {
            world: () => undefined,
            holds: () => false,
            name: 'Steve',
            debug: () => {},
            compressionLevel: () => 7
        });
        wire.setClientCacheEnabled(true);

        await wire.answerBlobStatus(new ClientCacheBlobStatusPacket());

        expect(queuedSends).toEqual([]);
        expect(asyncSends.map((packet) => packet.getName())).toEqual(['ClientCacheMissResponsePacket']);
    });
});
