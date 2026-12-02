/**
 * Terrain adaptation: how a structure pushes the land around it before the land exists.
 *
 * Java's `Beardifier` is a density function the noise router reads while a chunk's terrain is
 * sampled. Each structure piece near the chunk adds a contribution, so a village flattens the
 * hillside it stands on and an ancient city hollows the rock around it. Without it a village
 * lands on whatever the noise happened to make and half of it is buried.
 *
 * 29 of the 52 structures ask for it, through the `terrain_adaptation` field: 25 `beard_thin`,
 * 2 `bury`, one `beard_box` and one `encapsulate`.
 *
 * Java also beards the jigsaw junctions, the points where two village pieces meet, at 0.4 of a
 * piece's weight.
 */
import type { BoundingBox, JigsawJunction } from '@jsprismarine/structures';
import type { DensitySampler } from '@jsprismarine/worldgen';

/** The four `terrain_adaptation` values Java registers, plus the `none` every other structure has. */
export type TerrainAdaptation = 'none' | 'bury' | 'beard_thin' | 'beard_box' | 'encapsulate';

/** One structure piece the terrain is adapted around. */
export interface BeardPiece {
    readonly box: BoundingBox;
    /** How far above the piece's floor its ground sits, Java's `getGroundLevelDelta`. */
    readonly groundLevelDelta: number;
    readonly adaptation: TerrainAdaptation;
}

/** A jigsaw junction Java includes as a smaller beard contribution. */
export type BeardJunction = JigsawJunction;

/** How far from a piece the adaptation reaches. */
export const BEARD_RADIUS = 12;

const KERNEL_SIZE = BEARD_RADIUS * 2;

/** The two words of a double, for {@link fastInverseSqrt}: the high word at 0, the low at 4. */
const bitsView = new DataView(new ArrayBuffer(8));

/** The high and low words of Java's `0x5FE6EB50C7B537AAL`, the trick's magic number. */
const MAGIC_HIGH = 0x5fe6eb50;
const MAGIC_LOW = 0xc7b537aa;

/**
 * Java's `Mth.fastInvSqrt`: the Quake trick with one Newton step.
 *
 * Reproduced rather than replaced by `1 / Math.sqrt(x)` because its answer is about four
 * decimal digits accurate, and the kernel it builds decides where the terrain under a village
 * ends up.
 *
 * @javaSource Mth.fastInvSqrt
 */
export const fastInverseSqrt = (value: number): number => {
    bitsView.setFloat64(0, value);
    // Java's `0x5FE6EB50C7B537AAL - (Double.doubleToRawLongBits(x) >> 1)` on two 32-bit words,
    // because a BigInt per call allocated on every density sample near a structure. The value is
    // a non-negative distance, so its sign bit is clear and the shift brings in a zero; the magic
    // number is larger than any shifted finite double, so the difference never wraps.
    const high = bitsView.getUint32(0);
    const low = bitsView.getUint32(4);
    const shiftedHigh = high >>> 1;
    const shiftedLow = ((low >>> 1) | (high << 31)) >>> 0;
    const borrow = shiftedLow > MAGIC_LOW ? 1 : 0;
    bitsView.setUint32(0, (MAGIC_HIGH - shiftedHigh - borrow) >>> 0);
    bitsView.setUint32(4, (MAGIC_LOW - shiftedLow) >>> 0);
    const estimate = bitsView.getFloat64(0);
    return estimate * (1.5 - 0.5 * value * estimate * estimate);
};

const f = Math.fround;

/**
 * Java's `BEARD_KERNEL`, a 24 cubed field of bell-curve weights built once and stored as floats.
 *
 * The weight at an offset falls off with its distance from half a block above the piece's ground,
 * which is Java's `computeBeardContribution(III)D`.
 *
 * @javaSee Beardifier.computeBeardContribution(IDI)D
 */
const BEARD_KERNEL = (() => {
    const kernel = new Float32Array(KERNEL_SIZE * KERNEL_SIZE * KERNEL_SIZE);
    for (let y = 0; y < KERNEL_SIZE; y++) {
        for (let z = 0; z < KERNEL_SIZE; z++) {
            for (let x = 0; x < KERNEL_SIZE; x++) {
                const dx = x - BEARD_RADIUS;
                const dy = y - BEARD_RADIUS + 0.5;
                const dz = z - BEARD_RADIUS;
                kernel[y * KERNEL_SIZE * KERNEL_SIZE + z * KERNEL_SIZE + x] = Math.exp(
                    -(dx * dx + dy * dy + dz * dz) / 16
                );
            }
        }
    }
    return kernel;
})();

/**
 * Java's `getBeardContribution`: the kernel weight at an offset, signed by the height above the
 * ground.
 *
 * The kernel is looked up at `dy`, but the sign and size come from `yToGround`. The two are the
 * same for `beard_thin` and a junction. A `beard_box` piece passes its distance from the box as
 * `dy`, so the full weight reaches the whole height of the box, while the height above its
 * ground still decides whether that weight fills or clears.
 *
 * Java works in `float` here, and so does this, because the sum sits on the zero line that
 * decides which blocks are solid.
 *
 * @javaSource Beardifier.getBeardContribution
 */
const beardContribution = (dx: number, dy: number, dz: number, yToGround: number): number => {
    const i = dx + BEARD_RADIUS;
    const j = dy + BEARD_RADIUS;
    const k = dz + BEARD_RADIUS;
    if (i < 0 || i >= KERNEL_SIZE || j < 0 || j >= KERNEL_SIZE || k < 0 || k >= KERNEL_SIZE) return 0;

    const above = f(yToGround + 0.5);
    const distanceSquared = f(f(f(dx * dx) + f(above * above)) + f(dz * dz));
    const value = f(f(-above * f(fastInverseSqrt(f(distanceSquared / 2)))) / 2);
    return f(value * (BEARD_KERNEL[j * KERNEL_SIZE * KERNEL_SIZE + k * KERNEL_SIZE + i] ?? 0));
};

/**
 * Java's `getBuryContribution`: full inside the piece, falling to nothing six units out.
 *
 * @javaSource Beardifier.getBuryContribution
 */
const buryContribution = (x: number, y: number, z: number): number => {
    const distanceSquared = f(f(f(x * x) + f(y * y)) + f(z * z));
    return distanceSquared >= 36 ? 0 : f(1 - f(f(Math.sqrt(distanceSquared)) / 6));
};

/** Java's `0.8F`, the weight of every adaptation but `bury`. */
const PIECE_WEIGHT = f(0.8);

/** Java's `0.4F`, the weight of a jigsaw junction. */
const JUNCTION_WEIGHT = f(0.4);

/**
 * One piece's contribution at a block, Java's `sampleValueUnchecked` for one `Rigid`.
 *
 * Each adaptation measures its vertical distance from a different place: `bury` and
 * `beard_thin` from the piece's ground, `beard_box` from the span between its ground and its
 * top, and `encapsulate` from the span of its whole box.
 *
 * @javaSee Beardifier.sampleValueUnchecked
 */
const pieceContribution = (piece: BeardPiece, x: number, y: number, z: number): number => {
    const box = piece.box;
    const dx = Math.max(0, Math.max(box.minX - x, x - box.maxX));
    const dz = Math.max(0, Math.max(box.minZ - z, z - box.maxZ));
    const groundY = box.minY + piece.groundLevelDelta;
    const yToGround = y - groundY;

    switch (piece.adaptation) {
        case 'none':
            return 0;
        case 'bury':
            return buryContribution(dx, f(yToGround / 2), dz);
        case 'beard_thin':
            return f(beardContribution(dx, yToGround, dz, yToGround) * PIECE_WEIGHT);
        case 'beard_box':
            return f(
                beardContribution(dx, Math.max(0, Math.max(groundY - y, y - box.maxY)), dz, yToGround) * PIECE_WEIGHT
            );
        case 'encapsulate':
            return f(
                buryContribution(f(dx / 2), f(Math.max(0, Math.max(box.minY - y, y - box.maxY)) / 2), f(dz / 2)) *
                    PIECE_WEIGHT
            );
    }
};

/**
 * The side of one bucket of the column index {@link createBeardifier} builds, as a power of
 * two so a column's bucket is a shift.
 *
 * Four blocks matches the density stack's horizontal cell size, so one bucket covers a whole
 * cell's worth of columns.
 */
const BUCKET_SHIFT = 2;

const BUCKET_SIZE = 1 << BUCKET_SHIFT;

/**
 * Builds the density contribution for the pieces near one chunk.
 *
 * This sampler is the right operand of the top-level add in the overworld's `final_density`, so
 * it runs on all 98304 samples of a chunk and its per-sample cost is multiplied by that. The
 * pieces are therefore indexed by column: every adaptation's contribution is exactly zero once
 * the column is more than {@link BEARD_RADIUS} from the piece's box in x or in z, so a sample
 * only has to visit the pieces whose reach covers its own bucket. The index preserves the order
 * the pieces were given in, because the sum of several `float` contributions depends on it.
 *
 * @param pieces - Every piece whose box comes within {@link BEARD_RADIUS} of the chunk. Pieces
 *   further away contribute nothing, so filtering before building this is what keeps the per
 *   block cost proportional to what is actually nearby.
 * @param junctions - Junction source positions in Java's structure-piece and connection order.
 * @returns The sampler and its reach, or undefined when no structure reaches the chunk, which is
 *   the common case and the one worth not paying for.
 */
export const createBeardifier = (
    pieces: readonly BeardPiece[],
    junctions: readonly BeardJunction[] = []
): Beardifier | undefined => {
    if (pieces.length === 0 && junctions.length === 0) return undefined;

    const pieceIndex = pieces.length === 0 ? undefined : indexByColumn(pieces.map((piece) => piece.box));
    const junctionIndex =
        junctions.length === 0
            ? undefined
            : indexByColumn(
                  junctions.map((junction) => ({
                      minX: junction.sourceX,
                      maxX: junction.sourceX,
                      minZ: junction.sourceZ,
                      maxZ: junction.sourceZ
                  }))
              );

    const sampler: DensitySampler = (_context, x, y, z) => {
        let density = 0;

        if (pieceIndex !== undefined) {
            const bucket = bucketAt(pieceIndex, x, z);
            if (bucket !== undefined) {
                const end = pieceIndex.starts[bucket + 1] ?? 0;
                for (let slot = pieceIndex.starts[bucket] ?? 0; slot < end; slot++) {
                    const piece = pieces[pieceIndex.members[slot] ?? 0];
                    if (piece === undefined) continue;

                    density = f(density + pieceContribution(piece, x, y, z));
                }
            }
        }

        if (junctionIndex !== undefined) {
            const bucket = bucketAt(junctionIndex, x, z);
            if (bucket !== undefined) {
                const end = junctionIndex.starts[bucket + 1] ?? 0;
                for (let slot = junctionIndex.starts[bucket] ?? 0; slot < end; slot++) {
                    const junction = junctions[junctionIndex.members[slot] ?? 0];
                    if (junction === undefined) continue;

                    const dy = y - junction.sourceGroundY;
                    density = f(
                        density +
                            f(beardContribution(x - junction.sourceX, dy, z - junction.sourceZ, dy) * JUNCTION_WEIGHT)
                    );
                }
            }
        }

        return density;
    };

    return {
        sampler,
        reaches: (minX, maxX, minZ, maxZ) =>
            (pieceIndex !== undefined && indexReaches(pieceIndex, minX, maxX, minZ, maxZ)) ||
            (junctionIndex !== undefined && indexReaches(junctionIndex, minX, maxX, minZ, maxZ))
    };
};

/** What {@link createBeardifier} builds for one chunk. */
export interface Beardifier {
    /** The density contribution, to install as `SampleContext.beardifier`. */
    readonly sampler: DensitySampler;
    /**
     * Whether any piece or junction reaches a block in these columns. Where none does,
     * {@link Beardifier.sampler} is exactly 0 at every height, so the terrain there is the
     * terrain of a chunk no structure reaches. Install as `SampleContext.beardifierReaches`.
     */
    readonly reaches: (minX: number, maxX: number, minZ: number, maxZ: number) => boolean;
}

/** Whether any bucket over a column range holds a member. */
const indexReaches = (index: BeardColumnIndex, minX: number, maxX: number, minZ: number, maxZ: number): boolean => {
    const firstX = Math.max(0, (minX - index.minX) >> BUCKET_SHIFT);
    const lastX = Math.min(index.bucketsX - 1, (maxX - index.minX) >> BUCKET_SHIFT);
    const firstZ = Math.max(0, (minZ - index.minZ) >> BUCKET_SHIFT);
    const lastZ = Math.min(index.bucketsZ - 1, (maxZ - index.minZ) >> BUCKET_SHIFT);
    for (let bucketX = firstX; bucketX <= lastX; bucketX++) {
        for (let bucketZ = firstZ; bucketZ <= lastZ; bucketZ++) {
            const bucket = bucketX * index.bucketsZ + bucketZ;
            if ((index.starts[bucket + 1] ?? 0) > (index.starts[bucket] ?? 0)) return true;
        }
    }
    return false;
};

/** The column index {@link createBeardifier} reads, in compressed sparse row form. */
interface BeardColumnIndex {
    /** The lowest block x any piece reaches, which is the index's origin. */
    readonly minX: number;
    /** The lowest block z any piece reaches. */
    readonly minZ: number;
    readonly bucketsX: number;
    readonly bucketsZ: number;
    /** Where each bucket's run of members begins, with one extra entry for the end. */
    readonly starts: Int32Array;
    /** The piece indices, each bucket's run ascending so the sum keeps its order. */
    readonly members: Int32Array;
}

/** The horizontal bounds used to put a piece or point into nearby column buckets. */
interface ColumnBounds {
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
}

/** Returns the bucket that contains a sample, or undefined when it lies outside the index. */
const bucketAt = (index: BeardColumnIndex, x: number, z: number): number | undefined => {
    const bucketX = (x - index.minX) >> BUCKET_SHIFT;
    const bucketZ = (z - index.minZ) >> BUCKET_SHIFT;
    if (bucketX < 0 || bucketX >= index.bucketsX || bucketZ < 0 || bucketZ >= index.bucketsZ) return undefined;
    return bucketX * index.bucketsZ + bucketZ;
};

/**
 * Buckets piece bounds or junction points by the columns their kernels reach.
 *
 * A piece's reach is its box grown by {@link BEARD_RADIUS} horizontally; a junction's reach is
 * the same radius around its source point. The beard kernel is zero outside that cube, and both
 * `bury` and `encapsulate` fall to zero at a shorter distance than it.
 */
const indexByColumn = (bounds: readonly ColumnBounds[]): BeardColumnIndex => {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    for (const bound of bounds) {
        minX = Math.min(minX, bound.minX - BEARD_RADIUS);
        maxX = Math.max(maxX, bound.maxX + BEARD_RADIUS);
        minZ = Math.min(minZ, bound.minZ - BEARD_RADIUS);
        maxZ = Math.max(maxZ, bound.maxZ + BEARD_RADIUS);
    }

    const originX = Math.floor(minX / BUCKET_SIZE) * BUCKET_SIZE;
    const originZ = Math.floor(minZ / BUCKET_SIZE) * BUCKET_SIZE;
    const bucketsX = ((maxX - originX) >> BUCKET_SHIFT) + 1;
    const bucketsZ = ((maxZ - originZ) >> BUCKET_SHIFT) + 1;

    const starts = new Int32Array(bucketsX * bucketsZ + 1);
    const span = (bound: ColumnBounds): readonly [number, number, number, number] => [
        (bound.minX - BEARD_RADIUS - originX) >> BUCKET_SHIFT,
        (bound.maxX + BEARD_RADIUS - originX) >> BUCKET_SHIFT,
        (bound.minZ - BEARD_RADIUS - originZ) >> BUCKET_SHIFT,
        (bound.maxZ + BEARD_RADIUS - originZ) >> BUCKET_SHIFT
    ];

    for (const bound of bounds) {
        const [firstX, lastX, firstZ, lastZ] = span(bound);
        for (let bucketX = firstX; bucketX <= lastX; bucketX++) {
            for (let bucketZ = firstZ; bucketZ <= lastZ; bucketZ++) {
                const next = bucketX * bucketsZ + bucketZ + 1;
                starts[next] = (starts[next] ?? 0) + 1;
            }
        }
    }
    for (let bucket = 0; bucket < starts.length - 1; bucket++) {
        starts[bucket + 1] = (starts[bucket + 1] ?? 0) + (starts[bucket] ?? 0);
    }

    const cursor = Int32Array.from(starts.subarray(0, starts.length - 1));
    const members = new Int32Array(starts[starts.length - 1] ?? 0);
    for (const [order, bound] of bounds.entries()) {
        const [firstX, lastX, firstZ, lastZ] = span(bound);
        for (let bucketX = firstX; bucketX <= lastX; bucketX++) {
            for (let bucketZ = firstZ; bucketZ <= lastZ; bucketZ++) {
                const bucket = bucketX * bucketsZ + bucketZ;
                const slot = cursor[bucket] ?? 0;
                cursor[bucket] = slot + 1;
                members[slot] = order;
            }
        }
    }

    return { minX: originX, minZ: originZ, bucketsX, bucketsZ, starts, members };
};

/** The adaptation a `worldgen/structure` document asks for. */
export const terrainAdaptationOf = (value: unknown): TerrainAdaptation =>
    value === 'bury' || value === 'beard_thin' || value === 'beard_box' || value === 'encapsulate' ? value : 'none';
