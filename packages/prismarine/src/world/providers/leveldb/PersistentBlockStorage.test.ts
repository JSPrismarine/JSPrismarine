import { createHash } from 'node:crypto';

import BinaryStream from '@jsprismarine/binaryutils';
import { describe, expect, it, vi } from 'vitest';

import { BlockRuntimeIds } from '../../../block/state/BlockRuntimeIds';
import BlockStorage from '../../chunk/BlockStorage';
import { decodePersistentStorage, encodePersistentStorage } from './PersistentBlockStorage';

const runtimeIds = (names: readonly string[]): number[] => names.map((name) => BlockRuntimeIds.getByName(name));

const encodedDigest = (storage: BlockStorage): string => {
    const stream = new BinaryStream();
    encodePersistentStorage(storage, stream);
    return createHash('sha256').update(stream.getBuffer()).digest('hex');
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

    it('decodes persistent storage and adopts its owned index buffer', () => {
        const source = new BlockStorage({});
        source.setBlock(1, 2, 3, BlockRuntimeIds.getByName('minecraft:stone'));
        const stream = new BinaryStream();
        encodePersistentStorage(source, stream);

        const decoded = decodePersistentStorage(new BinaryStream(stream.getBuffer()));

        expect(decoded.getRuntimeId(1, 2, 3)).toBe(BlockRuntimeIds.getByName('minecraft:stone'));
        expect(Reflect.get(decoded, 'blocks')).toBeInstanceOf(Uint8Array);
    });

    it('takes ownership only through the internal factory', () => {
        const indices = new Uint8Array(4096);
        const storage = BlockStorage.fromOwnedIndices(indices, runtimeIds(['minecraft:air', 'minecraft:stone']));

        expect(Reflect.get(storage, 'blocks')).toBe(indices);
    });

    it('keeps sixteen-bit indices when a decoded palette exceeds 256 entries', () => {
        const palette = Array.from({ length: 257 }, () => BlockRuntimeIds.getByName('minecraft:stone'));
        const source = BlockStorage.fromOwnedIndices(new Uint16Array(4096), palette);
        const stream = new BinaryStream();
        encodePersistentStorage(source, stream);

        const decoded = decodePersistentStorage(new BinaryStream(stream.getBuffer()));
        expect(Reflect.get(decoded, 'blocks')).toBeInstanceOf(Uint16Array);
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
