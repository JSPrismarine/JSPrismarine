/**
 * `SubChunkRequestPacket`: a batch of sub chunks the client wants, relative to a center.
 *
 * The payload is the dimension type, the list of three-byte offsets, then the center position, in
 * the order on Mojang's packet page and in gophertunnel: the offsets come before the center.
 * @see https://mojang.github.io/bedrock-protocol-docs/1.26.60/packets/sub-chunk-request-packet/
 */
import { definePacket } from '../../../wire/define';
import * as t from '../../../wire/fieldTypes';
import { ProtocolWireErrors } from '@jsprismarine/errors/protocol/wire';

import type { PayloadOf, ValueOf } from '../../../wire/define';

/**
 * The most offsets one request may hold: the sub chunks of every column a client at Bedrock's
 * largest render distance, 96 chunks, can see, at the overworld's 24 sub chunks a column. The
 * protocol sets no cap of its own; CloudburstMC/Protocol's `SubChunkRequestSerializer_v486` reads
 * the list with this one.
 */
export const MAX_SUB_CHUNK_OFFSETS = Math.floor(0.785 * 96 * 96 * 24);

/** One `SubChunkPosOffset`: three int8 offsets from the center, in sub chunks. */
const offset = t.record({
    /** Signed X offset from the center, in sub chunks. */
    x: t.int8,
    /** Signed Y offset from the center, in sub chunks. */
    y: t.int8,
    /** Signed Z offset from the center, in sub chunks. */
    z: t.int8
});

/**
 * `SubChunk Position Offset List`: a varint count, then that many offsets. Reading refuses a count
 * above {@link MAX_SUB_CHUNK_OFFSETS}, since the server answers each offset with an entry of its own.
 */
const offsets = t.custom<ValueOf<typeof offset>[]>(
    'list<SubChunkPosOffset>',
    (stream, value) => {
        stream.writeUnsignedVarInt(value.length);
        for (const entry of value) offset.write(stream, entry);
    },
    (stream) => {
        const count = stream.readUnsignedVarInt();
        if (count > MAX_SUB_CHUNK_OFFSETS) {
            throw new ProtocolWireErrors.TooManySubChunkOffsets({ count, maxOffsets: MAX_SUB_CHUNK_OFFSETS });
        }
        return Array.from({ length: count }, () => offset.read(stream));
    }
);

/** The fields sent when a client asks for sub chunks around a center. */
export const subChunkRequestPacket = definePacket('SubChunkRequestPacket', {
    /** `Dimension Type`: 0 for the overworld, 1 for the nether, 2 for the end, as a ZigZag varint32. */
    dimensionType: t.varint32,
    /** `SubChunk Position Offset List`: requested offsets from the center, at most {@link MAX_SUB_CHUNK_OFFSETS}. */
    offsets,
    /** `Center Pos`: the request center in sub chunk units, as three int32 LE values. */
    centerPos: t.record({
        /** X coordinate of the request center. */
        x: t.li32,
        /** Y coordinate of the request center. */
        y: t.li32,
        /** Z coordinate of the request center. */
        z: t.li32
    })
});

/** Payload carried by `SubChunkRequestPacket`. */
export type SubChunkRequestPayload = PayloadOf<typeof subChunkRequestPacket>;
