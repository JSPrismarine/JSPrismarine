import type { ContentBlock, ContentPosition } from '../../content/world/adapter';
import type { EntityWorldFacts } from './host';
import { FLOOR_Y, TestEntityWorld } from './testing';

/** A test world that counts the block reads the runtime makes of it. */
export class CountingWorld extends TestEntityWorld {
    public reads = 0;

    public override get world(): EntityWorldFacts {
        const facts = super.world;
        return {
            ...facts,
            blocks: {
                ...facts.blocks,
                get: (at) => {
                    this.reads += 1;
                    return facts.blocks.get(at);
                }
            }
        };
    }
}

/**
 * A counting world whose blocks come in chunks, each with its own block revision, as a live world's
 * do. A chunk that left answers no block.
 */
export class ChunkedWorld extends CountingWorld {
    private readonly chunks = new Map<string, { revision: number; getBlockRevision(): number }>();
    private readonly gone = new Set<string>();

    /** Takes the chunk holding a block out of the world, or brings it back as a new object. */
    public setLoaded(at: { readonly x: number; readonly z: number }, loaded: boolean): void {
        const key = this.chunkKey(at);
        this.chunks.delete(key);
        if (loaded) this.gone.delete(key);
        else this.gone.add(key);
        this.setBlock({ x: 900, y: FLOOR_Y, z: 900 }, 'minecraft:stone');
    }

    public override setBlock(at: ContentPosition, identifier: string, states?: ContentBlock['states']): void {
        super.setBlock(at, identifier, states);
        this.countWrite(at);
    }

    public override setLiquid(at: ContentPosition, liquid: ContentBlock | undefined): void {
        super.setLiquid(at, liquid);
        this.countWrite(at);
    }

    public override get world(): EntityWorldFacts {
        const facts = super.world;
        return {
            ...facts,
            blocks: {
                ...facts.blocks,
                get: (at) => (this.chunkAt(at) === undefined ? undefined : facts.blocks.get(at)),
                blockChunkAt: (at) => this.chunkAt(at)
            }
        };
    }

    private countWrite(at: ContentPosition): void {
        const chunk = this.chunkAt(at);
        if (chunk !== undefined) chunk.revision += 1;
    }

    private chunkKey(at: { readonly x: number; readonly z: number }): string {
        return `${at.x >> 4},${at.z >> 4}`;
    }

    private chunkAt(at: { readonly x: number; readonly z: number }) {
        const key = this.chunkKey(at);
        if (this.gone.has(key)) return undefined;
        let chunk = this.chunks.get(key);
        if (chunk === undefined) {
            chunk = { revision: 0, getBlockRevision: () => chunk?.revision ?? 0 };
            this.chunks.set(key, chunk);
        }
        return chunk;
    }
}
