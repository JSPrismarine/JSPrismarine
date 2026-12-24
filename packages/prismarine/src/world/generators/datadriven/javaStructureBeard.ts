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
import type { AquiferVolume, DensitySampler } from '@jsprismarine/worldgen';
import { DensityVolume } from '@jsprismarine/worldgen';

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
 * One weight of Java's `BEARD_KERNEL`, a 24 cubed field of bell-curve weights stored as floats.
 *
 * The weight at an offset falls off with its distance from half a block above the piece's ground,
 * which is Java's `computeBeardContribution(III)D`.
 *
 * @javaSee Beardifier.computeBeardContribution(IDI)D
 */
const beardWeight = (dx: number, dy: number, dz: number): number =>
    f(Math.exp(-(dx * dx + (dy + 0.5) * (dy + 0.5) + dz * dz) / 16));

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
    return f(value * beardWeight(dx, dy, dz));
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

/** The most blocks above or below a piece at which `bury`, `beard_box` or `encapsulate` contributes. */
const VERTICAL_REACH = BEARD_RADIUS - 1;

/** `bury` measures blocks sideways and stops at six of them. */
const BURY_RADIUS = 6;

/**
 * Every contribution pieces of one kind can make. A contribution depends on the distances from the
 * piece's sides and the height above its {@link BeardTerm.anchorY}. `beard_box` and `encapsulate`
 * also read the box's height, so each height of box has its own table.
 */
interface BeardTable {
    /** How many distances across x, and across z, the table holds, from 0. */
    readonly side: number;
    /** The height above the anchor of each column's first row. */
    readonly lowest: number;
    /** How many heights each column holds. A block outside them gets 0. */
    readonly rows: number;
    /** The contributions at `(dx * side + dz) * rows + (height - lowest)`. */
    readonly values: Float32Array;
}

const createTable = (
    side: number,
    lowest: number,
    rows: number,
    contribution: (dx: number, height: number, dz: number) => number
): BeardTable => {
    const values = new Float32Array(side * side * Math.max(0, rows));
    let index = 0;
    for (let dx = 0; dx < side; dx++) {
        for (let dz = 0; dz < side; dz++) {
            for (let row = 0; row < rows; row++) values[index++] = contribution(dx, lowest + row, dz);
        }
    }
    return { side, lowest, rows, values };
};

/** The tables built so far, by adaptation and how far the box's top lies above the anchor. */
const pieceTables = new Map<string, BeardTable>();

/**
 * The table of one adaptation, Java's `sampleValueUnchecked` for one `Rigid`.
 *
 * Each adaptation measures its vertical distance from a different place: `bury` and
 * `beard_thin` from the piece's ground, `beard_box` from the span between its ground and its
 * top, and `encapsulate` from the span of its whole box.
 *
 * @param span - How far the top of the box lies above the anchor, for the two adaptations that
 *   read it.
 * @javaSee Beardifier.sampleValueUnchecked
 */
const createPieceTable = (adaptation: Exclude<TerrainAdaptation, 'none'>, span: number): BeardTable => {
    const beyondSpan = (height: number): number => Math.max(0, Math.max(-height, height - span));
    const spanRows = span + 1 + VERTICAL_REACH * 2;
    switch (adaptation) {
        case 'bury':
            return createTable(BURY_RADIUS, -VERTICAL_REACH, VERTICAL_REACH * 2 + 1, (dx, height, dz) =>
                buryContribution(dx, f(height / 2), dz)
            );
        case 'beard_thin':
            return createTable(BEARD_RADIUS, -BEARD_RADIUS, KERNEL_SIZE, (dx, height, dz) =>
                f(beardContribution(dx, height, dz, height) * PIECE_WEIGHT)
            );
        case 'beard_box':
            return createTable(BEARD_RADIUS, -VERTICAL_REACH, spanRows, (dx, height, dz) =>
                f(beardContribution(dx, beyondSpan(height), dz, height) * PIECE_WEIGHT)
            );
        case 'encapsulate':
            return createTable(BEARD_RADIUS, -VERTICAL_REACH, spanRows, (dx, height, dz) =>
                f(buryContribution(f(dx / 2), f(beyondSpan(height) / 2), f(dz / 2)) * PIECE_WEIGHT)
            );
    }
};

let junctionTable: BeardTable | undefined;

/**
 * The table of a jigsaw junction. The kernel's offsets run from -12 to 11, and a junction reads
 * both signs of them where a piece reads only distances. Its table therefore holds distance 12 too,
 * and is filled from the negative offsets, whose contributions the positive ones share.
 */
const tableOfJunctions = (): BeardTable =>
    (junctionTable ??= createTable(BEARD_RADIUS + 1, -BEARD_RADIUS, KERNEL_SIZE, (dx, height, dz) =>
        f(beardContribution(-dx, height, -dz, height) * JUNCTION_WEIGHT)
    ));

/** One piece or junction, as its table and where in the world the table applies. */
interface BeardTerm {
    readonly table: BeardTable;
    /** The block y the table's heights are measured from. */
    readonly anchorY: number;
    /** The columns the horizontal distances are measured from. */
    readonly minX: number;
    readonly maxX: number;
    readonly minZ: number;
    readonly maxZ: number;
    /** The columns the term reaches, inclusive. Every other column gets 0 from it. */
    readonly fromX: number;
    readonly toX: number;
    readonly fromZ: number;
    readonly toZ: number;
}

/** A piece's term, or undefined for one that leaves the terrain alone. */
const termOfPiece = ({ box, groundLevelDelta, adaptation }: BeardPiece): BeardTerm | undefined => {
    if (adaptation === 'none') return undefined;
    const anchorY = adaptation === 'encapsulate' ? box.minY : box.minY + groundLevelDelta;
    const span = adaptation === 'encapsulate' || adaptation === 'beard_box' ? box.maxY - anchorY : 0;
    const key = `${adaptation}:${span}`;
    let table = pieceTables.get(key);
    if (table === undefined) {
        table = createPieceTable(adaptation, span);
        pieceTables.set(key, table);
    }
    const reach = table.side - 1;
    return {
        table,
        anchorY,
        minX: box.minX,
        maxX: box.maxX,
        minZ: box.minZ,
        maxZ: box.maxZ,
        fromX: box.minX - reach,
        toX: box.maxX + reach,
        fromZ: box.minZ - reach,
        toZ: box.maxZ + reach
    };
};

const termOfJunction = ({ sourceX, sourceGroundY, sourceZ }: BeardJunction): BeardTerm => ({
    table: tableOfJunctions(),
    anchorY: sourceGroundY,
    minX: sourceX,
    maxX: sourceX,
    minZ: sourceZ,
    maxZ: sourceZ,
    fromX: sourceX - BEARD_RADIUS,
    toX: sourceX + BEARD_RADIUS - 1,
    fromZ: sourceZ - BEARD_RADIUS,
    toZ: sourceZ + BEARD_RADIUS - 1
});

/** One term's contribution at a block. */
const contributionAt = (term: BeardTerm, x: number, y: number, z: number): number => {
    const { fromX, toX, fromZ, toZ } = term;
    if (x < fromX || x > toX || z < fromZ || z > toZ) return 0;
    const table = term.table;
    const row = y - term.anchorY - table.lowest;
    if (row < 0 || row >= table.rows) return 0;
    const dx = Math.max(0, Math.max(term.minX - x, x - term.maxX));
    const dz = Math.max(0, Math.max(term.minZ - z, z - term.maxZ));
    return table.values[(dx * table.side + dz) * table.rows + row] ?? 0;
};

/** Adds one term to every block of a volume it reaches. */
const addTerm = (term: BeardTerm, volume: DensityVolume): void => {
    const { values: contributions, side, lowest, rows } = term.table;
    const { values, minX, minY, minZ, sizeXz, sizeY } = volume;
    const bottom = term.anchorY + lowest;
    const fromY = Math.max(bottom, minY);
    const count = Math.min(bottom + rows, minY + sizeY) - fromY;
    const toX = Math.min(term.toX, minX + sizeXz - 1);
    const fromZ = Math.max(term.fromZ, minZ);
    const toZ = Math.min(term.toZ, minZ + sizeXz - 1);
    for (let x = Math.max(term.fromX, minX); x <= toX; x++) {
        const dx = Math.max(0, Math.max(term.minX - x, x - term.maxX));
        for (let z = fromZ; z <= toZ; z++) {
            const dz = Math.max(0, Math.max(term.minZ - z, z - term.maxZ));
            const from = (dx * side + dz) * rows + (fromY - bottom);
            const to = ((x - minX) * sizeXz + (z - minZ)) * sizeY + (fromY - minY);
            // The store rounds each sum to a float, as Java's float addition does.
            for (let row = 0; row < count; row++) values[to + row] = values[to + row]! + contributions[from + row]!;
        }
    }
};

/** Whether a term reaches any column of a chunk. */
const reachesColumns = (term: BeardTerm, chunk: AquiferVolume): boolean =>
    term.fromX <= chunk.maxBlockX &&
    term.toX >= chunk.minBlockX &&
    term.fromZ <= chunk.maxBlockZ &&
    term.toZ >= chunk.minBlockZ;

/**
 * The sum of the terms at every block of a chunk, between the heights they reach.
 *
 * Java sums per block, the pieces in order and then the junctions. Adding a whole term before the
 * next gives each block its contributions in that same order. A block a term does not reach gets
 * 0 from it, and skipping that addition keeps the bits, since a sum that starts at 0 is never -0.
 */
const sumOverChunk = (terms: readonly BeardTerm[], chunk: AquiferVolume): DensityVolume => {
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    const reaching = terms.filter((term) => reachesColumns(term, chunk));
    for (const { anchorY, table } of reaching) {
        minY = Math.min(minY, anchorY + table.lowest);
        maxY = Math.max(maxY, anchorY + table.lowest + table.rows - 1);
    }
    minY = Math.max(minY, chunk.minBlockY);
    const sizeY = Math.max(0, Math.min(maxY, chunk.maxBlockY) - minY + 1);
    const volume = new DensityVolume(
        chunk.minBlockX,
        sizeY === 0 ? chunk.minBlockY : minY,
        chunk.minBlockZ,
        chunk.maxBlockX - chunk.minBlockX + 1,
        sizeY
    );
    for (const term of reaching) addTerm(term, volume);
    return volume;
};

/** What {@link createBeardifier} builds for one chunk. */
export interface Beardifier {
    /** The density contribution at one block, to install as `SampleContext.beardifier`. */
    readonly sampler: DensitySampler;
    /**
     * What {@link Beardifier.sampler} answers at every block of a chunk, to install as
     * `SampleContext.beardifierVolume`. A block of the chunk outside the volume gets 0.
     */
    readonly volume: (chunk: AquiferVolume) => DensityVolume;
}

/**
 * Builds the density contribution for the pieces near one chunk.
 *
 * The terrain walk reads it at every block of a chunk, so {@link Beardifier.volume} adds the pieces
 * up one at a time, each over the blocks it reaches. {@link Beardifier.sampler} asks every piece
 * about one block, and answers for blocks outside the chunk too.
 *
 * @param pieces - Every piece whose box comes within {@link BEARD_RADIUS} of the chunk, in Java's
 *   order. The order matters, because the sum of several `float` contributions depends on it.
 * @param junctions - Junction source positions in Java's structure-piece and connection order.
 * @returns The sampler and its volume, or undefined when no structure reaches the chunk, which is
 *   the common case and the one worth not paying for.
 */
export const createBeardifier = (
    pieces: readonly BeardPiece[],
    junctions: readonly BeardJunction[] = []
): Beardifier | undefined => {
    const terms: BeardTerm[] = [];
    for (const piece of pieces) {
        const term = termOfPiece(piece);
        if (term !== undefined) terms.push(term);
    }
    for (const junction of junctions) terms.push(termOfJunction(junction));
    if (terms.length === 0) return undefined;

    return {
        sampler: (_context, x, y, z) => {
            let density = 0;
            for (let index = 0; index < terms.length; index++) {
                density = f(density + contributionAt(terms[index]!, x, y, z));
            }
            return density;
        },
        volume: (chunk) => sumOverChunk(terms, chunk)
    };
};

/** The adaptation a `worldgen/structure` document asks for. */
export const terrainAdaptationOf = (value: unknown): TerrainAdaptation =>
    value === 'bury' || value === 'beard_thin' || value === 'beard_box' || value === 'encapsulate' ? value : 'none';
