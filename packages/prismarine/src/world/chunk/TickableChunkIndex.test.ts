import { NBTTagCompound, Types } from '@jsprismarine/nbt';
import { describe, expect, it } from 'vitest';

import { BlockRuntimeIds } from '../../block/state/BlockRuntimeIds';
import { BlockEntityRegistry } from '../../blockentity/BlockEntityRegistry';
import Chunk from './Chunk';
import { TickableChunkIndex } from './TickableChunkIndex';
import { TickableKind } from './TickableKind';

/** Files a block entity on y 64 of a chunk, at the chunk's own x and z. */
const file = (chunk: Chunk, id: string, x: number): void => {
    const root = new NBTTagCompound('');
    root.addValue('id', new Types.StringVal(id));
    root.addValue('x', new Types.NumberVal(chunk.getX() * 16 + x));
    root.addValue('y', new Types.NumberVal(64));
    root.addValue('z', new Types.NumberVal(chunk.getZ() * 16));
    chunk.setBlockEntity(BlockEntityRegistry.fromNBT(root));
};

/** A row of chunks, counting how often each is asked what it holds. */
class CountedChunk extends Chunk {
    public static asked = 0;

    public override tickableKinds(): number {
        CountedChunk.asked++;
        return super.tickableKinds();
    }
}

const row = (length: number): CountedChunk[] => Array.from({ length }, (_, x) => new CountedChunk(x, 0));

const xs = (chunks: Iterable<Chunk>): number[] => Array.from(chunks, (chunk) => chunk.getX());

/** The chunks a pass over the whole list would find something in. */
const reference = (chunks: readonly Chunk[], kind: TickableKind): number[] =>
    xs(chunks.filter((chunk) => (chunk.tickableKinds() & kind) !== 0));

describe('TickableChunkIndex', () => {
    it('finds what a walk over every chunk finds, as block entities come, change and go', () => {
        const chunks = row(24);
        const index = new TickableChunkIndex();
        const ids = ['Furnace', 'BrewingStand', 'MobSpawner', 'Hopper', 'Chest'];
        // A fixed walk through chunks, places and types that both fills and empties them.
        let state = 7;
        const next = (bound: number): number => {
            state = (Math.imul(state, 1103515245) + 12345) >>> 0;
            return (state >>> 16) % bound;
        };

        for (let step = 0; step < 400; step++) {
            const chunk = chunks[next(chunks.length)]!;
            const place = next(2);
            const change = next(4);
            if (change === 0) chunk.removeBlockEntity(chunk.getX() * 16 + place, 64, 0);
            else if (change === 1)
                chunk.setBlockRuntimeId(
                    place,
                    64,
                    0,
                    BlockRuntimeIds.getByName(step % 2 ? 'minecraft:stone' : 'minecraft:dirt')
                );
            else file(chunk, ids[next(ids.length)]!, place);

            for (const kind of Object.values(TickableKind))
                expect(xs(index.holding(chunks, kind)), `step ${step}, kind ${kind}`).toEqual(reference(chunks, kind));
        }
    });

    it('asks no chunk again while no kind comes or goes', () => {
        const chunks = row(8);
        file(chunks[3]!, 'Hopper', 0);
        const index = new TickableChunkIndex();
        expect(xs(index.holding(chunks, TickableKind.Hopper))).toEqual([3]);

        CountedChunk.asked = 0;
        for (const kind of Object.values(TickableKind)) xs(index.holding(chunks, kind));
        expect(CountedChunk.asked).toBe(0);

        // A tick writes a hopper back as a new block entity, which changes no chunk's kinds: only the
        // chunk itself reads them, before and after the write.
        file(chunks[3]!, 'Hopper', 0);
        file(chunks[3]!, 'Hopper', 1);
        CountedChunk.asked = 0;
        expect(xs(index.holding(chunks, TickableKind.Hopper))).toEqual([3]);
        expect(CountedChunk.asked).toBe(0);
    });

    it('reads another list from the start', () => {
        const chunks = row(4);
        file(chunks[1]!, 'Furnace', 0);
        file(chunks[3]!, 'Furnace', 0);
        const index = new TickableChunkIndex();
        expect(xs(index.holding(chunks, TickableKind.Furnace))).toEqual([1, 3]);

        expect(xs(index.holding([chunks[3]!, chunks[2]!, chunks[1]!], TickableKind.Furnace))).toEqual([3, 1]);
        expect(xs(index.holding([], TickableKind.Furnace))).toEqual([]);
    });

    it('gives a chunk that gets its first one during the pass only if its turn is still to come', () => {
        const chunks = row(6);
        file(chunks[2]!, 'Furnace', 0);
        file(chunks[4]!, 'Furnace', 0);
        const index = new TickableChunkIndex();

        const visited: number[] = [];
        for (const chunk of index.holding(chunks, TickableKind.Furnace)) {
            visited.push(chunk.getX());
            if (visited.length > 1) continue;
            file(chunks[0]!, 'Furnace', 0);
            file(chunks[3]!, 'Furnace', 0);
            chunks[4]!.removeBlockEntity(64, 64, 0);
        }

        expect(visited).toEqual([2, 3]);
        expect(xs(index.holding(chunks, TickableKind.Furnace))).toEqual([0, 2, 3]);
    });
});
