import type { DensitySampler } from './compile';
import type { DensityVolume } from './DensityVolume';

/** How many x/z columns each lazy y-independent cache indexes across each axis. */
const COLUMN_CACHE_SIDE = 32;
const COLUMN_CACHE_SHIFT = Math.log2(COLUMN_CACHE_SIDE);
const COLUMN_CACHE_SLOTS = COLUMN_CACHE_SIDE * COLUMN_CACHE_SIDE;

/** The memo slot of one compiled `cache` node: the last position it sampled and the value. */
export class CacheCell {
    public x = 0;
    public y = 0;
    public z = 0;
    public valid = false;
    public value = 0;
    private columnKeyX: Float64Array | undefined;
    private columnKeyZ: Float64Array | undefined;
    private columnFilled: Uint8Array | undefined;
    private columnValues: Float64Array | undefined;

    /** Returns a cached value or samples the y-independent density node at Java's y=0 slice. */
    public getColumnValue(context: SampleContext, input: DensitySampler, x: number, z: number): number {
        const keyX = (this.columnKeyX ??= new Float64Array(COLUMN_CACHE_SLOTS));
        const keyZ = (this.columnKeyZ ??= new Float64Array(COLUMN_CACHE_SLOTS));
        const filled = (this.columnFilled ??= new Uint8Array(COLUMN_CACHE_SLOTS));
        const values = (this.columnValues ??= new Float64Array(COLUMN_CACHE_SLOTS));
        const slot = (x & (COLUMN_CACHE_SIDE - 1)) | ((z & (COLUMN_CACHE_SIDE - 1)) << COLUMN_CACHE_SHIFT);
        if (filled[slot] === 1 && keyX[slot] === x && keyZ[slot] === z) {
            return values[slot] ?? 0;
        }

        const value = input(context, x, 0, z);
        keyX[slot] = x;
        keyZ[slot] = z;
        values[slot] = value;
        filled[slot] = 1;
        return value;
    }

    /** Drops values while retaining any lazily allocated column table. */
    public reset(): void {
        this.valid = false;
        this.columnFilled?.fill(0);
    }
}

/** How many cells of the corner lattice a {@link CornerCache} indexes across x and across z. */
const CORNER_CACHE_CELLS_XZ = 8;

/** How many cells of the corner lattice a {@link CornerCache} indexes up the y axis. */
const CORNER_CACHE_CELLS_Y = 64;

/** How far a cell index is shifted per axis to reach its slot, derived from the counts above. */
const CORNER_CACHE_SHIFT_Z = Math.log2(CORNER_CACHE_CELLS_XZ);
const CORNER_CACHE_SHIFT_Y = CORNER_CACHE_SHIFT_Z * 2;

/** The number of slots a {@link CornerCache} holds. */
const CORNER_CACHE_SLOTS = CORNER_CACHE_CELLS_XZ * CORNER_CACHE_CELLS_XZ * CORNER_CACHE_CELLS_Y;

/**
 * The cell-corner values an `interpolated` function has already computed.
 *
 * Corners sit on a regular lattice, so the slot is the cell index masked per axis rather than a
 * hash of the position. A chunk's lattice is 5 by 5 cells across and 49 up at vanilla's cell
 * size, which lands inside one window of the 8 by 8 by 64 the masks carve out, so no two
 * corners a chunk is working on can collide. A hashed index collided often enough to compute a
 * chunk's 1225 corners 6139 times, and a corner is the most expensive thing the density stack
 * does.
 *
 * The window is sized to that working set and no larger, because every `interpolated` node
 * builds one of these per chunk and the zeroing and collection of the buffers is paid per
 * chunk too. The cache is direct-mapped, so a position outside the window evicts rather than
 * grows, and the stored cell indices are compared exactly before a value is reused. Eviction
 * costs a recomputation, never an answer, because a density function tree is deterministic for
 * one context. Java fills a whole cell grid up front; this covers the same working set without
 * having to visit the chunk in Java's cell order.
 */
export class CornerCache {
    private readonly keyX = new Int32Array(CORNER_CACHE_SLOTS);
    private readonly keyY = new Int32Array(CORNER_CACHE_SLOTS);
    private readonly keyZ = new Int32Array(CORNER_CACHE_SLOTS);
    private readonly filled = new Uint8Array(CORNER_CACHE_SLOTS);
    private readonly values = new Float64Array(CORNER_CACHE_SLOTS);

    /**
     * Returns the corner value, computing it through `input` when the slot does not hold it.
     *
     * @param cellX - The corner's lattice index across x, which is `x / cellSizeXz`. The caller
     *   already has it, and passing it keeps the division out of this path.
     */
    public getOrCompute(
        context: SampleContext,
        input: DensitySampler,
        cellX: number,
        cellY: number,
        cellZ: number,
        x: number,
        y: number,
        z: number
    ): number {
        const slot =
            (cellX & (CORNER_CACHE_CELLS_XZ - 1)) |
            ((cellZ & (CORNER_CACHE_CELLS_XZ - 1)) << CORNER_CACHE_SHIFT_Z) |
            ((cellY & (CORNER_CACHE_CELLS_Y - 1)) << CORNER_CACHE_SHIFT_Y);
        if (
            this.filled[slot] === 1 &&
            this.keyX[slot] === cellX &&
            this.keyY[slot] === cellY &&
            this.keyZ[slot] === cellZ
        ) {
            return this.values[slot] ?? 0;
        }

        const value = input(context, x, y, z);
        this.keyX[slot] = cellX;
        this.keyY[slot] = cellY;
        this.keyZ[slot] = cellZ;
        this.values[slot] = value;
        this.filled[slot] = 1;
        return value;
    }

    /** Drops every memoized corner. */
    public clear(): void {
        this.filled.fill(0);
    }
}

/**
 * The per-chunk state a compiled density function tree reads while sampling.
 *
 * Java keeps the same split: the function tree is immutable and shared across chunks and
 * threads, and everything mutable or chunk-specific lives here. The three overrides are the
 * seams the world blender and the structure beard hook into.
 */
export class SampleContext {
    /** Enabled only while a caller walks complete interpolation cells in cell-major order. */
    public interpolationBuffersEnabled = false;
    /**
     * Replaces `blend_alpha`, which is 1 outside a blending region. The world blender sets it
     * when a chunk borders terrain generated by an older version. This hook must be independent
     * of y, matching Java's horizontal blending value, because density caches may share it down
     * a column.
     */
    public blendAlpha: DensitySampler | undefined;
    /**
     * Replaces `blend_offset`, which is 0 outside a blending region. This hook must be
     * independent of y so a cache can safely reuse its value down a column.
     */
    public blendOffset: DensitySampler | undefined;
    /** Replaces `beardifier`, which is 0 where no structure pushes terrain around. */
    public beardifier: DensitySampler | undefined;
    /**
     * What {@link SampleContext.beardifier} answers at every block of the chunk a terrain walk
     * fills, for the walk to read in place of a call per block, which keeps its cells on the native
     * fill. Undefined makes the walk ask the sampler, which it also does where a function samples
     * the beardifier outside the walk's own cells.
     */
    public beardifierVolume: DensityVolume | undefined;
    /** Post-processes `blend_density`, which is the identity outside a blending region. */
    public blendDensity: ((x: number, y: number, z: number, density: number) => number) | undefined;

    /**
     * The eight corners of each `interpolated` node's current cell, eight doubles per node id,
     * ordered x fastest, then y, then z.
     *
     * Public and flat because the compiled closure reads it on every sample;
     * {@link SampleContext.interpolationCell} is the only thing that may resize it, so a caller
     * reads the field after that call rather than holding it across one.
     */
    public interpolationCorners = new Float64Array(0);

    /**
     * The current horizontal interpolation stage per node id: one x-in-cell key followed by
     * the four x-interpolated corner values. The key is invalidated when
     * {@link SampleContext.interpolationCell} moves to another cell.
     */
    public interpolationXCache = new Float64Array(0);

    /**
     * A 16-slot, direct-mapped cache for the y-interpolated corner pairs, 5 doubles per slot:
     * cell version, x offset, y offset, and two values. Exact keys make collisions recompute.
     */
    public interpolationYCache = new Float64Array(0);

    /** The current interpolation-cell version per node id, used to invalidate y-stage entries. */
    public interpolationCellVersions = new Uint32Array(0);

    private readonly cells: CacheCell[] = [];
    private readonly cornerCaches: CornerCache[] = [];
    private interpolationCellBuffers: (Float64Array | undefined)[] = [];
    private interpolationBufferOrigins = new Float64Array(0);
    private interpolationBufferFilled = new Uint8Array(0);
    /** The current cell origin per node id, three doubles each, NaN while no cell is current. */
    private cellOrigins = new Float64Array(0);

    /** Returns the memo slot a compiled `cache` node owns, creating it on first use. */
    public cell(id: number): CacheCell {
        const existing = this.cells[id];
        if (existing) return existing;
        const created = new CacheCell();
        this.cells[id] = created;
        return created;
    }

    /** Returns the corner cache a compiled `interpolated` node fills, creating it on first use. */
    public cornerCache(id: number): CornerCache {
        const existing = this.cornerCaches[id];
        if (existing) return existing;
        const created = new CornerCache();
        this.cornerCaches[id] = created;
        return created;
    }

    /**
     * Makes one interpolation cell current and says whether its corners are already in place.
     *
     * @returns True when {@link SampleContext.interpolationCorners} still holds this cell's
     *   eight corners, false when the caller has to write them. A false answer has already
     *   recorded the new origin, so the next sample inside the cell gets a true one.
     */
    public interpolationCell(id: number, x: number, y: number, z: number): boolean {
        const origin = id * 3;
        if (origin + 3 > this.cellOrigins.length) this.growInterpolation(id);
        // NaN compares false against every coordinate, which is what makes an untouched slot
        // and a reset one both report a miss without a separate validity flag.
        if (
            this.cellOrigins[origin] === x &&
            this.cellOrigins[origin + 1] === y &&
            this.cellOrigins[origin + 2] === z
        ) {
            return true;
        }

        this.cellOrigins[origin] = x;
        this.cellOrigins[origin + 1] = y;
        this.cellOrigins[origin + 2] = z;
        this.interpolationXCache[id * 5] = Number.NaN;

        let version = (this.interpolationCellVersions[id] ?? 0) + 1;
        if (version > 0xffff_ffff) {
            version = 1;
            const cacheBase = id * 80;
            for (let slot = 0; slot < 16; slot++) this.interpolationYCache[cacheBase + slot * 5] = 0;
        }
        this.interpolationCellVersions[id] = version;
        return false;
    }

    /** Returns a filled node buffer value when its cell origin still matches the query. */
    public interpolationBufferValue(id: number, x: number, y: number, z: number, index: number): number | undefined {
        const origin = id * 3;
        if (
            this.interpolationBufferFilled[id] === 1 &&
            this.interpolationBufferOrigins[origin] === x &&
            this.interpolationBufferOrigins[origin + 1] === y &&
            this.interpolationBufferOrigins[origin + 2] === z
        ) {
            return this.interpolationCellBuffers[id]?.[index];
        }
        return undefined;
    }

    /** The node's cell buffer when it holds the cell whose origin is given, or undefined. */
    public filledInterpolationBuffer(id: number, x: number, y: number, z: number): Float64Array | undefined {
        const origin = id * 3;
        if (
            this.interpolationBufferFilled[id] === 1 &&
            this.interpolationBufferOrigins[origin] === x &&
            this.interpolationBufferOrigins[origin + 1] === y &&
            this.interpolationBufferOrigins[origin + 2] === z
        ) {
            return this.interpolationCellBuffers[id];
        }
        return undefined;
    }

    /** Returns a reusable cell output buffer, allocating it on the node's first cell. */
    public interpolationBuffer(id: number, valueCount: number): Float64Array {
        if (id >= this.interpolationCellBuffers.length) this.growInterpolation(id);
        const existing = this.interpolationCellBuffers[id];
        if (existing !== undefined && existing.length === valueCount) return existing;

        const created = new Float64Array(valueCount);
        this.interpolationCellBuffers[id] = created;
        this.interpolationBufferFilled[id] = 0;
        return created;
    }

    /** Records a cell origin only after its output buffer has been filled completely. */
    public markInterpolationBufferFilled(id: number, x: number, y: number, z: number): void {
        const origin = id * 3;
        this.interpolationBufferOrigins[origin] = x;
        this.interpolationBufferOrigins[origin + 1] = y;
        this.interpolationBufferOrigins[origin + 2] = z;
        this.interpolationBufferFilled[id] = 1;
    }

    /**
     * Drops every memoized value.
     *
     * A caller that walks more than one chunk with one context has to do this between them,
     * or the corner caches keep serving the previous chunk's working set.
     */
    public reset(): void {
        // A reset starts a fresh chunk walk; its caller re-enables buffering only when cell order is guaranteed.
        this.interpolationBuffersEnabled = false;
        // Density node ids can leave holes in these sparse slot arrays; Array iteration yields
        // undefined for holes, so only reset slots that were allocated by a sampler.
        for (const cell of this.cells) cell?.reset();
        for (const cache of this.cornerCaches) cache?.clear();
        this.cellOrigins.fill(Number.NaN);
        this.interpolationBufferFilled.fill(0);
    }

    /** Widens the interpolation buffers to hold `id`, keeping what the earlier ids held. */
    private growInterpolation(id: number): void {
        const count = id + 1;
        const corners = new Float64Array(count * 8);
        corners.set(this.interpolationCorners);
        this.interpolationCorners = corners;

        const origins = new Float64Array(count * 3).fill(Number.NaN);
        origins.set(this.cellOrigins);
        this.cellOrigins = origins;

        const xCache = new Float64Array(count * 5).fill(Number.NaN);
        xCache.set(this.interpolationXCache);
        this.interpolationXCache = xCache;

        const yCache = new Float64Array(count * 80);
        yCache.set(this.interpolationYCache);
        this.interpolationYCache = yCache;

        const versions = new Uint32Array(count);
        versions.set(this.interpolationCellVersions);
        this.interpolationCellVersions = versions;

        const bufferOrigins = new Float64Array(count * 3).fill(Number.NaN);
        bufferOrigins.set(this.interpolationBufferOrigins);
        this.interpolationBufferOrigins = bufferOrigins;

        const bufferFilled = new Uint8Array(count);
        bufferFilled.set(this.interpolationBufferFilled);
        this.interpolationBufferFilled = bufferFilled;

        const buffers = new Array<Float64Array | undefined>(count);
        for (let index = 0; index < this.interpolationCellBuffers.length; index++) {
            buffers[index] = this.interpolationCellBuffers[index];
        }
        this.interpolationCellBuffers = buffers;
    }
}
