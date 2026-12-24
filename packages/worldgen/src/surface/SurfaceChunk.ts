import { AIR } from '../chunk/FluidPicker';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/** The side length of a chunk column in blocks. */
const CHUNK_SIZE = 16;

/**
 * A chunk's blocks by number, which the native surface pass reads and writes without a call for
 * each block.
 */
export interface SurfaceBlocks {
    /** One slot a block, column by column (x-major) from `minY` up. Writing one writes the chunk. */
    readonly slots: Uint16Array;
    /** The state identifier behind each slot in use. */
    states(): readonly string[];
    /** The slot that stands for a state, or undefined while the chunk has none for it. */
    slotOf(state: string): number | undefined;
    /** Gives a state the slot after the last one in use. */
    addState(state: string): void;
    /**
     * Whether the slot is all that changes when this state takes the place of a solid block. The
     * pass writes any other state, such as one that holds fluid, through {@link SurfaceChunk.setBlock}.
     */
    replacesSolid(state: string): boolean;
}

/**
 * The chunk the surface pass reads and writes.
 *
 * The terrain core returns block states rather than writing them, so this is the seam between
 * it and whatever stores a chunk. {@link BlockArraySurfaceChunk} is the plain-array adapter;
 * a caller with its own storage implements the four methods against that instead.
 */
export interface SurfaceChunk {
    /** The chunk x coordinate, in chunks. */
    readonly chunkX: number;
    /** The chunk z coordinate, in chunks. */
    readonly chunkZ: number;
    /** The lowest y the chunk holds. */
    readonly minY: number;
    /** The highest y the chunk holds. */
    readonly maxY: number;
    /** The Java block state identifier at a block position, `minecraft:air` where empty. */
    getBlock(x: number, y: number, z: number): string;
    /** Writes a block state; a y outside the chunk is ignored, as it is in Java. */
    setBlock(x: number, y: number, z: number, state: string): void;
    /**
     * Copies one column's block state identifiers into `out`, `minY` first. The surface pass reads
     * a column through this once instead of calling {@link getBlock} about twice per block; a
     * chunk without it is read one {@link getBlock} at a time.
     */
    readColumn?(localX: number, localZ: number, out: string[]): void;
    /**
     * The chunk's own storage, for the native pass. A chunk without it, or one that answers
     * undefined because it has to see each write, gets its surface from the TypeScript.
     */
    blocks?(): SurfaceBlocks | undefined;
    /**
     * The y of the highest block in a column that is not air, or `minY - 1` when the column is
     * empty. This is Java's `WORLD_SURFACE_WG` heightmap, frozen at the end of the terrain fill.
     */
    surfaceHeight(localX: number, localZ: number): number;
}

/** How a {@link BlockArraySurfaceChunk} reads its starting terrain. */
export interface BlockArraySurfaceChunkOptions {
    /** The chunk x coordinate, in chunks. */
    readonly chunkX: number;
    /** The chunk z coordinate, in chunks. */
    readonly chunkZ: number;
    /** The lowest y the chunk holds. */
    readonly minY: number;
    /** One column of block state identifiers, ordered from `minY` upward. */
    readonly column: (localX: number, localZ: number) => readonly string[];
}

/**
 * A chunk held as one array of numbered block states.
 *
 * It takes a copy of the terrain the chunk sampler produced and computes the surface
 * heightmap once, which is what the surface pass needs and all it needs. Java recomputes the
 * heightmap as blocks are written; the surface pass does not, because the pass runs after the
 * heightmap is primed and before anything else touches it.
 */
export class BlockArraySurfaceChunk implements SurfaceChunk {
    /** @inheritDoc */
    public readonly chunkX: number;
    /** @inheritDoc */
    public readonly chunkZ: number;
    /** @inheritDoc */
    public readonly minY: number;
    /** @inheritDoc */
    public readonly maxY: number;

    private readonly height: number;
    private readonly slots: Uint16Array;
    private readonly names: string[] = [];
    private readonly slotsByName = new Map<string, number>();
    private readonly heights: number[] = [];

    public constructor(options: BlockArraySurfaceChunkOptions) {
        this.chunkX = options.chunkX;
        this.chunkZ = options.chunkZ;
        this.minY = options.minY;

        const height = options.column(0, 0).length;
        this.height = height;
        this.slots = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE * height);
        for (let localX = 0; localX < CHUNK_SIZE; localX++) {
            for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
                const column = options.column(localX, localZ);
                if (column.length !== height) {
                    throw new WorldgenErrors.SurfaceColumnWrongHeight({
                        localX,
                        localZ,
                        columnCount: column.length,
                        height
                    });
                }
                let top = this.minY - 1;
                for (const [index, state] of column.entries()) {
                    this.slots[this.indexOf(localX, this.minY + index, localZ)] = this.slotFor(state);
                    if (state !== AIR) top = this.minY + index;
                }
                this.heights[localX * CHUNK_SIZE + localZ] = top;
            }
        }
        this.maxY = this.minY + height - 1;
    }

    /** @inheritDoc */
    public getBlock(x: number, y: number, z: number): string {
        if (y < this.minY || y > this.maxY) return AIR;
        return this.names[this.slots[this.indexOf(x, y, z)]!]!;
    }

    /** @inheritDoc */
    public setBlock(x: number, y: number, z: number, state: string): void {
        if (y < this.minY || y > this.maxY) return;
        this.slots[this.indexOf(x, y, z)] = this.slotFor(state);
    }

    /** @inheritDoc */
    public readColumn(localX: number, localZ: number, out: string[]): void {
        const start = this.indexOf(localX, this.minY, localZ);
        for (let index = 0; index < this.height; index++) out[index] = this.names[this.slots[start + index]!]!;
    }

    /** @inheritDoc */
    public blocks(): SurfaceBlocks {
        return {
            slots: this.slots,
            states: () => this.names,
            slotOf: (state) => this.slotsByName.get(state),
            addState: (state) => {
                this.slotFor(state);
            },
            // The heights stay as they were primed, so a write changes nothing else.
            replacesSolid: () => true
        };
    }

    /** @inheritDoc */
    public surfaceHeight(localX: number, localZ: number): number {
        return this.heights[(localX & 15) * CHUNK_SIZE + (localZ & 15)] as number;
    }

    private indexOf(x: number, y: number, z: number): number {
        return ((x & 15) * CHUNK_SIZE + (z & 15)) * this.height + (y - this.minY);
    }

    /** The slot of a state, which gets the next one the first time the chunk holds it. */
    private slotFor(state: string): number {
        let slot = this.slotsByName.get(state);
        if (slot === undefined) {
            slot = this.names.push(state) - 1;
            this.slotsByName.set(state, slot);
        }
        return slot;
    }
}
