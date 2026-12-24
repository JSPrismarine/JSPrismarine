import { createHash } from 'node:crypto';

import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import BlockStorage from '../../chunk/BlockStorage';
import { VALID_BITS_PER_BLOCK, packIndices, packingWalks } from '../../chunk/paletteIndices';
import { decodePersistentStorage, encodePersistentStorage } from './PersistentBlockStorage';
import { encodePaletteEntry } from './PersistentPalette';

const runtimeIds = (names: readonly string[]): number[] => names.map((name) => BlockRuntimeIds.getByName(name));

const persistentBytes = (storage: BlockStorage): Buffer => {
    const stream = new BinaryStream();
    encodePersistentStorage(storage, stream);
    return stream.getBuffer();
};

const encodedDigest = (storage: BlockStorage): string =>
    createHash('sha256').update(persistentBytes(storage)).digest('hex');

const networkBytes = (storage: BlockStorage): Buffer => {
    const stream = new BinaryStream();
    storage.networkSerialize(stream);
    return stream.getBuffer();
};

/** A saved storage as another program could write it: at any width, with any words and palette. */
const savedStorage = (bitsPerBlock: number, words: Uint32Array, palette: readonly number[]): BinaryStream => {
    const stream = new BinaryStream();
    stream.writeByte(bitsPerBlock << 1);
    stream.writeWordsLE(words);
    stream.writeIntLE(palette.length);
    for (const runtimeId of palette) encodePaletteEntry(runtimeId, stream);
    return new BinaryStream(stream.getBuffer());
};

/** A palette of `length` entries over a few blocks, air among them, which repeat past the last. */
const paletteOf = (length: number): number[] => {
    const blocks = runtimeIds(['minecraft:stone', 'minecraft:air', 'minecraft:dirt', 'minecraft:gravel']);
    return Array.from({ length }, (_unused, entry) => blocks[entry % blocks.length]!);
};

// Each palette entry carries the catalog's Minecraft version, so these digests are re-captured
// when the default catalog moves to a new release, as they were for 1.26.60 and 1.26.70.
describe('PersistentBlockStorage', () => {
    it('keeps sparse-column disk bytes unchanged', () => {
        const storage = new BlockStorage({});
        const [stone, dirt, granite] = runtimeIds(['minecraft:stone', 'minecraft:dirt', 'minecraft:granite']);
        if (stone === undefined || dirt === undefined || granite === undefined) throw new Error('Missing test palette');
        storage.setBlock(0, 0, 0, stone);
        storage.setBlock(15, 15, 15, dirt);
        storage.setBlock(7, 8, 9, granite);

        expect(encodedDigest(storage)).toBe('ae3e842d79eec06763316a128767ebe444361fefd5d5083bc2a629e83f44aeca');
    });

    it('keeps dense-column disk bytes unchanged', () => {
        const storage = new BlockStorage({});
        const palette = runtimeIds([
            'minecraft:stone',
            'minecraft:dirt',
            'minecraft:sand',
            'minecraft:gravel',
            'minecraft:granite',
            'minecraft:diorite',
            'minecraft:andesite',
            'minecraft:cobblestone',
            'minecraft:bedrock'
        ]);
        for (let x = 0; x < 16; x++) {
            for (let y = 0; y < 16; y++) {
                for (let z = 0; z < 16; z++) {
                    const runtimeId = palette[(x + y * 3 + z * 7) % palette.length];
                    if (runtimeId === undefined) throw new Error('Missing dense test palette entry');
                    storage.setBlock(x, y, z, runtimeId);
                }
            }
        }

        expect(encodedDigest(storage)).toBe('87d4e818ba07c484a2757e28b95daa6edcefd91664328990bfd6ebe2ec032465');
    });

    it('writes a packed section from its words, with the bytes an unpacked one writes', () => {
        const palette = runtimeIds([
            'minecraft:stone',
            'minecraft:dirt',
            'minecraft:sand',
            'minecraft:gravel',
            'minecraft:granite'
        ]);
        const fill = (storage: BlockStorage): BlockStorage => {
            for (let x = 0; x < 16; x++) {
                for (let y = 0; y < 16; y++) {
                    for (let z = 0; z < 16; z++)
                        storage.setBlock(x, y, z, palette[(x * 5 + y + z * 3) % palette.length]!);
                }
            }
            return storage;
        };
        const unpacked = fill(new BlockStorage({}));
        const packed = fill(new BlockStorage({}));
        packed.pack();
        const perBlock = vi.spyOn(packed, 'getPaletteIndexAtIndex');

        expect(encodedDigest(packed)).toBe(encodedDigest(unpacked));
        expect(perBlock).not.toHaveBeenCalled();
    });

    it.each([1, 2, 3, 5, 9, 17, 33, 65, 257])(
        'reads a palette of %i back packed, as the storage that was saved',
        (paletteLength) => {
            const palette = paletteOf(paletteLength);
            const blocks = Uint16Array.from(
                { length: 4096 },
                (_unused, index) => (index * 7 + (index >> 5)) % paletteLength
            );
            const saved = new BlockStorage({ blocks, palette });

            const decoded = decodePersistentStorage(new BinaryStream(persistentBytes(saved)));
            const walks = packingWalks.count;
            decoded.pack();

            expect(packingWalks.count).toBe(walks);
            expect(decoded.isEmpty()).toBe(saved.isEmpty());
            expect(decoded.getPalette()).toStrictEqual(palette);
            for (let index = 0; index < 4096; index++) {
                expect(decoded.getPaletteIndexAtIndex(index)).toBe(blocks[index]);
            }
            expect(persistentBytes(decoded)).toStrictEqual(persistentBytes(saved));
            expect(networkBytes(decoded)).toStrictEqual(networkBytes(saved));
        }
    );

    it('counts the blocks that are not air, so clearing them empties the section', () => {
        const [air, stone] = runtimeIds(['minecraft:air', 'minecraft:stone']);
        if (air === undefined || stone === undefined) throw new Error('Missing test palette');
        const saved = new BlockStorage({});
        saved.setBlock(1, 2, 3, stone);
        saved.setBlock(15, 15, 15, stone);

        const decoded = decodePersistentStorage(new BinaryStream(persistentBytes(saved)));

        expect(decoded.isEmpty()).toBe(false);
        decoded.setBlock(1, 2, 3, air);
        expect(decoded.isEmpty()).toBe(false);
        decoded.setBlock(15, 15, 15, air);
        expect(decoded.isEmpty()).toBe(true);
    });

    it.each(VALID_BITS_PER_BLOCK.filter((bits) => bits > 1))(
        'packs a section another program saved %i bits wide at the width its palette needs',
        (bitsPerBlock) => {
            const palette = runtimeIds(['minecraft:air', 'minecraft:stone']);
            const blocks = Uint16Array.from({ length: 4096 }, (_unused, index) => (index % 5 === 0 ? 1 : 0));

            const decoded = decodePersistentStorage(
                savedStorage(bitsPerBlock, packIndices(blocks, bitsPerBlock), palette)
            );

            const own = new BlockStorage({ blocks, palette });
            expect(persistentBytes(decoded)).toStrictEqual(persistentBytes(own));
            expect(networkBytes(decoded)).toStrictEqual(networkBytes(own));
        }
    );

    it.each([3, 5, 6])('ignores what another program left in the spare bits of %i bit words', (bitsPerBlock) => {
        const palette = paletteOf((1 << bitsPerBlock) - 1);
        const blocks = Uint16Array.from({ length: 4096 }, (_unused, index) => (index * 3) % palette.length);
        const words = packIndices(blocks, bitsPerBlock);
        const perWord = Math.floor(32 / bitsPerBlock);
        for (let at = 0; at < words.length; at++) words[at] = words[at]! | (~0 << (perWord * bitsPerBlock));
        // The last word holds fewer blocks than fit, so whole indices of it are spare too.
        words[words.length - 1] = words[words.length - 1]! | (~0 << ((4096 % perWord) * bitsPerBlock));

        const decoded = decodePersistentStorage(savedStorage(bitsPerBlock, words, palette));

        const own = new BlockStorage({ blocks, palette });
        expect(persistentBytes(decoded)).toStrictEqual(persistentBytes(own));
        expect(networkBytes(decoded)).toStrictEqual(networkBytes(own));
    });

    it('reads a section with no word data as its first palette entry, whatever follows it', () => {
        const palette = runtimeIds(['minecraft:stone', 'minecraft:dirt', 'minecraft:air']);

        const decoded = decodePersistentStorage(savedStorage(0, new Uint32Array(), palette));

        const own = new BlockStorage({ palette });
        expect(persistentBytes(decoded)).toStrictEqual(persistentBytes(own));
        expect(networkBytes(decoded)).toStrictEqual(networkBytes(own));
    });

    it('names the first block whose index is past the palette', () => {
        const blocks = new Uint16Array(4096);
        blocks[70] = 3;
        blocks[4095] = 2;
        const saved = savedStorage(2, packIndices(blocks, 2), runtimeIds(['minecraft:air', 'minecraft:stone']));

        expect(() => decodePersistentStorage(saved)).toThrow('Block 70 refers to palette entry 3 of 2');
    });

    it('keeps the public constructor defensive when given a typed index buffer', () => {
        const indices = new Uint16Array(4096);
        indices[0] = 1;
        const [air, stone] = runtimeIds(['minecraft:air', 'minecraft:stone']);
        if (air === undefined || stone === undefined) throw new Error('Missing test palette');

        const storage = new BlockStorage({ blocks: indices, palette: [air, stone] });
        indices[0] = 0;

        expect(storage.getRuntimeId(0, 0, 0)).toBe(stone);
    });
});
