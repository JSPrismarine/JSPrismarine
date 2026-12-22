import { syncBuiltinESMExports } from 'node:module';
import zlib from 'node:zlib';

import { LevelChunkWithLight } from '@jsprismarine/protocol/java/chunk/levelChunk';
import { ClientboundPluginMessage } from '@jsprismarine/protocol/java/packet/configuration';
import { encodeJavaPacket } from '@jsprismarine/protocol/java/packet/JavaPacket';
import { ClientboundKeepAlive, PlayDisconnect } from '@jsprismarine/protocol/java/packet/play';
import { NEWEST_JAVA_RELEASE } from '@jsprismarine/protocol/java/versions/javaReleases';
import { compressFrame } from '@jsprismarine/protocol/java/wire/compression';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { TcpTransportConnection } from '../../network/transport/TcpTransport';
import { stub } from '../../testing/stub.test.helper';
import Chunk from '../../world/chunk/Chunk';
import { JavaConnection } from './JavaConnection';
import { JavaChunkTranslator } from './javaChunk';

const THRESHOLD = 256;
const column = new JavaChunkTranslator().columnOf(new Chunk(0, 0));
const chunkFrame = compressFrame(encodeJavaPacket(NEWEST_JAVA_RELEASE, LevelChunkWithLight, column), THRESHOLD);
const pingFrame = (id: bigint): Buffer =>
    compressFrame(encodeJavaPacket(NEWEST_JAVA_RELEASE, ClientboundKeepAlive, { id }), THRESHOLD);

/** A compressed connection, and what its transport was handed: each frame, and `closed`. */
const connected = ({ open = true }: { open?: boolean } = {}) => {
    const wire: (Buffer | 'closed')[] = [];
    const connection = new JavaConnection(
        stub<TcpTransportConnection>({
            open,
            sendFrame: (frame: Buffer) => void wire.push(frame),
            close: async () => void wire.push('closed')
        }),
        { debug: () => {}, warn: () => {} }
    );
    connection.compression = THRESHOLD;
    return { connection, wire };
};

describe('JavaConnection', () => {
    const { deflateSync } = zlib;
    /** How many times anything deflated on the main thread. */
    let deflatedOnMain = 0;
    beforeEach(() => {
        deflatedOnMain = 0;
        zlib.deflateSync = (...args) => {
            deflatedOnMain += 1;
            return deflateSync(...args);
        };
        syncBuiltinESMExports();
    });
    afterEach(() => {
        zlib.deflateSync = deflateSync;
        syncBuiltinESMExports();
    });

    it('deflates no chunk on the main thread, and keeps what is sent around the chunks in order', async () => {
        const { connection, wire } = connected();

        connection.send(ClientboundKeepAlive, { id: 1n });
        connection.send(LevelChunkWithLight, column);
        connection.send(ClientboundKeepAlive, { id: 2n });
        connection.send(LevelChunkWithLight, column);
        connection.send(ClientboundKeepAlive, { id: 3n });

        // Only what came before the first chunk left at once.
        expect(wire).toEqual([pingFrame(1n)]);
        await connection.close();

        expect(deflatedOnMain).toBe(0);
        expect(wire).toEqual([pingFrame(1n), chunkFrame, pingFrame(2n), chunkFrame, pingFrame(3n), 'closed']);
    });

    it('deflates a small packet at once, and one above the size a Bedrock batch does on the pool', async () => {
        const { connection, wire } = connected();

        connection.send(ClientboundPluginMessage, { channel: 'test:small', data: Buffer.alloc(1_000) });
        expect([deflatedOnMain, wire.length]).toEqual([1, 1]);
        connection.send(ClientboundPluginMessage, { channel: 'test:large', data: Buffer.alloc(100_000) });
        await connection.close();

        expect(deflatedOnMain).toBe(1);
        expect(wire).toHaveLength(3);
    });

    it('sends a goodbye behind a chunk still deflating before it hangs up', async () => {
        const { connection, wire } = connected();
        const reason = { translate: 'disconnect.timeout' };

        connection.send(LevelChunkWithLight, column);
        connection.send(PlayDisconnect, { reason });
        await connection.close();

        const goodbye = encodeJavaPacket(NEWEST_JAVA_RELEASE, PlayDisconnect, { reason });
        expect(wire).toEqual([chunkFrame, compressFrame(goodbye, THRESHOLD), 'closed']);
    });

    it('settles a send once its frame has left, and returns nothing for one that left at once', async () => {
        const { connection, wire } = connected();

        expect(connection.send(ClientboundKeepAlive, { id: 1n })).toBeUndefined();
        const chunk = connection.send(LevelChunkWithLight, column);
        const ping = connection.send(ClientboundKeepAlive, { id: 2n });
        expect(wire).toHaveLength(1);

        await chunk;
        expect(wire[1]).toEqual(chunkFrame);
        await ping;
        expect(wire[2]).toEqual(pingFrame(2n));
    });

    it('drops the chunks that wait once the socket closed, before the disconnect is delivered', async () => {
        const { connection, wire } = connected({ open: false });

        connection.send(LevelChunkWithLight, column);
        expect(connection.closed).toBe(false);
        await connection.close();

        expect(wire).toEqual(['closed']);
    });
});
