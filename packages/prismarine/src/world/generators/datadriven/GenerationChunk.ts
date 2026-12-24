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
import type { GenerationRegion, RegionBlock, RegionChunkPatch } from './GenerationRegion';
import type { StructureStartPlanEntry } from './javaStructureStarts';
import type { KeptPatchAnswer, KeptStage, KeptStageResult } from './keptStages';
import { PrismarineGenerationErrors } from '@jsprismarine/errors/prismarine/generation';

/**
 * What a chunk's merge lays over its terrain tile, gathered by the `full` body.
 *
 * The merge itself runs wherever the chunk is finished: in a generation worker that already holds
 * the tile, or on the thread that asked when there is none.
 */
export interface MergeInputs<Patch = RegionChunkPatch> {
    /** The chunk's own feature writes; undefined when its pass wrote nothing into itself. */
    readonly own: Patch | undefined;
    /** The patches the eight neighbors' passes wrote into the chunk, in merge order. */
    readonly inbound: readonly Patch[];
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
 * Each is collected by the chunk it landed in when that chunk is promoted, through
 * {@link GenerationChunk.featureWritesInto}.
 *
 * `full` gathers what the merge lays over the tile, and the chunk is finished from that. Once the
 * Bedrock chunk exists the generator hands out that object and never changes it again, which is
 * the other half of what the old generator got wrong.
 *
 * When a stage pool's workers run every status, the pool keeps the tile and the writes, and the
 * chunk holds a {@link KeptStage} in place of each. The pool lets go of them when the chunk is
 * {@link GenerationChunk.drop dropped}. A chunk has either the statuses' own results or the kept
 * ones, never both.
 */
export class GenerationChunk implements StagedChunk {
    private persistedStatus: ChunkStatus = 'empty';
    private terrainTile: GenerationRegion | undefined;
    private writes: ReadonlyMap<string, RegionChunkPatch> = new Map();
    private finished: Chunk | undefined;
    private merge: MergeInputs | undefined;
    private keptTile: KeptStage | undefined;
    private startPlans: readonly StructureStartPlanEntry[] | undefined;
    private keptWrites: ReadonlyMap<string, KeptStage> = new Map();
    private keptMerge: MergeInputs<KeptStage> | undefined;
    /** What the pool keeps for this chunk. */
    private keptResults: KeptStageResult[] = [];
    private dropped = false;

    /**
     * @param chunkX - Chunk x coordinate.
     * @param chunkZ - Chunk z coordinate.
     * @param forget - Has the stage pool let go of the results it keeps under some keys.
     */
    public constructor(
        public readonly chunkX: number,
        public readonly chunkZ: number,
        private readonly forget: (keys: readonly string[]) => void = () => undefined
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

    /**
     * The terrain tile, when the stage pool keeps it.
     *
     * @throws MissingGenerationStateError when `terrain` has not left one.
     */
    public get keptTerrain(): KeptStage {
        if (this.keptTile === undefined) {
            throw new MissingGenerationStateError(this.chunkX, this.chunkZ, 'kept terrain tile', this.persistedStatus);
        }
        return this.keptTile;
    }

    /** The Bedrock chunk `full` built, or undefined before it has run. */
    public get bedrockChunk(): Chunk | undefined {
        return this.finished;
    }

    /** Records the finished terrain tile. Called once, by the `terrain` body. */
    public recordTerrain(tile: GenerationRegion): void {
        this.terrainTile = tile;
    }

    /**
     * Records the terrain tile a stage pool built and keeps, in place of {@link recordTerrain}.
     *
     * @param result - The tile, as later tasks name it.
     * @param palette - The blocks it is made of.
     */
    public recordKeptTerrain(result: KeptStageResult, palette: readonly RegionBlock[]): void {
        this.keptTile = { part: { result }, palette };
        this.own(result);
    }

    /** Records the structure starts that may reach the chunk, which the stage pool laid out for its terrain. */
    public recordStartPlans(plans: readonly StructureStartPlanEntry[] | undefined): void {
        this.startPlans = plans;
    }

    /**
     * The structure starts that may reach the chunk, for the feature pass that builds them. They
     * are the ones its terrain was shaped by, so the pass does not look for them again. Undefined
     * in a world without structures, and once the pass has run.
     */
    public get structureStartPlans(): readonly StructureStartPlanEntry[] | undefined {
        return this.startPlans;
    }

    /**
     * Records what the decoration pass wrote, split by the chunk each write landed in.
     *
     * @param patches - One patch per chunk written to, keyed `<chunkX>,<chunkZ>`, this chunk
     * included. Each waits for its target to be promoted.
     */
    public recordFeatures(patches: ReadonlyMap<string, RegionChunkPatch>): void {
        this.writes = patches;
        this.startPlans = undefined;
    }

    /**
     * Records the writes of a decoration pass that a stage pool ran and keeps, in place of
     * {@link recordFeatures}.
     *
     * @param result - The pass's patches, as later tasks name them.
     * @param patches - What the pool answered of each patch, in the order it keeps them.
     */
    public recordKeptFeatures(result: KeptStageResult, patches: readonly KeptPatchAnswer[]): void {
        this.keptWrites = new Map(
            patches.map(({ chunkX, chunkZ, palette }, element) => [
                `${chunkX},${chunkZ}`,
                { part: { result, element }, palette }
            ])
        );
        this.startPlans = undefined;
        this.own(result);
    }

    /**
     * What this chunk's feature pass wrote into a chunk, itself included, or undefined when it
     * wrote nothing there.
     *
     * The caller is that chunk's `full` body, which collects all nine of these and applies them in
     * a fixed order rather than in the order its neighbors happened to finish.
     */
    public featureWritesInto(chunkX: number, chunkZ: number): RegionChunkPatch | undefined {
        return this.writes.get(`${chunkX},${chunkZ}`);
    }

    /** {@link featureWritesInto}, when the stage pool keeps the writes. */
    public keptWritesInto(chunkX: number, chunkZ: number): KeptStage | undefined {
        return this.keptWrites.get(`${chunkX},${chunkZ}`);
    }

    /**
     * Lets go of what the stage pool keeps for this chunk. Called when its last holder goes.
     *
     * A status body can still be running then, since a canceled run releases its holders before its
     * tasks end. What that body leaves is let go of as it is recorded.
     */
    public drop(): void {
        this.dropped = true;
        this.letGo();
    }

    private own(result: KeptStageResult): void {
        this.keptResults.push(result);
        if (this.dropped) this.letGo();
    }

    private letGo(): void {
        if (this.keptResults.length === 0) return;
        for (const result of this.keptResults) result.forgotten = true;
        this.forget(this.keptResults.map(({ key }) => key));
        this.keptResults = [];
    }

    /**
     * Records the finished Bedrock chunk. Called once the chunk has been merged and translated.
     *
     * The merge inputs are let go here: the chunk is what a later request for this position gets.
     */
    public recordChunk(chunk: Chunk): void {
        this.finished = chunk;
        this.merge = undefined;
        this.keptMerge = undefined;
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

    /** {@link mergeInputs}, when the stage pool keeps the writes. */
    public get keptMergeInputs(): MergeInputs<KeptStage> | undefined {
        return this.keptMerge;
    }

    /** Records the merge inputs the stage pool keeps, in place of {@link recordMergeInputs}. */
    public recordKeptMergeInputs(inputs: MergeInputs<KeptStage>): void {
        this.keptMerge = inputs;
    }
}
