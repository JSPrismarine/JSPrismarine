import { createHash } from 'node:crypto';

import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it } from 'vitest';

import { ChunkBiomes } from '../../chunk/ChunkBiomes';
import { VALID_BITS_PER_BLOCK, packIndices, packingWalks } from '../../chunk/paletteIndices';
import { Dimensions } from '../../DimensionType';
import { decodeData3D, encodeData3D } from './BiomeCodec';

/** A column with uniform sections, a two-biome section and one of five biomes in short runs. */
const mixedColumn = (): ChunkBiomes => {
    const biomes = new ChunkBiomes(Dimensions.Overworld);
    biomes.fillSection(2, 2);
    biomes.set(3, 40, 9, 21);
    for (let x = 0; x < 16; x++) {
        for (let z = 0; z < 16; z++) {
            for (let y = 64; y < 80; y++) biomes.set(x, y, z, [1, 2, 4, 21, 35][(x + z * 3 + (y >> 2)) % 5]!);
        }
    }
    return biomes;
};

const digest = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

describe('BiomeCodec', () => {
    it('keeps the Data3D bytes of a mixed column unchanged', () => {
        const biomes = mixedColumn();
        const heightmap = Uint16Array.from({ length: 256 }, (_, index) => index % 200);
        const encoded = encodeData3D({ heightmap, palettes: biomes.sectionsToEncode() }, Dimensions.Overworld);

        expect(digest(encoded)).toBe('a5b95db0a855496e58957c9d1c4bcf7266be382905623947389e482d6d060492');
        expect(encodeData3D({ heightmap, palettes: biomes.toSectionIds() }, Dimensions.Overworld)).toEqual(encoded);

        const decoded = decodeData3D(encoded, Dimensions.Overworld);
        expect(ChunkBiomes.fromSectionIds(decoded.palettes, Dimensions.Overworld).get(3, 40, 9)).toBe(21);
    });

    /** A `Data3D` record: an empty heightmap, then the given section bytes. */
    const record = (...sections: string[]): Buffer =>
        Buffer.concat([Buffer.alloc(512), Buffer.from(sections.join(''), 'hex')]);

    describe('a section of several biomes', () => {
        /** A section as some program saved it: the index of each block, at a width, into a palette. */
        const sectionBytes = (indices: ArrayLike<number>, bitsPerBlock: number, palette: readonly number[]): string => {
            const stream = new BinaryStream();
            stream.writeByte((bitsPerBlock << 1) | 1);
            stream.writeWordsLE(packIndices(indices, bitsPerBlock));
            stream.writeIntLE(palette.length);
            for (const biome of palette) stream.writeIntLE(biome);
            return stream.getBuffer().toString('hex');
        };
        const load = (section: string): ChunkBiomes =>
            ChunkBiomes.fromSectionIds(
                decodeData3D(record(section, 'ff'), Dimensions.Overworld).palettes,
                Dimensions.Overworld
            );

        it('reads the biomes of any packing, and holds them as this server packs them', () => {
            let state = 0x51ed27;
            const random = (below: number): number => {
                state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
                return Math.floor((state / 0x1_0000_0000) * below);
            };
            for (let round = 0; round < 60; round++) {
                const bitsPerBlock = VALID_BITS_PER_BLOCK[1 + random(8)]!;
                // Repeated and unused biomes, ids past 16 bits, and a palette in any order.
                const size = 1 + random(Math.min(1 << bitsPerBlock, 40));
                const palette = Array.from({ length: size }, () => random(12) + (random(20) === 0 ? 0x10000 : 0));
                const run = 1 + random(300);
                let index = 0;
                const indices = Array.from({ length: 4096 }, (_, block) =>
                    block % run === 0 ? (index = random(size)) : index
                );

                const read = load(sectionBytes(indices, bitsPerBlock, palette));

                const ids = Int32Array.from(indices, (paletteIndex) => palette[paletteIndex]!);
                const spelledOut = ChunkBiomes.fromSectionIds([ids, ids], Dimensions.Overworld);
                expect(read.sectionsToEncode()).toEqual(spelledOut.sectionsToEncode());
                expect(read.toSectionIds()).toEqual(spelledOut.toSectionIds());
            }
        });

        it('clears the bits of a word that belong to no block', () => {
            // At 3 bits a word holds ten blocks and two spare bits, and the last word six blocks.
            const indices = Array.from({ length: 4096 }, (_, block) => Math.min(4, block >> 8));
            const clean = Buffer.from(sectionBytes(indices, 3, [7, 6, 5, 4, 3]), 'hex');
            const dirty = Buffer.from(clean);
            for (let word = 0; word < 410; word++) dirty[1 + word * 4 + 3]! |= 0xc0;
            dirty[1 + 409 * 4 + 2]! |= 0xfc;

            expect(load(dirty.toString('hex')).sectionsToEncode()).toEqual(
                load(clean.toString('hex')).sectionsToEncode()
            );
        });

        it('counts the blocks of a section once, and packs none of it again to save and send it', () => {
            const saved = encodeData3D(
                { heightmap: new Uint16Array(256), palettes: mixedColumn().sectionsToEncode() },
                Dimensions.Overworld
            );
            packingWalks.count = 0;

            const read = ChunkBiomes.fromSectionIds(
                decodeData3D(saved, Dimensions.Overworld).palettes,
                Dimensions.Overworld
            );
            read.networkSerialize(new BinaryStream(), 24);
            const again = encodeData3D(
                { heightmap: new Uint16Array(256), palettes: read.sectionsToEncode() },
                Dimensions.Overworld
            );

            expect(again).toEqual(saved);
            const mixed = read.sectionsToEncode().filter((section) => typeof section !== 'number');
            expect(packingWalks.count).toBe(mixed.length);
        });

        it('names the first block whose index is past the palette', () => {
            const indices = Array.from({ length: 4096 }, (_, block) => (block === 77 ? 3 : block & 1));

            expect(() => load(sectionBytes(indices, 2, [1, 2]))).toThrow('Biome 77 refers to palette entry 3 of 2');
        });
    });

    describe('a section of one biome', () => {
        it('reads the header and the id the game writes, with no palette size between them', () => {
            // As Bedrock Dedicated Server 1.26.51 wrote it: deep dark (24), then the rest inherit.
            const decoded = decodeData3D(record('0118000000', '0101000000', 'ffff'), Dimensions.Overworld);

            expect(decoded.palettes.slice(0, 4)).toEqual([24, 1, 1, 1]);
        });

        it('writes the bytes the game writes', () => {
            const encoded = encodeData3D(
                { heightmap: new Uint16Array(256), palettes: [24, 1] },
                Dimensions.Overworld
            ).subarray(512, 522);

            expect(encoded.toString('hex')).toBe('0118000000' + '0101000000');
        });

        it('still reads a section this server wrote with a palette size before', () => {
            const decoded = decodeData3D(record('000100000018000000', '000100000001000000'), Dimensions.Overworld);

            expect(decoded.palettes.slice(0, 2)).toEqual([24, 1]);
        });
    });

    it('keeps the network bytes of a mixed column unchanged', () => {
        const stream = new BinaryStream();
        mixedColumn().networkSerialize(stream, 24);

        expect(digest(stream.getBuffer())).toBe('9addc8c151cc7f2cde503921235402105262824f4e678ecd4e65fb400792a42b');
    });
});
