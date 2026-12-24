import { describe, expect, it, vi } from 'vitest';

import { Block } from '../../block/Block';
import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockStateSchema, BlockStateSchemas } from '../../block/state/BlockStateSchema';
import BlockStorage from './BlockStorage';
import Chunk from './Chunk';
import SubChunk from './SubChunk';

const blockOf = (name: string): Block => new Block({ name });

describe('world', () => {
    describe('chunk fast paths', () => {
        // These exist purely to make world generation cheaper. The only thing that matters
        // is that they place exactly the blocks the slow path placed - so every test here
        // compares the two rather than asserting what either one does.
        it('fillColumn writes the same blocks as one setBlock per level', () => {
            const stone = BlockRuntimeIds.getByName('minecraft:stone');

            const filled = new Chunk(0, 0);
            filled.fillColumn(3, 9, 5, 70, stone); // spans five sub chunks

            const placed = new Chunk(0, 0);
            for (let y = 5; y <= 70; y++) placed.setBlockRuntimeId(3, y, 9, stone);

            for (let y = 0; y < 80; y++) {
                expect(filled.getBlock(3, y, 9).name).toBe(placed.getBlock(3, y, 9).name);
            }
        });

        it('counts a uniform non-air section for height and network delivery', () => {
            const water = BlockRuntimeIds.getByName('minecraft:water');
            const subChunk = new SubChunk(new Map([[0, new BlockStorage({ palette: [water] })]]));
            const chunk = new Chunk(0, 0, new Map([[0, subChunk]]));

            expect(chunk.getHighestBlockAt(2, 3)).toBe(15);
            expect(chunk.getNetworkSubChunkCount()).toBe(5);
        });

        it('indexes the bottom and top sub chunks while preserving insertion order in the map view', () => {
            const chunk = new Chunk(0, 0);
            chunk.getOrCreateSubChunk(19);
            chunk.getOrCreateSubChunk(-4);

            expect(chunk.getHeight()).toBe(2);
            expect([...chunk.getSubChunkEntries()].map(([index]) => index)).toEqual([19, -4]);
            expect([...chunk.getSubChunks().keys()]).toEqual([19, -4]);

            const view = chunk.getSubChunks();
            view.delete(-4);
            expect(chunk.getSubChunk(-4)).not.toBeNull();

            chunk.setBlockRuntimeId(0, -64, 0, BlockRuntimeIds.getByName('minecraft:stone'));
            chunk.setBlockRuntimeId(0, 319, 0, BlockRuntimeIds.getByName('minecraft:dirt'));
            expect(chunk.getBlockRuntimeId(0, -64, 0)).toBe(BlockRuntimeIds.getByName('minecraft:stone'));
            expect(chunk.getBlockRuntimeId(0, 319, 0)).toBe(BlockRuntimeIds.getByName('minecraft:dirt'));
        });

        it('fillColumn covers exactly the requested range, inclusive', () => {
            const stone = BlockRuntimeIds.getByName('minecraft:stone');
            const chunk = new Chunk(0, 0);
            chunk.fillColumn(0, 0, 20, 34, stone);

            expect(chunk.getBlock(0, 19, 0).name).toBe('minecraft:air');
            expect(chunk.getBlock(0, 20, 0).name).toBe('minecraft:stone');
            expect(chunk.getBlock(0, 34, 0).name).toBe('minecraft:stone');
            expect(chunk.getBlock(0, 35, 0).name).toBe('minecraft:air');
        });

        it('fillColumn does nothing when the range is empty', () => {
            const chunk = new Chunk(0, 0);
            chunk.fillColumn(0, 0, 40, 39, BlockRuntimeIds.getByName('minecraft:stone'));
            expect(chunk.getBlock(0, 40, 0).name).toBe('minecraft:air');
            expect(chunk.getBlock(0, 39, 0).name).toBe('minecraft:air');
        });

        it('advances the block revision for column fills and direct subchunk writes', () => {
            const chunk = new Chunk(0, 0);
            const stone = BlockRuntimeIds.getByName('minecraft:stone');
            const initialRevision = chunk.getBlockRevision();

            chunk.setBlockRuntimeId(0, 1, 0, stone);
            const afterSingleWrite = chunk.getBlockRevision();
            chunk.fillColumn(1, 0, 1, 2, stone);
            const afterFill = chunk.getBlockRevision();
            // The view has no setBlock, but a plugin in plain JavaScript can still call it.
            // @ts-expect-error a write around the chunk, which the revision still has to see
            chunk.getSubChunk(0)!.setBlock(2, 1, 0, stone, 0);

            expect(afterSingleWrite).toBeGreaterThan(initialRevision);
            expect(afterFill).toBeGreaterThan(afterSingleWrite);
            expect(chunk.getBlockRevision()).toBeGreaterThan(afterFill);
        });

        it('keeps the block revision stable between writes and sees a write straight through a storage', () => {
            const chunk = new Chunk(0, 0);
            const stone = BlockRuntimeIds.getByName('minecraft:stone');
            chunk.setBlockRuntimeId(0, 1, 0, stone);
            const settled = chunk.getBlockRevision();

            expect(chunk.getBlockRevision()).toBe(settled);

            // @ts-expect-error a write around the chunk, which the revision still has to see
            chunk.getSubChunk(0)!.getStorages()[0]!.setBlock(3, 1, 3, stone);
            expect(chunk.getBlockRevision()).toBeGreaterThan(settled);
        });

        it('asks no section of a chunk again after a write to another chunk', () => {
            const stone = BlockRuntimeIds.getByName('minecraft:stone');
            const quiet = new Chunk(0, 0);
            const busy = new Chunk(1, 0);
            for (let y = -64; y < 320; y += 16) quiet.setBlockRuntimeId(0, y, 0, stone);
            quiet.getRandomTickSections();
            const revision = quiet.getBlockRevision();
            const asked = [
                vi.spyOn(SubChunk.prototype, 'getRevision'),
                vi.spyOn(SubChunk.prototype, 'getRandomTickMask')
            ];

            // A fluid flowing next door writes every tick.
            busy.setBlockRuntimeId(0, 1, 0, stone);
            quiet.getRandomTickSections();
            expect(quiet.getBlockRevision()).toBe(revision);

            // Each of the 24 sections was asked for both caches before.
            for (const spy of asked) {
                expect(spy).not.toHaveBeenCalled();
                spy.mockRestore();
            }
        });

        it('sees every write to a sub chunk two chunks hold', () => {
            const stone = BlockRuntimeIds.getByName('minecraft:stone');
            const subChunk = new SubChunk();
            const first = new Chunk(0, 0, new Map([[0, subChunk]]));
            const second = new Chunk(1, 0, new Map([[0, subChunk]]));
            const before = first.getBlockRevision();

            second.setBlockRuntimeId(0, 1, 0, stone);

            expect(first.getBlockRevision()).toBeGreaterThan(before);
        });

        it('setBlockRuntimeId and setBlock agree', () => {
            const grass = blockOf('minecraft:grass_block');

            const viaBlock = new Chunk(0, 0);
            viaBlock.setBlock(7, 64, 7, grass);

            const viaId = new Chunk(0, 0);
            viaId.setBlockRuntimeId(7, 64, 7, BlockRuntimeIds.getByName(grass.getStateName()));

            expect(viaId.getBlock(7, 64, 7).name).toBe(viaBlock.getBlock(7, 64, 7).name);
        });

        it('setBlock places the state the block carries, not the default', () => {
            // A log lying along x is a different runtime id from one standing up. Resolving
            // the block by name alone would quietly place the default and lose the axis.
            const sideways = new Block({ name: 'minecraft:oak_log', states: { pillar_axis: 'x' } });

            const chunk = new Chunk(0, 0);
            chunk.setBlock(7, 64, 7, sideways);

            expect(chunk.getBlockRuntimeId(7, 64, 7)).toBe(
                BlockRuntimeIds.tryGetByState('minecraft:oak_log', { pillar_axis: 'x' })
            );
            expect(chunk.getBlock(7, 64, 7).properties).toEqual({ pillar_axis: 'x' });
        });

        it('keeps the palette in the order blocks were first seen', () => {
            // The palette is written to the wire in order, so the index a block gets must
            // still be the position of its first appearance.
            const chunk = new Chunk(0, 0);
            const stone = BlockRuntimeIds.getByName('minecraft:stone');
            const dirt = BlockRuntimeIds.getByName('minecraft:dirt');

            chunk.setBlockRuntimeId(0, 1, 0, stone);
            chunk.setBlockRuntimeId(0, 2, 0, dirt);
            chunk.setBlockRuntimeId(0, 3, 0, stone); // already known, must not be appended

            const [storage] = chunk.getSubChunk(0)?.getStorages() ?? [];
            expect(storage?.getPalette()).toEqual([BlockRuntimeIds.getByName('minecraft:air'), stone, dirt]);
        });

        // The light engine starts a column scan here and trusts everything above to be air,
        // so the only thing worth asserting is that nothing above it is anything else.
        it('getTopStoredY leaves nothing but air above it', () => {
            const air = BlockRuntimeIds.getByName('minecraft:air');
            const chunk = new Chunk(0, 0);
            chunk.fillColumn(3, 9, -64, 71, BlockRuntimeIds.getByName('minecraft:stone'));
            chunk.setBlockRuntimeId(5, 130, 5, BlockRuntimeIds.getByName('minecraft:glowstone'));

            const top = chunk.getTopStoredY();
            expect(top).toBeGreaterThan(130);
            for (let x = 0; x < 16; x += 5) {
                for (let z = 0; z < 16; z += 5) {
                    for (let y = top; y <= chunk.getMaxY(); y++) {
                        expect(chunk.getBlockRuntimeId(x, y, z)).toBe(air);
                    }
                }
            }
        });

        it('getTopStoredY answers the dimension floor for a chunk holding nothing', () => {
            expect(new Chunk(0, 0).getTopStoredY()).toBe(new Chunk(0, 0).getMinY());
        });
    });

    describe('serialised chunk cache', () => {
        const stone = () => BlockRuntimeIds.getByName('minecraft:stone');

        it('reuses the bytes while nothing changes', () => {
            // The reason the cache exists: ten players in one area cost one serialisation.
            const chunk = new Chunk(0, 0);
            chunk.setBlockRuntimeId(1, 1, 1, stone());

            expect(chunk.networkSerialize()).toBe(chunk.networkSerialize());
        });

        it('notices a block written through a sub chunk', () => {
            // `getSubChunk` hands out the real object behind a read-only type, so a plugin in
            // plain JavaScript can still write through it, and the cache cannot depend on the
            // methods on `Chunk` remembering to clear it. Stale bytes here are terrain the
            // client gets wrong with nothing to show it.
            const chunk = new Chunk(0, 0);
            chunk.setBlockRuntimeId(1, 1, 1, stone());
            const before = Buffer.from(chunk.networkSerialize());

            // @ts-expect-error a write around the chunk, which the cache still has to see
            chunk.getSubChunk(0)!.setBlock(2, 2, 2, stone(), 0);

            expect(chunk.networkSerialize().equals(before)).toBe(false);
            // And what it now serialises agrees with what it reads back.
            expect(chunk.getBlockRuntimeId(2, 2, 2)).toBe(stone());
        });

        it('notices a block written through the sub chunk map', () => {
            const chunk = new Chunk(0, 0);
            chunk.setBlockRuntimeId(1, 1, 1, stone());
            const before = Buffer.from(chunk.networkSerialize());

            // @ts-expect-error a write around the chunk, which the cache still has to see
            chunk.getSubChunks().get(0)!.setBlock(3, 3, 3, stone(), 0);

            expect(chunk.networkSerialize().equals(before)).toBe(false);
        });

        it('notices a whole new sub chunk', () => {
            const chunk = new Chunk(0, 0);
            chunk.setBlockRuntimeId(1, 1, 1, stone());
            const before = Buffer.from(chunk.networkSerialize());

            chunk.setBlockRuntimeId(0, 48, 0, stone());

            expect(chunk.networkSerialize().equals(before)).toBe(false);
        });

        it('still serialises the same bytes it did before the block came back', () => {
            // Placing and removing leaves a different mutation count but identical terrain,
            // and the bytes have to match - the count decides when to rebuild, never what.
            const air = BlockRuntimeIds.getByName('minecraft:air');

            const untouched = new Chunk(0, 0);
            untouched.setBlockRuntimeId(1, 1, 1, stone());

            const reverted = new Chunk(0, 0);
            reverted.setBlockRuntimeId(1, 1, 1, stone());
            reverted.setBlockRuntimeId(5, 5, 5, stone());
            reverted.networkSerialize(); // cache the wrong picture
            reverted.setBlockRuntimeId(5, 5, 5, air);

            expect(reverted.networkSerialize().equals(untouched.networkSerialize())).toBe(true);
        });
    });

    describe('runtime id name cache', () => {
        it('returns the same id memoised as it did computing it fresh', () => {
            const fresh = BlockRuntimeIds.get(BlockStateSchemas.get('minecraft:stone')!.getDefaultState());
            expect(BlockRuntimeIds.getByName('minecraft:stone')).toBe(fresh);
            expect(BlockRuntimeIds.getByName('minecraft:stone')).toBe(fresh); // now from cache
        });

        it('notices when a plugin redefines a block', () => {
            const before = BlockRuntimeIds.getByName('minecraft:stone');

            // Redefining stone with a property changes its default state, so its id changes.
            BlockStateSchemas.register(
                new BlockStateSchema('minecraft:stone', {
                    pillar_axis: { type: 'string', values: ['x', 'y', 'z'], default: 'y' }
                })
            );
            expect(BlockRuntimeIds.getByName('minecraft:stone')).not.toBe(before);

            BlockStateSchemas.reset();
            BlockRuntimeIds.reset();
            expect(BlockRuntimeIds.getByName('minecraft:stone')).toBe(before);
        });

        it('still refuses a block nobody registered', () => {
            expect(() => BlockRuntimeIds.getByName('myplugin:nope')).toThrow(/No block state schema/);
        });
    });
});
