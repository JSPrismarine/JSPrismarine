import { readFileSync } from 'node:fs';

import { NetworkBinaryStream } from '@jsprismarine/protocol';
import SyncWorldClocksPacket, {
    SyncWorldClocksDataType
} from '@jsprismarine/protocol/bedrock/packet/SyncWorldClocksPacket';
import { describe, expect, it } from 'vitest';
import { OVERWORLD_CLOCK_ID } from './worldClock';

const fixtureRoot = new URL('../../../../bedrock-data/src/jsp/', import.meta.url);

describe.each([2193, 2225, 2259])('the overworld clock at protocol %i', (protocol) => {
    it("is the clock Bedrock Dedicated Server's first sync on a join names", () => {
        const stream = new NetworkBinaryStream();
        stream.writeUnsignedVarInt(new SyncWorldClocksPacket().id);
        stream.write(readFileSync(new URL(`v${protocol}/wire/0x158.bin`, fixtureRoot)));
        const { data } = new SyncWorldClocksPacket().deserialize(new NetworkBinaryStream(stream.getBuffer()), {
            protocolVersion: protocol
        });

        if (data.type !== SyncWorldClocksDataType.SyncState) throw new Error('expected a SyncState');
        expect(data.clocks.map((clock) => clock.clockId)).toEqual([OVERWORLD_CLOCK_ID]);
    });
});
