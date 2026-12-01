import { SyncWorldClocksDataType } from '@jsprismarine/protocol/bedrock/packet/SyncWorldClocksPacket';
import type { SyncWorldClocks } from '@jsprismarine/protocol/bedrock/packet/SyncWorldClocksPacket';

const FNV_64_OFFSET = 0xcbf29ce484222325n;
const FNV_64_PRIME = 0x100000001b3n;

/** The 64-bit FNV-1 hash of a string's UTF-8 bytes: multiply, then xor each byte. */
const fnv164 = (text: string): bigint => {
    let hash = FNV_64_OFFSET;
    for (const byte of Buffer.from(text, 'utf8')) hash = BigInt.asUintN(64, hash * FNV_64_PRIME) ^ BigInt(byte);
    return hash;
};

/**
 * The id of the clock that keeps the day-night cycle. A Bedrock server names a world clock by the
 * FNV-1 hash of its name, and the day-night cycle is `minecraft:overworld`'s.
 *
 * @bdsSee sleep-through-night
 */
export const OVERWORLD_CLOCK_ID = fnv164('minecraft:overworld');

/**
 * The `SyncWorldClocks` that sets a client's day-night clock: one `SyncState` entry for the
 * overworld clock. A Bedrock server keeps a client's time with this, both when the time jumps and
 * on its periodic resync, and never sends `SetTime`.
 *
 * @param time - The time of day in ticks, not wrapped to a day.
 * @param advancing - Whether the time of day moves on; a held clock is sent paused.
 * @bdsSee sleep-through-night
 */
export const worldClockSyncOf = (time: number, advancing: boolean): SyncWorldClocks => ({
    data: {
        type: SyncWorldClocksDataType.SyncState,
        clocks: [{ clockId: OVERWORLD_CLOCK_ID, time, isPaused: !advancing }]
    }
});
