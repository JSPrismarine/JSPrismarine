import { describe, expect, it } from 'vitest';

import NetworkBinaryStream from './NetworkBinaryStream';
import NetworkPacket, { readPacketHeader, withSubClientIds } from './NetworkPacket';
import { BatchCodec } from './bedrock/BatchCodec';
import type { ProtocolPacketClass } from './bedrock/ProtocolCodec';
import { isProtocolPacketClass } from './bedrock/ProtocolCodec';
import * as Packets from './bedrock/packet';

class PayloadPacket extends NetworkPacket<number> {
    public getName(): string {
        return 'PayloadPacket';
    }

    public constructor(value: number) {
        super(value);
        this.setNetId(0x21);
    }

    protected serializePayload(stream: NetworkBinaryStream, value: number): void {
        stream.writeUnsignedVarInt(value);
    }

    protected deserializePayload(stream: NetworkBinaryStream): number {
        return stream.readUnsignedVarInt();
    }
}

describe('NetworkPacket transient encoding', () => {
    it('keeps cached bytes stable while transient views are assembled into a batch', () => {
        const packet = new PayloadPacket(42);
        packet.encode();
        const cached = packet.getBuffer();
        const cachedBytes = Buffer.from(cached);

        const transient = packet.encodeTransient();
        const second = new PayloadPacket(99).encodeTransient();
        const batch = BatchCodec.uncompressed().encode([transient, second]);

        expect(transient).toStrictEqual(cachedBytes);
        expect(packet.getBuffer()).toBe(cached);
        expect(packet.getBuffer()).toStrictEqual(cachedBytes);
        const [firstDecoded, secondDecoded] = BatchCodec.uncompressed().decode(batch);
        expect(firstDecoded).toStrictEqual(cachedBytes);
        expect(secondDecoded).toStrictEqual(Buffer.from([0x21, 0x63]));
        const decodedPacket = new PayloadPacket(0);
        const decodedStream = new NetworkBinaryStream(firstDecoded);
        expect(decodedPacket.deserialize(decodedStream)).toBe(42);
        expect(decodedStream.feof()).toBe(true);

        packet.encode();
        expect(transient).toStrictEqual(cachedBytes);
        expect(batch).toStrictEqual(BatchCodec.uncompressed().encode([cachedBytes, Buffer.from([0x21, 0x63])]));
    });
});

describe('NetworkPacket names', () => {
    const packetClasses: [string, ProtocolPacketClass][] = Object.entries(Packets).flatMap(
        ([name, value]: [string, unknown]): [string, ProtocolPacketClass][] =>
            isProtocolPacketClass(value) ? [[name, value]] : []
    );

    it.each(packetClasses)('%s returns the name the packet module exports it under', (name, Packet) => {
        // A codec looks a class's wire id up by its export name, and a packet looks its own id
        // up by `getName()`, so the two must agree.
        expect(new Packet().getName()).toBe(name);
    });
});

describe('readPacketHeader', () => {
    it('reads the id and both sub-client ids a packet wrote', () => {
        const packet = new PayloadPacket(7);
        packet.senderSubClientId = 2;
        packet.targetSubClientId = 3;

        expect(readPacketHeader(packet.encodeTransient())).toEqual({
            id: 0x21,
            senderSubClientId: 2,
            targetSubClientId: 3
        });
    });
});

describe('withSubClientIds', () => {
    it('gives an encoded packet the sub-client ids a packet with them would have written', () => {
        const plain = Buffer.from(new PayloadPacket(300).encodeTransient());
        const stamped = new PayloadPacket(300);
        stamped.senderSubClientId = 1;

        const restamped = withSubClientIds(plain, { senderSubClientId: 1, targetSubClientId: 0 });

        // The one-byte header grows to two, and the body follows it unchanged.
        expect(restamped).toStrictEqual(Buffer.from(stamped.encodeTransient()));
        expect(restamped.byteLength).toBe(plain.byteLength + 1);
        const decoded = new PayloadPacket(0);
        decoded.setReadBuffer(restamped);
        decoded.decode();
        expect(decoded.getPacketData()).toBe(300);
        expect(decoded.senderSubClientId).toBe(1);
    });

    it('clears sub-client ids and leaves a header that already matches alone', () => {
        const stamped = new PayloadPacket(5);
        stamped.senderSubClientId = 3;
        const bytes = Buffer.from(stamped.encodeTransient());
        const cleared = withSubClientIds(bytes, { senderSubClientId: 0, targetSubClientId: 0 });

        expect(cleared).toStrictEqual(Buffer.from(new PayloadPacket(5).encodeTransient()));
        expect(withSubClientIds(cleared, { senderSubClientId: 0, targetSubClientId: 0 })).toBe(cleared);
    });
});
