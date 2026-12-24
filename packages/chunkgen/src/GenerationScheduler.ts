import type { ChunkHolder, ChunkStepBody } from './ChunkHolder';
import { ChunkNotReadyError } from './ChunkHolder';
import type { ChunkHolderMap } from './ChunkHolderMap';
import type { ChunkPyramid } from './ChunkPyramid';
import { GENERATION_PYRAMID } from './ChunkPyramid';
import type { ChunkStatus } from './ChunkStatus';
import { CHUNK_STATUSES, indexOfStatus, parentOfStatus } from './ChunkStatus';
import type { ChunkStep } from './ChunkStep';
import type { StagedChunk } from './StagedChunk';
import type { StepTasks } from './StepTasks';
import { StepRegion } from './StepTasks';
import { ChunkgenErrors } from '@jsprismarine/errors/chunkgen';

/** What a scheduler is built over. */
export interface GenerationSchedulerOptions<TChunk extends StagedChunk> {
    /** Where holders live and how long they live, shared by every run on this scheduler. */
    readonly holders: ChunkHolderMap<TChunk>;
    /** The status bodies. A status with no entry passes its chunk through, at no cost to a run. */
    readonly tasks: StepTasks<TChunk>;
    /** Defaults to {@link GENERATION_PYRAMID}, the table a chunk climbs when it must be generated. */
    readonly pyramid?: ChunkPyramid;
}

/**
 * Raised when the step table gives a layer below the target no radius at all.
 *
 * A well-formed pyramid cannot do this, because the target's accumulated dependencies name every
 * status below it. It is here so a transcription slip reports itself rather than appearing as a
 * chunk that skipped a rung.
 */
export class MissingGenerationLayerError extends ChunkgenErrors.MissingGenerationLayer {
    public override name = 'MissingGenerationLayerError';

    public constructor(
        public readonly target: ChunkStatus,
        public readonly status: ChunkStatus
    ) {
        super({ target, status });
    }
}

/** One layer of a run: a status, what brings a chunk to it, and the square it covers. */
interface RunLayer<TChunk extends StagedChunk> {
    readonly step: ChunkStep;
    readonly body: ChunkStepBody<TChunk>;
    /** The status of the layer under this one, or null for the first. */
    readonly below: ChunkStatus | null;
    readonly radius: number;
}

/** The layers of a run, from the lowest up, and the radius of the square that covers them all. */
interface RunPlan<TChunk extends StagedChunk> {
    readonly layers: readonly RunLayer<TChunk>[];
    readonly reach: number;
}

/** Brings a chunk to a target that has no body. */
const passThrough = <TChunk>(chunk: TChunk): TChunk => chunk;

/**
 * Drives chunks up the ladder, one layer of the neighborhood at a time.
 *
 * Java's `ChunkGenerationTask.runUntilWait`, with one run per call to {@link generate}. To bring a
 * chunk to a status, the neighborhood has to reach that status's dependencies first, so the run
 * walks the ladder from `empty` upward and at each rung applies the step to the square of chunks
 * the accumulated dependency table sizes. Driving one chunk to `terrain` is therefore five layers
 * at radii 9, 9, 1, 1 and 0, and driving one to `full` is ten at 11, 11, 3, 3, 2, 1, 1, 0, 0, 0.
 *
 * Concurrent runs share work rather than duplicate it, because a holder keeps one promise per
 * status and the second run to reach a rung awaits the first run's promise. Nine chunks asked for
 * at once build terrain over the union of their windows, not over nine separate windows: at a
 * `full` target that is 49 terrain bodies rather than 225.
 *
 * A status with no body has nothing to run and nothing to wait for, so a run passes over it and
 * holds only the square its bodies cover. With bodies for `terrain`, `features` and `full`, a `full`
 * target takes 25 holders rather than the 529 that Java's `structure_starts` layer spans.
 *
 * The result does not depend on the order runs arrive or how many are outstanding. Every body
 * reads through {@link StepRegion}, which refuses an input the step table did not declare, and
 * nothing re-enters a rung, so a status's inputs are the same set whichever run happened to create
 * its promise.
 *
 * Each run acquires its whole neighborhood before it runs a step and releases it at the end,
 * including when a body throws. A caller that needs the chunk to stay resident afterwards acquires
 * its own reference on the holder first; otherwise the holders are dropped and the returned
 * chunk is all that survives.
 */
export class GenerationScheduler<TChunk extends StagedChunk> {
    private readonly holders: ChunkHolderMap<TChunk>;
    private readonly tasks: StepTasks<TChunk>;
    private readonly pyramid: ChunkPyramid;
    /** What a run to each target asked for so far applies. */
    private readonly plans = new Map<ChunkStatus, RunPlan<TChunk>>();

    /** @param options - The holder map, the status bodies, and optionally a pyramid to replace the generation one. */
    public constructor(options: GenerationSchedulerOptions<TChunk>) {
        this.holders = options.holders;
        this.tasks = options.tasks;
        this.pyramid = options.pyramid ?? GENERATION_PYRAMID;
    }

    /**
     * The layers a run walks for a target, from `empty` up to the target itself.
     *
     * @returns One entry per status, in ladder order, with the radius in chunks of the square that
     * layer applies its step to.
     */
    public layersFor(target: ChunkStatus): ReadonlyArray<readonly [ChunkStatus, number]> {
        const step = this.pyramid.stepTo(target);
        return CHUNK_STATUSES.slice(0, indexOfStatus(target) + 1).map(
            (status) => [status, step.accumulatedRadiusOf(status)] as const
        );
    }

    /**
     * Brings one chunk to a status, bringing its neighborhood to that status's dependencies first.
     *
     * @returns The chunk at `target`. It is the live chunk the holder owns, so a later run that
     * drives it further changes the same object.
     * @throws MissingGenerationLayerError when the step table leaves a layer below the target
     * without a radius.
     */
    public async generate(chunkX: number, chunkZ: number, target: ChunkStatus): Promise<TChunk> {
        const { layers, reach } = this.planTo(target);
        const held = this.holders.acquireSquare(chunkX, chunkZ, reach);
        try {
            for (const layer of layers) {
                const running = this.startLayer(chunkX, chunkZ, layer);
                // One barrier per layer, where Java yields on the first unsettled future and
                // reattaches. Both orders satisfy the same rule, that a layer runs only once the
                // wider layer below it has finished; this one states it in a line.
                if (running.length > 0) await Promise.all(running);
            }
            return this.holderAt(chunkX, chunkZ, target).chunkAt(target);
        } finally {
            this.holders.releaseAll(held);
        }
    }

    /**
     * The layers a run to a target applies: every status up to it that has a body, and the target
     * itself, so the chunk ends there either way.
     */
    private planTo(target: ChunkStatus): RunPlan<TChunk> {
        const known = this.plans.get(target);
        if (known !== undefined) return known;

        const layers: RunLayer<TChunk>[] = [];
        let below: ChunkStatus | null = null;
        let reach = 0;
        for (const [status, radius] of this.layersFor(target)) {
            if (radius < 0) throw new MissingGenerationLayerError(target, status);
            const task = this.tasks[status];
            if (task === undefined && status !== target) continue;
            const step = this.pyramid.stepTo(status);
            layers.push({
                step,
                radius,
                below,
                body: task === undefined ? passThrough : (chunk) => task(new StepRegion(step, chunk, this.readNeighbor))
            });
            below = status;
            reach = Math.max(reach, radius);
        }
        const plan = { layers, reach };
        this.plans.set(target, plan);
        return plan;
    }

    /**
     * Applies one layer to its square around the center.
     *
     * Most of a request's square was finished by the requests around it, and has nothing to run
     * and nothing to wait for.
     *
     * @returns The bodies started or joined.
     */
    private startLayer(
        centerX: number,
        centerZ: number,
        { step, body, below, radius }: RunLayer<TChunk>
    ): Promise<TChunk>[] {
        const status = step.targetStatus;
        const running: Promise<TChunk>[] = [];
        for (let dz = -radius; dz <= radius; dz++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const holder = this.holderAt(centerX + dx, centerZ + dz, status);
                if (!holder.hasReached(status)) running.push(holder.applyStep(step, body, below));
            }
        }
        return running;
    }

    /**
     * Reads a neighbor the step table has already allowed. An arrow so the region can carry it.
     *
     * A status with no body is reached with the last one below it that has a body, since nothing
     * runs in between.
     */
    private readonly readNeighbor = (chunkX: number, chunkZ: number, status: ChunkStatus): TChunk => {
        let produced = status;
        while (this.tasks[produced] === undefined) {
            const parent = parentOfStatus(produced);
            // No body at or below the status, so no run ever brings a chunk to it.
            if (parent === undefined) throw new ChunkNotReadyError(chunkX, chunkZ, status, undefined);
            produced = parent;
        }
        return this.holderAt(chunkX, chunkZ, status).chunkAt(produced);
    };

    private holderAt(chunkX: number, chunkZ: number, status: ChunkStatus): ChunkHolder<TChunk> {
        const holder = this.holders.get(chunkX, chunkZ);
        // Every chunk a run touches is inside the square it acquired up front, so a miss means
        // either a body read past its window or a task released a reference it did not own.
        if (holder === undefined) throw new ChunkNotReadyError(chunkX, chunkZ, status, undefined);
        return holder;
    }
}
