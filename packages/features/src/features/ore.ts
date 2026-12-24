import type { MthTrig } from '@jsprismarine/math/javaMth';
import { TRUNCATING_MTH_TRIG } from '@jsprismarine/math/javaMth';
import type { RandomSource } from '@jsprismarine/worldgen';

import { asInteger, asNumber } from '../json';
import type { BlockState } from '../world/BlockState';
import { ALL_DIRECTIONS, DIRECTION_STEPS } from '../world/BlockState';
import type { BlockNumbers, BlockPos, BulkBlockAccess, FeatureWorld, SetBlockOptions } from '../world/FeatureWorld';
import type { ConfiguredFeature } from './Feature';
import { feature } from './Feature';
import type { BlockReplacement } from './ruleTest';
import { parseBlockReplacements } from './ruleTest';
import type { FeatureParsers } from './parseContext';

const f32 = Math.fround;

/** A position the placement code moves between reads, as Java's `MutableBlockPos`. */
interface MutablePos {
    x: number;
    y: number;
    z: number;
}

/**
 * Draws whether an ore block may go where it touches air.
 *
 * `discard_chance_on_air_exposure` is drawn once per candidate position, not once per vein, and
 * only when it is strictly between zero and one. That is why `ore_coal` at 0.5 costs one draw per
 * block and `ore_coal_upper` at 0 costs none.
 */
const skipsAirCheck = (random: RandomSource, discardChanceOnAirExposure: number): boolean => {
    if (discardChanceOnAirExposure <= 0) return true;
    return discardChanceOnAirExposure < 1 && random.nextFloat() >= discardChanceOnAirExposure;
};

/**
 * Whether any of the six neighbors is air, read through one position moved to each in turn, as
 * Java's `isAdjacentToAir` moves a `MutableBlockPos`. A vein asks this for every candidate.
 */
const isAdjacentToAir = (world: FeatureWorld, position: BlockPos, neighbor: MutablePos): boolean => {
    for (const direction of ALL_DIRECTIONS) {
        const [dx, dy, dz] = DIRECTION_STEPS[direction];
        neighbor.x = position.x + dx;
        neighbor.y = position.y + dy;
        neighbor.z = position.z + dz;
        if (world.blocks.isAir(world.getBlock(neighbor))) return true;
    }
    return false;
};

/**
 * Writes the first target that may go at a position: its rule test has to match the block there,
 * and unless the air check is skipped the position must not touch air.
 */
const placeOreBlock = (
    world: FeatureWorld,
    random: RandomSource,
    targets: readonly BlockReplacement[],
    discardChanceOnAirExposure: number,
    position: BlockPos,
    neighbor: MutablePos,
    options?: SetBlockOptions
): boolean => {
    const existing = world.getBlock(position);
    for (const { target, state } of targets) {
        if (!target(world.blocks, existing, position, random)) continue;
        if (!skipsAirCheck(random, discardChanceOnAirExposure) && isAdjacentToAir(world, position, neighbor)) continue;
        world.setBlock(position, state, options);
        return true;
    }
    return false;
};

/** What a target makes of a block, in two bits. */
const REFUSES = 0;
const TAKES = 1;
/** The block's height decides, so the target is asked at each position. */
const DEPENDS = 2;
const ANSWER_BITS = 2;
const ANSWER_MASK = (1 << ANSWER_BITS) - 1;
/** Set in the answers of a block that has been tested. */
const TESTED = 1 << 30;
/** The most targets whose answers fit below {@link TESTED}. */
const MOST_NUMBERED_TARGETS = 15;

/**
 * What one ore replaces, by block number: what each target makes of a block, tested once for all of
 * the ore's veins, and the numbers of the blocks it writes.
 */
class NumberedTargets {
    private numbers: BlockNumbers | undefined;
    /** By block number, {@link TESTED} and the targets' answers, the first target lowest, or 0. */
    private answers: Int32Array = new Int32Array(0);
    /** By target, one more than its block's number, or 0 for a target that has written nothing yet. */
    private readonly written: Int32Array;

    private constructor(private readonly targets: readonly BlockReplacement[]) {
        this.written = new Int32Array(targets.length);
    }

    /** The targets of an ore by number, unless one of them draws or there are too many of them. */
    public static of(targets: readonly BlockReplacement[]): NumberedTargets | undefined {
        if (targets.length > MOST_NUMBERED_TARGETS) return undefined;
        return targets.every(({ targetState }) => targetState !== undefined) ? new NumberedTargets(targets) : undefined;
    }

    /** Starts over in a world that numbers its blocks its own way. */
    public use(numbers: BlockNumbers): void {
        if (this.numbers === numbers) return;
        this.numbers = numbers;
        this.answers.fill(0);
        this.written.fill(0);
    }

    /** What the targets make of a block, {@link ANSWER_BITS} each, the first target lowest. */
    public answersFor(world: FeatureWorld, bulk: BulkBlockAccess, number: number): number {
        const known = number < this.answers.length ? this.answers[number]! : 0;
        return (known === 0 ? this.test(world, bulk.numbers.stateOf(number), number) : known) ^ TESTED;
    }

    /** Asks a target about a block at a position. */
    public takesAt(
        world: FeatureWorld,
        bulk: BulkBlockAccess,
        random: RandomSource,
        target: number,
        number: number,
        x: number,
        y: number,
        z: number
    ): boolean {
        return this.targets[target]!.target(world.blocks, bulk.numbers.stateOf(number), { x, y, z }, random);
    }

    /** The number of the block a target writes. */
    public numberOf(bulk: BulkBlockAccess, target: number): number {
        const known = this.written[target]!;
        if (known !== 0) return known - 1;
        const number = bulk.numbers.numberOf(this.targets[target]!.state);
        this.written[target] = number + 1;
        return number;
    }

    private test(world: FeatureWorld, state: BlockState, number: number): number {
        let answers = TESTED;
        for (const [index, { targetState }] of this.targets.entries()) {
            const takes = targetState?.(world.blocks, state);
            answers |= (takes === undefined ? DEPENDS : takes ? TAKES : REFUSES) << (index * ANSWER_BITS);
        }
        if (number >= this.answers.length) {
            const longer = new Int32Array(Math.max(256, number * 2));
            longer.set(this.answers);
            this.answers = longer;
        }
        this.answers[number] = answers;
        return answers;
    }
}

/** The bits of a {@link VeinShape} cell that hold one of its three offsets. */
const CELL_BITS = 10;
const CELL_MASK = (1 << CELL_BITS) - 1;

/**
 * The cells of one ore's veins, worked out from their draws alone.
 *
 * A vein is a row of spheres along a line, with radii that swell toward the middle. Its size fixes
 * where along the line each sphere sits and the box they all fit in, and an ore places one vein
 * after another, so the numbers and the buffers are kept from one to the next.
 */
class VeinShape {
    /** How far the line reaches from the origin along x and z. */
    public readonly spreadXZ: number;
    /** The most a sphere can reach. */
    public readonly maxRadius: number;
    /** The box around a vein, which Java's own comment calls the bounding box of the whole vein. */
    public readonly sizeXZ: number;
    public readonly sizeY: number;

    /**
     * The cells {@link trace} found, each once and in the order Java comes to them. A cell is its
     * offset from the low corner of the box, x in its lowest {@link CELL_BITS} bits, then y, then z.
     */
    public readonly cells: Int32Array;
    public count = 0;

    /** Java's `BitSet` of the cells it has come to, one row of the box along z after another. */
    private readonly tested: Uint8Array;
    /** Each sphere's center and radius, four numbers a sphere. The radius of a dropped one is -1. */
    private readonly spheres: Float64Array;
    /** How far along the line each sphere sits, and what the sine makes of its drawn size there. */
    private readonly steps: Float64Array;
    private readonly swells: Float64Array;
    /** One sphere's squared distances along y and z, by the offset of a cell in the box. */
    private readonly ySquares: Float64Array;
    private readonly zSquares: Float64Array;

    public constructor(
        private readonly size: number,
        trig: MthTrig
    ) {
        this.spreadXZ = f32(size / 8);
        this.maxRadius = Math.ceil(f32(f32(f32(size / 16) * 2) + 1) / 2);
        this.sizeXZ = 2 * (Math.ceil(this.spreadXZ) + this.maxRadius);
        this.sizeY = 2 * (2 + this.maxRadius);

        this.spheres = new Float64Array(size * 4);
        this.steps = Float64Array.from({ length: size }, (_, index) => f32(index / size));
        this.swells = this.steps.map((step) => f32(trig.sin(f32(f32(Math.PI) * step)) + 1));
        this.ySquares = new Float64Array(this.sizeY);
        this.zSquares = new Float64Array(this.sizeXZ + 1);

        // A cell is at most `sizeXZ` along x and z and `sizeY - 2` along y, so its row fits.
        this.tested = new Uint8Array(this.sizeXZ * this.sizeY * (this.sizeXZ + 1));
        this.cells = new Int32Array(this.tested.length);
    }

    /**
     * Finds the cells of the vein along a line, drawing the size of each sphere.
     *
     * The discard pass runs before any cell is looked at, so the shape is decided entirely by the
     * vein's size and its draws. Cells below `lowestY` or above `highestY` are left out.
     */
    public trace(
        random: RandomSource,
        x0: number,
        x1: number,
        y0: number,
        y1: number,
        z0: number,
        z1: number,
        xStart: number,
        yStart: number,
        zStart: number,
        lowestY: number,
        highestY: number
    ): void {
        const { size, spheres, tested, sizeXZ, cells, ySquares, zSquares } = this;
        for (let index = 0; index < size; index++) {
            const step = this.steps[index]!;
            const scale = (random.nextDouble() * size) / 16;
            spheres[index * 4] = x0 + (x1 - x0) * step;
            spheres[index * 4 + 1] = y0 + (y1 - y0) * step;
            spheres[index * 4 + 2] = z0 + (z1 - z0) * step;
            spheres[index * 4 + 3] = (this.swells[index]! * scale + 1) / 2;
        }
        this.dropSwallowed();

        tested.fill(0);
        let count = 0;
        for (let index = 0; index < size; index++) {
            const radius = spheres[index * 4 + 3]!;
            if (radius < 0) continue;
            const centerX = spheres[index * 4]!;
            const centerY = spheres[index * 4 + 1]!;
            const centerZ = spheres[index * 4 + 2]!;
            const minX = Math.max(Math.floor(centerX - radius), xStart);
            const minY = Math.max(Math.floor(centerY - radius), yStart);
            const minZ = Math.max(Math.floor(centerZ - radius), zStart);
            const maxX = Math.max(Math.floor(centerX + radius), minX);
            const maxY = Math.max(Math.floor(centerY + radius), minY);
            const maxZ = Math.max(Math.floor(centerZ + radius), minZ);

            const lowY = Math.max(minY, lowestY) - yStart;
            const highY = Math.min(maxY, highestY) - yStart;
            for (let dy = lowY; dy <= highY; dy++) {
                const yd = (yStart + dy + 0.5 - centerY) / radius;
                ySquares[dy] = yd * yd;
            }
            const lowZ = minZ - zStart;
            const highZ = maxZ - zStart;
            for (let dz = lowZ; dz <= highZ; dz++) {
                const zd = (zStart + dz + 0.5 - centerZ) / radius;
                zSquares[dz] = zd * zd;
            }
            for (let dx = minX - xStart; dx <= maxX - xStart; dx++) {
                const xd = (xStart + dx + 0.5 - centerX) / radius;
                const xSquare = xd * xd;
                if (xSquare >= 1) continue;
                for (let dy = lowY; dy <= highY; dy++) {
                    const xySquare = xSquare + ySquares[dy]!;
                    if (xySquare >= 1) continue;
                    // Java's key is `dx + dy * sizeXZ` plus a multiple of `dz`, so the last column of
                    // one level shares its row with the first column of the next, and here it does too.
                    const row = (dx + dy * sizeXZ) * (sizeXZ + 1);
                    const cell = dx | (dy << CELL_BITS);
                    for (let dz = lowZ; dz <= highZ; dz++) {
                        if (xySquare + zSquares[dz]! >= 1 || tested[row + dz] === 1) continue;
                        tested[row + dz] = 1;
                        cells[count++] = cell | (dz << (2 * CELL_BITS));
                    }
                }
            }
        }
        this.count = count;
    }

    /** Drops every sphere that lies inside another. */
    private dropSwallowed(): void {
        const { size, spheres } = this;
        for (let first = 0; first < size - 1; first++) {
            const radius = spheres[first * 4 + 3]!;
            if (radius <= 0) continue;
            for (let second = first + 1; second < size; second++) {
                if (spheres[second * 4 + 3]! <= 0) continue;
                const dx = spheres[first * 4]! - spheres[second * 4]!;
                const dy = spheres[first * 4 + 1]! - spheres[second * 4 + 1]!;
                const dz = spheres[first * 4 + 2]! - spheres[second * 4 + 2]!;
                const dr = radius - spheres[second * 4 + 3]!;
                if (dr * dr <= dx * dx + dy * dy + dz * dz) continue;
                if (dr > 0) {
                    spheres[second * 4 + 3] = -1;
                } else {
                    spheres[first * 4 + 3] = -1;
                    break;
                }
            }
        }
    }
}

/** Whether the sea floor reaches `y` in any column of an inclusive box. */
const floorReaches = (
    world: FeatureWorld,
    y: number,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number
): boolean => {
    if (world.bulk !== undefined) return world.bulk.reachesHeight('OCEAN_FLOOR_WG', y, minX, minZ, maxX, maxZ);
    for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
            if (y <= world.getHeight('OCEAN_FLOOR_WG', x, z)) return true;
        }
    }
    return false;
};

/** {@link isAdjacentToAir} by number. */
const touchesAir = (bulk: BulkBlockAccess, x: number, y: number, z: number): boolean =>
    bulk.numbers.isAir(bulk.getNumber(x, y - 1, z)) ||
    bulk.numbers.isAir(bulk.getNumber(x, y + 1, z)) ||
    bulk.numbers.isAir(bulk.getNumber(x, y, z - 1)) ||
    bulk.numbers.isAir(bulk.getNumber(x, y, z + 1)) ||
    bulk.numbers.isAir(bulk.getNumber(x - 1, y, z)) ||
    bulk.numbers.isAir(bulk.getNumber(x + 1, y, z));

/** {@link placeOreBlock} by number. */
const placeNumberedBlock = (
    world: FeatureWorld,
    bulk: BulkBlockAccess,
    random: RandomSource,
    targets: NumberedTargets,
    discardChanceOnAirExposure: number,
    x: number,
    y: number,
    z: number
): boolean => {
    const number = bulk.getNumber(x, y, z);
    let answers = targets.answersFor(world, bulk, number);
    for (let target = 0; answers !== 0; target++, answers >>= ANSWER_BITS) {
        const answer = answers & ANSWER_MASK;
        if (answer === REFUSES) continue;
        if (answer === DEPENDS && !targets.takesAt(world, bulk, random, target, number, x, y, z)) continue;
        if (!skipsAirCheck(random, discardChanceOnAirExposure) && touchesAir(bulk, x, y, z)) continue;
        bulk.setNumber(x, y, z, targets.numberOf(bulk, target));
        return true;
    }
    return false;
};

/**
 * The vein-shaped ore, Java's `OreFeature`.
 *
 * It draws a line through the origin at a random horizontal angle, hangs `size` spheres along it
 * with radii that swell toward the middle, discards spheres swallowed by their neighbors, and
 * fills the union.
 */
export const ore = (
    targets: readonly BlockReplacement[],
    size: number,
    discardChanceOnAirExposure: number,
    trig: MthTrig = TRUNCATING_MTH_TRIG
): ConfiguredFeature => {
    // Made for the first vein, since a dimension never places most of the ores a server reads.
    let shape: VeinShape | undefined;
    const numbered = NumberedTargets.of(targets);

    return feature('ore', (world, random, origin) => {
        shape ??= new VeinShape(size, trig);
        const { spreadXZ, maxRadius, sizeXZ } = shape;
        const angle = f32(random.nextFloat() * Math.PI);
        const x0 = origin.x + Math.sin(angle) * spreadXZ;
        const x1 = origin.x - Math.sin(angle) * spreadXZ;
        const z0 = origin.z + Math.cos(angle) * spreadXZ;
        const z1 = origin.z - Math.cos(angle) * spreadXZ;
        const y0 = origin.y + random.nextIntBounded(3) - 2;
        const y1 = origin.y + random.nextIntBounded(3) - 2;
        const xStart = origin.x - Math.ceil(spreadXZ) - maxRadius;
        const yStart = origin.y - 2 - maxRadius;
        const zStart = origin.z - Math.ceil(spreadXZ) - maxRadius;
        if (!floorReaches(world, yStart, xStart, zStart, xStart + sizeXZ, zStart + sizeXZ)) return false;

        const highestY = world.minY + world.height - 1;
        shape.trace(random, x0, x1, y0, y1, z0, z1, xStart, yStart, zStart, world.minY, highestY);

        const { cells, count } = shape;
        const { bulk } = world;
        if (bulk !== undefined) numbered?.use(bulk.numbers);
        const neighbor: MutablePos = { x: 0, y: 0, z: 0 };
        let placedAny = false;
        for (let index = 0; index < count; index++) {
            const cell = cells[index]!;
            const x = xStart + (cell & CELL_MASK);
            const y = yStart + ((cell >> CELL_BITS) & CELL_MASK);
            const z = zStart + (cell >> (2 * CELL_BITS));
            // Java's ore writes through `BulkSectionAccess`, not `WorldGenRegion.setBlock`, so an
            // ore of magma marks nothing for post-processing.
            const placed =
                bulk !== undefined && numbered !== undefined
                    ? placeNumberedBlock(world, bulk, random, numbered, discardChanceOnAirExposure, x, y, z)
                    : placeOreBlock(world, random, targets, discardChanceOnAirExposure, { x, y, z }, neighbor, {
                          postProcess: false
                      });
            if (placed) placedAny = true;
        }
        return placedAny;
    });
};

/**
 * The loose ore, Java's `ScatteredOreFeature`.
 *
 * It makes up to `size` independent attempts, each at a position drawn from a difference of two
 * floats so the spread is triangular rather than uniform, and each capped at seven blocks from
 * the origin. Copper in the dripstone caves is the only vanilla user.
 */
export const scatteredOre = (
    targets: readonly BlockReplacement[],
    size: number,
    discardChanceOnAirExposure: number
): ConfiguredFeature =>
    feature('scattered_ore', (world, random, origin) => {
        const tries = random.nextIntBounded(size + 1);
        const neighbor: MutablePos = { x: 0, y: 0, z: 0 };

        for (let attempt = 0; attempt < tries; attempt++) {
            const spread = Math.min(attempt, 7);
            const axis = () => Math.round(f32(random.nextFloat() - random.nextFloat()) * spread);
            const position = { x: origin.x + axis(), y: origin.y + axis(), z: origin.z + axis() };
            placeOreBlock(world, random, targets, discardChanceOnAirExposure, position, neighbor);
        }
        return true;
    });

/** Reads the two ore feature types, which share a configuration shape. */
export const parseOreFeature = (
    type: string,
    raw: Record<string, unknown>,
    path: string,
    parsers: Pick<FeatureParsers, 'trig'>
): ConfiguredFeature | undefined => {
    if (type !== 'ore' && type !== 'scattered_ore') return undefined;
    const targets = parseBlockReplacements(raw['targets'], `${path}.targets`);
    const size = asInteger(raw['size'], `${path}.size`);
    const discard = asNumber(raw['discard_chance_on_air_exposure'], `${path}.discard_chance_on_air_exposure`, 0);
    return type === 'ore' ? ore(targets, size, discard, parsers.trig) : scatteredOre(targets, size, discard);
};
