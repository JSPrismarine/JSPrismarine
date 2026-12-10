import { biome_definitions_network } from '@jsprismarine/bedrock-data/v2193';
import { netIdFor } from '@jsprismarine/protocol/bedrock/wire/versions/v2193';
import { packetIds as packetIds2225 } from '@jsprismarine/protocol/bedrock/wire/versions/v2225';
import BinaryStream from '@jsprismarine/binaryutils';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

import { PacketIdentifier } from '../PacketIdentifier';
import { NetworkUtil } from '../../wire/networkUtil';
import BiomeDefinitionListPacket, { appendBiomeDefinitions } from './BiomeDefinitionListPacket';
import type { BiomeDefinitionEntry } from './BiomeDefinitionListPacket';
import { capture } from '../../testing/evidence.test.helper';

/**
 * Reads one `BiomeDefinitionData` the way the 2193 client does and returns the fields a test
 * can check. `tags` and `chunk gen data` sit behind a presence bool on the wire; vanilla sends
 * no chunk generation data, so a present one is reported rather than parsed.
 */
const readBiomeDefinition = (stream: BinaryStream) => {
    const id = stream.readUnsignedShortLE();
    const temperature = stream.readFloatLE();
    const downfall = stream.readFloatLE();
    const foliageSnow = stream.readFloatLE();
    const depth = stream.readFloatLE();
    const scale = stream.readFloatLE();
    const mapWaterColor = stream.readIntLE();
    const rain = stream.readBoolean();

    const tags: number[] = [];
    if (stream.readBoolean()) {
        const count = stream.readUnsignedVarInt();
        for (let i = 0; i < count; i++) tags.push(stream.readUnsignedShortLE());
    }

    const hasChunkGenData = stream.readBoolean();

    return { id, temperature, downfall, foliageSnow, depth, scale, mapWaterColor, rain, tags, hasChunkGenData };
};

/** The raw payload a real Bedrock Dedicated Server sent at `protocolVersion`, from `bedrock-data`. */
const captureAt = (protocolVersion: 2193 | 2225): Buffer => capture(protocolVersion, 0x7a);

describe('network', () => {
    describe('packet', () => {
        describe('BiomeDefinitionListPacket', () => {
            it('writes the packet id as a varuint followed by the payload bytes', () => {
                const pk = new BiomeDefinitionListPacket();
                pk.encode({ protocolVersion: 2193, biomeDefinitions: biome_definitions_network });

                const buffer = pk.getBuffer();

                // 122 = 0x7a, which fits in one LEB128 byte.
                expect([...buffer.subarray(0, 1)]).toEqual([0x7a]);
                expect(buffer.subarray(1).equals(biome_definitions_network)).toBe(true);
            });

            it('starts with a biome count the client can use, not an NBT tag', () => {
                // At 2193 the payload is a varuint32 count of biome definitions followed by the
                // shared string table, which replaced the single NBT compound of protocol 748. A
                // compound would start with 0x0a, and a client reading that as a count would
                // expect ten definitions and then run off the end.
                const stream = new BinaryStream(biome_definitions_network);

                expect(stream.readUnsignedVarInt()).toBe(89);
            });

            it('ships the biome map and the string list it indexes, and nothing after them', () => {
                const stream = new BinaryStream(biome_definitions_network);

                const biomeCount = stream.readUnsignedVarInt();
                const entries: { key: number; definition: ReturnType<typeof readBiomeDefinition> }[] = [];
                for (let i = 0; i < biomeCount; i++) {
                    const key = stream.readUnsignedShortLE();
                    entries.push({ key, definition: readBiomeDefinition(stream) });
                }

                const stringCount = stream.readUnsignedVarInt();
                const strings: string[] = [];
                for (let i = 0; i < stringCount; i++) strings.push(NetworkUtil.readString(stream));

                // Both fields parsed, and the payload ends exactly where the string list does.
                expect(stream.feof()).toBe(true);
                expect(entries).toHaveLength(89);
                expect(strings).toHaveLength(187);

                // Every map key and every tag is an index into the string list, and the keys
                // name biomes.
                for (const { key, definition } of entries) {
                    expect(key).toBeLessThan(stringCount);
                    expect(strings[key]).toMatch(/^minecraft:/);
                    for (const tag of definition.tags) expect(tag).toBeLessThan(stringCount);
                    // Vanilla leaves client-side chunk generation off, so no biome carries it.
                    expect(definition.hasChunkGenData).toBe(false);
                }

                // Spot-check the first entry against the bytes a BDS 1.26.51.1 sent.
                expect(entries[0]).toMatchObject({
                    key: strings.indexOf('minecraft:ocean'),
                    definition: {
                        id: 0xffff,
                        temperature: expect.closeTo(0.5),
                        downfall: expect.closeTo(0.5),
                        foliageSnow: 0,
                        depth: expect.closeTo(-1),
                        scale: expect.closeTo(0.1),
                        rain: true,
                        hasChunkGenData: false
                    }
                });
                expect(entries[0]?.definition.tags.map((tag) => strings[tag])).toEqual([
                    'monster',
                    'ocean',
                    'overworld',
                    'fast_fishing',
                    'high_seas'
                ]);
            });

            it.each([2193, 2225] as const)(
                'round-trips the BDS 1.26.x capture at protocol %i and parses it as the spec lays it out',
                (protocolVersion) => {
                    // The 1.26.60 page marks `tags` and `chunk gen data` optional; the 1.26.50 page
                    // prints no marker, but the same bytes carry a presence bool at both versions.
                    const captured = captureAt(protocolVersion);

                    const decoded = new BiomeDefinitionListPacket();
                    decoded.setReadBuffer(Buffer.concat([Buffer.from([0x7a]), captured]));
                    decoded.decode({ protocolVersion });
                    expect(decoded.definitions?.equals(captured)).toBe(true);

                    const encoded = new BiomeDefinitionListPacket();
                    encoded.definitions = captured;
                    encoded.encode({ protocolVersion });
                    expect(encoded.getBuffer().subarray(1).equals(captured)).toBe(true);

                    const stream = new BinaryStream(captured);
                    const biomeCount = stream.readUnsignedVarInt();
                    for (let i = 0; i < biomeCount; i++) {
                        stream.readUnsignedShortLE();
                        readBiomeDefinition(stream);
                    }
                    const stringCount = stream.readUnsignedVarInt();
                    for (let i = 0; i < stringCount; i++) NetworkUtil.readString(stream);
                    expect(stream.feof()).toBe(true);
                }
            );

            it('reads a hand-built buffer to its end', () => {
                const pk = new BiomeDefinitionListPacket();
                pk.setReadBuffer(Buffer.from([0x7a, 0x00, 0x00]));
                pk.decode();

                expect(pk.definitions).toEqual(Buffer.from([0x00, 0x00]));
                expect(pk.feof()).toBe(true);
            });

            it('uses the network id the client expects', () => {
                expect(netIdFor('BiomeDefinitionListPacket')).toBe(PacketIdentifier.BIOME_DEFINITION_LIST);
                expect(netIdFor('BiomeDefinitionListPacket')).toBe(0x7a);
                expect(packetIds2225.BiomeDefinitionListPacket).toBe(0x7a);
            });
        });
    });
});

/**
 * What BDS 1.26.60.6 sent a joining client with a behavior pack holding two biomes:
 * `jsp:meadow`, with `minecraft:climate` at 0.6 and 0.5 and the tags `jsp` and `meadow`, and
 * `jsp:bare`, with no components. The payload, without the packet id.
 */
const PACK_BIOMES_CAPTURE = fs.readFileSync(
    new URL('./__fixtures__/biome-definitions-pack-biomes-bds-1.26.60.6.bin', import.meta.url)
);

/** What BDS gives a pack biome for each field its components leave out. */
const PACK_BIOME_DEFAULTS = {
    temperature: 0.5,
    downfall: 0.5,
    foliageSnow: 0,
    depth: 0.1,
    scale: 0.2,
    mapWaterColor: -1503610881,
    rain: true,
    tags: []
} as const;

describe('appendBiomeDefinitions', () => {
    it("adds a pack's biomes to the vanilla list as BDS does, byte for byte", () => {
        const entries: BiomeDefinitionEntry[] = [
            { ...PACK_BIOME_DEFAULTS, name: 'jsp:meadow', id: 30000, temperature: 0.6, tags: ['jsp', 'meadow'] },
            { ...PACK_BIOME_DEFAULTS, name: 'jsp:bare', id: 30001 }
        ];

        expect(appendBiomeDefinitions(captureAt(2225), entries).equals(PACK_BIOMES_CAPTURE)).toBe(true);
    });

    it('writes the payload it read back unchanged when there is nothing to add', () => {
        expect(appendBiomeDefinitions(captureAt(2225), []).equals(captureAt(2225))).toBe(true);
    });
});
