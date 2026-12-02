/**
 * What one chunk carries as it climbs the generation ladder.
 *
 * `@jsprismarine/chunkgen` drives the ladder and holds one of these per chunk. It is this
 * generator's answer to Java's `ProtoChunk`, and it keeps the region rather than a flat palette
 * because every stage above the chunk storage speaks Java block states with properties: the noise
 * fill, the surface rules, the carvers, the structure pieces and the features.
 */
import type { ChunkStatus, StagedChunk } from '@jsprismarine/chunkgen';
import { ChunkStatusRegressionError, isOrAfter } from '@jsprismarine/chunkgen';

import type Chunk from '../../chunk/Chunk';
import type { GenerationRegion, RegionChunkPatch } from './GenerationRegion';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/**
 * What a chunk's merge lays over its terrain tile, gathered by the `full` body.
 *
 * The merge itself runs wherever the chunk is finished: in a generation worker that already holds
 * the tile, or on the thread that asked when there is none.
 */
export interface MergeInputs {
    /** The chunk's own feature writes; undefined when its pass wrote nothing into itself. */
    readonly own: RegionChunkPatch | undefined;
    /** The patches the eight neighbors' passes wrote into the chunk, in merge order. */
    readonly inbound: readonly RegionChunkPatch[];
    /**
     * How many of {@link inbound} come from neighbors that decorate before this chunk, north of
     * it or west of it on its row. Its own writes go in after them.
     */
    readonly inboundBeforeOwn: number;
}

/** Raised when a status body reads a part of the chunk the status below it never wrote. */
export class MissingGenerationStateError extends PrismarineGenerationErrors.MissingGenerationState {
    public override name = 'MissingGenerationStateError';

    public constructor(chunkX: number, chunkZ: number, what: string, status: ChunkStatus) {
        super({ chunkX, chunkZ, what, status });
    }
}

/**
 * The state the statuses of one chunk hand each other.
 *
 * Three things live here and each belongs to exactly one status.
 *
 * `terrain` leaves the terrain tile, which is a radius-0 region holding the noise fill, the surface
 * materials and the carvers. Nothing ever writes into it again. That is the whole of the fix: the
 * old generator replayed cross-border feature output into terrain it had cached, so a tile's
 * contents depended on which chunks had been decorated since it was built.
 *
 * `features` leaves the writes the decoration pass made, split by the chunk each one landed in.
 * Its own chunk's share is {@link GenerationChunk.ownFeatureWrites}; the other eight are collected
 * by whichever neighbor is being promoted, through {@link GenerationChunk.featureWritesInto}.
 *
 * `full` gathers what the merge lays over the tile, and the chunk is finished from that. Once the
 * Bedrock chunk exists the generator hands out that object and never changes it again, which is
 * the other half of what the old generator got wrong.
 */
export class GenerationChunk implements StagedChunk {
    private persistedStatus: ChunkStatus = 'empty';
    private terrainTile: GenerationRegion | undefined;
    private ownWrites: RegionChunkPatch | undefined;
    private outbound: ReadonlyMap<string, RegionChunkPatch> = new Map();
    private finished: Chunk | undefined;
    private merge: MergeInputs | undefined;

    public constructor(
        public readonly chunkX: number,
        public readonly chunkZ: number
    ) {}

    /** @inheritDoc */
    public get status(): ChunkStatus {
        return this.persistedStatus;
    }

    /** @inheritDoc */
    public advanceTo(status: ChunkStatus): void {
        if (isOrAfter(this.persistedStatus, status)) {
            throw new ChunkStatusRegressionError(this.persistedStatus, status);
        }
        this.persistedStatus = status;
    }

    /**
     * The terrain tile, which is what a neighbor's feature pass reads.
     *
     * @throws MissingGenerationStateError when `terrain` has not run on this chunk.
     */
    public get terrain(): GenerationRegion {
        if (this.terrainTile === undefined) {
            throw new MissingGenerationStateError(this.chunkX, this.chunkZ, 'terrain tile', this.persistedStatus);
        }
        return this.terrainTile;
    }

    /** The Bedrock chunk `full` built, or undefined before it has run. */
    public get bedrockChunk(): Chunk | undefined {
        return this.finished;
    }

    /** What the chunk's own feature pass wrote into its own columns, or undefined when nothing did. */
    public get ownFeatureWrites(): RegionChunkPatch | undefined {
        return this.ownWrites;
    }

    /** Records the finished terrain tile. Called once, by the `terrain` body. */
    public recordTerrain(tile: GenerationRegion): void {
        this.terrainTile = tile;
    }

    /**
     * Records what the decoration pass wrote, split by the chunk each write landed in.
     *
     * @param patches - One patch per chunk written to, keyed `<chunkX>,<chunkZ>`. The entry for
     * this chunk becomes {@link GenerationChunk.ownFeatureWrites} and the rest wait for their
     * target to be promoted.
     */
    public recordFeatures(patches: ReadonlyMap<string, RegionChunkPatch>): void {
        this.ownWrites = patches.get(`${this.chunkX},${this.chunkZ}`);
        this.outbound = patches;
    }

    /**
     * What this chunk's feature pass wrote into another chunk, or undefined when it wrote nothing.
     *
     * The caller is the other chunk's `full` body, which collects all eight of these and applies
     * them in a fixed order rather than in the order its neighbors happened to finish.
     */
    public featureWritesInto(chunkX: number, chunkZ: number): RegionChunkPatch | undefined {
        return this.outbound.get(`${chunkX},${chunkZ}`);
    }

    /**
     * Records the finished Bedrock chunk. Called once the chunk has been merged and translated.
     *
     * The merge inputs are let go here: the chunk is what a later request for this position gets.
     */
    public recordChunk(chunk: Chunk): void {
        this.finished = chunk;
        this.merge = undefined;
    }

    /**
     * What `full` gathered for the merge, or undefined before it has run.
     *
     * The `full` body stops short of merging, because the merge belongs with the translation:
     * a generation worker that holds the terrain tile does both and sends back sections, and
     * without one the thread that asked does both.
     */
    public get mergeInputs(): MergeInputs | undefined {
        return this.merge;
    }

    /** Records the merge inputs. Called once, by the `full` body. */
    public recordMergeInputs(inputs: MergeInputs): void {
        this.merge = inputs;
    }
}
