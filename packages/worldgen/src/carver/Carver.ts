import type { BiomeResolver } from '../biome/BiomeSource';
import { typeName } from '../identifier';
import { f32 } from '../math';
import { LegacyRandomSource } from '../random/LegacyRandomSource';
import type { RandomSource } from '../random/RandomSource';
import { asLong } from '../random/randomSupport';
import type { WorldGenerationContext } from '../surface/VerticalAnchor';
import type { CanyonWidths, CarvePlan } from './CarvePlan';
import { CarvePlanRecorder } from './CarvePlan';
import type { CarverOutput } from './CarvingMask';
import type { FloatProvider, HeightProvider, IntProvider } from './providers';
import {
    parseFloatProvider,
    parseHeightProvider,
    parseIntProvider,
    sampleFloat,
    sampleHeight,
    sampleInt
} from './providers';
import type { MthTrig } from '@jsprismarine/math/javaMth';
import { mthTrig, ROUNDING_MTH_TRIG, TRUNCATING_MTH_TRIG } from '@jsprismarine/math/javaMth';
import { randomBetween } from './trig';
import { asObject, number } from '../json';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/** How many chunks away from the target chunk a carver can start, in each direction. */
export const CARVER_RANGE = 4;

/** How far a tunnel walks before it gives up, in blocks. */
const MAX_TUNNEL_DISTANCE = (CARVER_RANGE * 2 - 1) * 16;

/** A `minecraft:cave` carver, which digs rooms and branching tunnels. */
export interface CaveCarverConfig {
    /** The carver type. */
    readonly type: 'cave';
    /** The chance a chunk starts one of these at all. */
    readonly probability: number;
    /** Where a cave starts vertically. */
    readonly y: HeightProvider;
    /** How many caves one starting chunk digs. */
    readonly count: IntProvider;
    /** How wide a tunnel is at its middle. */
    readonly thickness: FloatProvider;
    /** Whether one tunnel in ten gets a randomly widened thickness. */
    readonly weirdThicknessBias: boolean;
    /** How tall a room is relative to its width. */
    readonly roomVerticalRadiusMultiplier: FloatProvider;
    /** A per-cave factor on every tunnel's width. */
    readonly horizontalRadiusMultiplier: FloatProvider;
    /** A per-cave factor on every tunnel's height. */
    readonly verticalRadiusMultiplier: FloatProvider;
    /** A factor on the first tunnel's height, which the nether raises to five. */
    readonly startVerticalRadiusMultiplier: FloatProvider;
    /** How much of the bottom of a tunnel stays solid, as a fraction of its height. */
    readonly floorLevel: FloatProvider;
    /** Set when the target reads 26.4's rounding `Mth.sin` and `Mth.cos`; see `SINCE_ROUNDED_MTH_TRIG` in `@jsprismarine/math/javaMth`. */
    readonly roundedTrig?: true;
}

/** The shape fields of a `minecraft:canyon` carver. */
export interface CanyonShape {
    /** A factor on how far the canyon walks. */
    readonly distanceFactor: FloatProvider;
    /** How wide the canyon is at its middle. */
    readonly thickness: FloatProvider;
    /** One step in this many changes the wall width, so a higher value is smoother. */
    readonly widthSmoothness: number;
    /** A per-step factor on the width. */
    readonly horizontalRadiusFactor: FloatProvider;
    /** The height factor applied along the whole canyon. */
    readonly verticalRadiusDefaultFactor: number;
    /** The extra height factor applied at the canyon's middle. */
    readonly verticalRadiusCenterFactor: number;
    /** How tall the canyon is relative to its width. */
    readonly yScale: FloatProvider;
}

/** A `minecraft:canyon` carver, which digs one long ravine. */
export interface CanyonCarverConfig {
    /** The carver type. */
    readonly type: 'canyon';
    /** The chance a chunk starts one of these at all. */
    readonly probability: number;
    /** Where the canyon starts vertically. */
    readonly y: HeightProvider;
    /** The initial pitch of the canyon. */
    readonly verticalRotation: FloatProvider;
    /** The shape fields. */
    readonly shape: CanyonShape;
    /** Set when the target reads 26.4's rounding `Mth.sin` and `Mth.cos`; see `SINCE_ROUNDED_MTH_TRIG` in `@jsprismarine/math/javaMth`. */
    readonly roundedTrig?: true;
}

/** Either carver type 26.3 registers. */
export type CarverConfig = CaveCarverConfig | CanyonCarverConfig;

const optionalFloatProvider = (value: unknown, path: string, fallback: number): FloatProvider =>
    value === undefined ? { type: 'constant', value: f32(fallback) } : parseFloatProvider(value, path);

/** The release trig a carver walks with. A flag rather than the functions keeps the config plain data. */
const trigOf = (config: CarverConfig): MthTrig => (config.roundedTrig ? ROUNDING_MTH_TRIG : TRUNCATING_MTH_TRIG);

/**
 * Reads one `worldgen/carver` document.
 *
 * 26.3 flattened the `config` object the older schema wrapped these fields in, so a loader
 * written against 1.21 data does not read this.
 *
 * @param dataVersion - The target release's data version, which picks the release's `Mth.sin` and
 *   `Mth.cos`; undefined reads as the oldest release.
 * @throws When the type is unknown or a field is missing.
 */
export const parseCarver = (source: unknown, path = '<carver>', dataVersion?: number): CarverConfig => {
    const raw = asObject(source, path);
    const type = typeName(raw['type']);
    const trig = mthTrig(dataVersion) === ROUNDING_MTH_TRIG ? ({ roundedTrig: true } as const) : {};
    if (type === 'cave') {
        return {
            type: 'cave',
            probability: f32(number(raw['probability'], `${path}.probability`)),
            y: parseHeightProvider(raw['y'], `${path}.y`),
            count: parseIntProvider(raw['count'], `${path}.count`),
            thickness: parseFloatProvider(raw['thickness'], `${path}.thickness`),
            weirdThicknessBias: raw['weird_thickness_bias'] === true,
            roomVerticalRadiusMultiplier: parseFloatProvider(
                raw['room_vertical_radius_multiplier'],
                `${path}.room_vertical_radius_multiplier`
            ),
            horizontalRadiusMultiplier: parseFloatProvider(
                raw['horizontal_radius_multiplier'],
                `${path}.horizontal_radius_multiplier`
            ),
            verticalRadiusMultiplier: parseFloatProvider(
                raw['vertical_radius_multiplier'],
                `${path}.vertical_radius_multiplier`
            ),
            startVerticalRadiusMultiplier: optionalFloatProvider(
                raw['start_vertical_radius_multiplier'],
                `${path}.start_vertical_radius_multiplier`,
                1
            ),
            floorLevel: parseFloatProvider(raw['floor_level'], `${path}.floor_level`),
            ...trig
        };
    }
    if (type === 'canyon') {
        const shape = asObject(raw['shape'], `${path}.shape`);
        const smoothness = shape['width_smoothness'];
        if (typeof smoothness !== 'number' || !Number.isInteger(smoothness) || smoothness <= 0) {
            throw new WorldgenErrors.InvalidWidthSmoothness({ path });
        }
        return {
            type: 'canyon',
            probability: f32(number(raw['probability'], `${path}.probability`)),
            y: parseHeightProvider(raw['y'], `${path}.y`),
            verticalRotation: parseFloatProvider(raw['vertical_rotation'], `${path}.vertical_rotation`),
            shape: {
                distanceFactor: parseFloatProvider(shape['distance_factor'], `${path}.shape.distance_factor`),
                thickness: parseFloatProvider(shape['thickness'], `${path}.shape.thickness`),
                widthSmoothness: smoothness,
                horizontalRadiusFactor: parseFloatProvider(
                    shape['horizontal_radius_factor'],
                    `${path}.shape.horizontal_radius_factor`
                ),
                verticalRadiusDefaultFactor: f32(
                    number(shape['vertical_radius_default_factor'], `${path}.shape.vertical_radius_default_factor`)
                ),
                verticalRadiusCenterFactor: f32(
                    number(shape['vertical_radius_center_factor'], `${path}.shape.vertical_radius_center_factor`)
                ),
                yScale: parseFloatProvider(shape['y_scale'], `${path}.shape.y_scale`)
            },
            ...trig
        };
    }
    throw new WorldgenErrors.UnknownCarverType({ path, type: JSON.stringify(raw['type']) });
};

/** Records the ellipsoids of one started carver of a source chunk. */
const recordCarver = (
    config: CarverConfig,
    context: WorldGenerationContext,
    random: RandomSource,
    sourceChunkX: number,
    sourceChunkZ: number
): CarvePlan => {
    const plan = new CarvePlanRecorder();
    if (config.type === 'canyon') {
        return plan.finish(recordCanyon(config, context, random, sourceChunkX, sourceChunkZ, plan));
    }
    recordCave(config, context, random, sourceChunkX, sourceChunkZ, plan);
    return plan.finish();
};

/** Records the plans of a source chunk's started carvers, in their start order. */
const recordPlans = (
    randoms: CarverRandoms,
    source: SourceChunkCarvers,
    context: WorldGenerationContext,
    sourceChunkX: number,
    sourceChunkZ: number
): CarvePlan[] =>
    source.started.map((index) => {
        const config = source.carvers[index] as CarverConfig;
        // The carver draws on from where its start draw left the random.
        const random = randoms.at(index, sourceChunkX, sourceChunkZ);
        isStartChunk(config, random);
        return recordCarver(config, context, random, sourceChunkX, sourceChunkZ);
    });

const createTunnel = (
    config: CaveCarverConfig,
    tunnelSeed: bigint,
    startX: number,
    startY: number,
    startZ: number,
    horizontalRadiusMultiplier: number,
    verticalRadiusMultiplier: number,
    thickness: number,
    startHorizontalRotation: number,
    startVerticalRotation: number,
    step: number,
    dist: number,
    yScale: number,
    floorLevel: number,
    plan: CarvePlanRecorder
): void => {
    const tunnel = plan.begin(thickness, floorLevel);
    const trig = trigOf(config);
    const random = new LegacyRandomSource(tunnelSeed);
    const splitPoint = random.nextIntBounded(Math.trunc(dist / 2)) + Math.trunc(dist / 4);
    const steep = random.nextIntBounded(6) === 0;
    let x = startX;
    let y = startY;
    let z = startZ;
    let horizontalRotation = startHorizontalRotation;
    let verticalRotation = startVerticalRotation;
    let yRota = 0;
    let xRota = 0;

    for (let currentStep = step; currentStep < dist; currentStep++) {
        const horizontalRadius = 1.5 + f32(trig.sin(f32(f32(f32(Math.PI) * currentStep) / dist)) * thickness);
        const verticalRadius = horizontalRadius * yScale;
        const cosX = trig.cos(verticalRotation);
        x += f32(trig.cos(horizontalRotation) * cosX);
        y += trig.sin(verticalRotation);
        z += f32(trig.sin(horizontalRotation) * cosX);
        verticalRotation = f32(verticalRotation * (steep ? f32(0.92) : f32(0.7)));
        verticalRotation = f32(verticalRotation + f32(xRota * f32(0.1)));
        horizontalRotation = f32(horizontalRotation + f32(yRota * f32(0.1)));
        xRota = f32(xRota * f32(0.9));
        yRota = f32(yRota * f32(0.75));
        xRota = f32(xRota + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 2));
        yRota = f32(yRota + f32(f32(f32(random.nextFloat() - random.nextFloat()) * random.nextFloat()) * 4));

        if (currentStep === splitPoint && thickness > 1) {
            const halfPi = f32(Math.PI / 2);
            createTunnel(
                config,
                random.nextLong(),
                x,
                y,
                z,
                horizontalRadiusMultiplier,
                verticalRadiusMultiplier,
                f32(f32(random.nextFloat() * f32(0.5)) + f32(0.5)),
                f32(horizontalRotation - halfPi),
                f32(verticalRotation / 3),
                currentStep,
                dist,
                1,
                floorLevel,
                plan
            );
            createTunnel(
                config,
                random.nextLong(),
                x,
                y,
                z,
                horizontalRadiusMultiplier,
                verticalRadiusMultiplier,
                f32(f32(random.nextFloat() * f32(0.5)) + f32(0.5)),
                f32(horizontalRotation + halfPi),
                f32(verticalRotation / 3),
                currentStep,
                dist,
                1,
                floorLevel,
                plan
            );
            plan.end(tunnel);
            return;
        }

        if (random.nextIntBounded(4) === 0) continue;
        plan.carve(
            tunnel,
            x,
            y,
            z,
            horizontalRadius * horizontalRadiusMultiplier,
            verticalRadius * verticalRadiusMultiplier,
            dist - currentStep
        );
    }
    plan.end(tunnel);
};

const recordCave = (
    config: CaveCarverConfig,
    context: WorldGenerationContext,
    random: RandomSource,
    sourceChunkX: number,
    sourceChunkZ: number,
    plan: CarvePlanRecorder
): void => {
    const caveCount = sampleInt(config.count, random);
    for (let cave = 0; cave < caveCount; cave++) {
        const x = sourceChunkX * 16 + random.nextIntBounded(16);
        const y = sampleHeight(config.y, random, context);
        const z = sourceChunkZ * 16 + random.nextIntBounded(16);
        const horizontalRadiusMultiplier = sampleFloat(config.horizontalRadiusMultiplier, random);
        const verticalRadiusMultiplier = sampleFloat(config.verticalRadiusMultiplier, random);
        const startVerticalRadiusMultiplier = sampleFloat(config.startVerticalRadiusMultiplier, random);
        const floorLevel = sampleFloat(config.floorLevel, random);

        let tunnels = 1;
        if (random.nextIntBounded(4) === 0) {
            const yScale = sampleFloat(config.roomVerticalRadiusMultiplier, random);
            const roomThickness = f32(1 + f32(random.nextFloat() * 6));
            const horizontalRadius = 1.5 + f32(trigOf(config).sin(f32(Math.PI / 2)) * roomThickness);
            // Java carves a room without asking whether it reaches the target, as if its steps never ran out.
            const room = plan.begin(0, floorLevel);
            plan.carve(room, x + 1, y, z, horizontalRadius, horizontalRadius * yScale, Infinity);
            plan.end(room);
            tunnels += random.nextIntBounded(4);
        }

        for (let tunnel = 0; tunnel < tunnels; tunnel++) {
            const horizontalRotation = f32(random.nextFloat() * f32(Math.PI * 2));
            const verticalRotation = f32(f32(random.nextFloat() - 0.5) / 4);
            let thickness = sampleFloat(config.thickness, random);
            if (config.weirdThicknessBias && random.nextIntBounded(10) === 0) {
                thickness = f32(thickness * f32(f32(f32(random.nextFloat() * random.nextFloat()) * 3) + 1));
            }
            const distance = MAX_TUNNEL_DISTANCE - random.nextIntBounded(Math.trunc(MAX_TUNNEL_DISTANCE / 4));
            createTunnel(
                config,
                random.nextLong(),
                x,
                y,
                z,
                horizontalRadiusMultiplier,
                verticalRadiusMultiplier,
                thickness,
                horizontalRotation,
                verticalRotation,
                0,
                distance,
                startVerticalRadiusMultiplier,
                floorLevel,
                plan
            );
        }
    }
};

/** Records a canyon and returns how its walls narrow with height. */
const recordCanyon = (
    config: CanyonCarverConfig,
    context: WorldGenerationContext,
    random: RandomSource,
    sourceChunkX: number,
    sourceChunkZ: number,
    plan: CarvePlanRecorder
): CanyonWidths => {
    const startX = sourceChunkX * 16 + random.nextIntBounded(16);
    const startY = sampleHeight(config.y, random, context);
    const startZ = sourceChunkZ * 16 + random.nextIntBounded(16);
    const startHorizontalRotation = f32(random.nextFloat() * f32(Math.PI * 2));
    const startVerticalRotation = sampleFloat(config.verticalRotation, random);
    const yScale = sampleFloat(config.shape.yScale, random);
    const thickness = sampleFloat(config.shape.thickness, random);
    const distance = Math.trunc(f32(MAX_TUNNEL_DISTANCE * sampleFloat(config.shape.distanceFactor, random)));

    const tunnelRandom = new LegacyRandomSource(random.nextLong());
    const widthFactorPerHeight = new Float32Array(context.genDepth);
    let widthFactor = 1;
    for (let index = 0; index < context.genDepth; index++) {
        if (index === 0 || tunnelRandom.nextIntBounded(config.shape.widthSmoothness) === 0) {
            widthFactor = f32(1 + f32(tunnelRandom.nextFloat() * tunnelRandom.nextFloat()));
        }
        widthFactorPerHeight[index] = f32(widthFactor * widthFactor);
    }

    // A canyon has no floor level; its widths take that part.
    const tunnel = plan.begin(thickness, 0);
    const trig = trigOf(config);

    let x = startX;
    let y = startY;
    let z = startZ;
    let horizontalRotation = startHorizontalRotation;
    let verticalRotation = startVerticalRotation;
    let yRota = 0;
    let xRota = 0;

    for (let currentStep = 0; currentStep < distance; currentStep++) {
        let horizontalRadius = 1.5 + f32(trig.sin(f32(f32(currentStep * f32(Math.PI)) / distance)) * thickness);
        let verticalRadius = horizontalRadius * yScale;
        horizontalRadius *= sampleFloat(config.shape.horizontalRadiusFactor, tunnelRandom);

        const verticalMultiplier = f32(1 - f32(Math.abs(f32(0.5 - f32(currentStep / distance))) * 2));
        const factor = f32(
            config.shape.verticalRadiusDefaultFactor + f32(config.shape.verticalRadiusCenterFactor * verticalMultiplier)
        );
        verticalRadius = factor * verticalRadius * randomBetween(tunnelRandom.nextFloat(), f32(0.75), 1);

        const cosX = trig.cos(verticalRotation);
        const sinX = trig.sin(verticalRotation);
        x += f32(trig.cos(horizontalRotation) * cosX);
        y += sinX;
        z += f32(trig.sin(horizontalRotation) * cosX);
        verticalRotation = f32(verticalRotation * f32(0.7));
        verticalRotation = f32(verticalRotation + f32(xRota * f32(0.05)));
        horizontalRotation = f32(horizontalRotation + f32(yRota * f32(0.05)));
        xRota = f32(xRota * f32(0.8));
        yRota = f32(yRota * f32(0.5));
        xRota = f32(
            xRota + f32(f32(f32(tunnelRandom.nextFloat() - tunnelRandom.nextFloat()) * tunnelRandom.nextFloat()) * 2)
        );
        yRota = f32(
            yRota + f32(f32(f32(tunnelRandom.nextFloat() - tunnelRandom.nextFloat()) * tunnelRandom.nextFloat()) * 4)
        );

        if (tunnelRandom.nextIntBounded(4) === 0) continue;
        plan.carve(tunnel, x, y, z, horizontalRadius, verticalRadius, distance - currentStep);
    }
    plan.end(tunnel);
    return { factors: widthFactorPerHeight, firstY: context.minGenY + 1 };
};

/** Whether a chunk starts this carver, which is the first draw the carver's random makes. */
export const isStartChunk = (config: CarverConfig, random: RandomSource): boolean =>
    random.nextFloat() <= config.probability;

/**
 * The random each carver of a world draws from in each source chunk, seeded as Java's
 * `WorldgenRandom.setLargeFeatureSeed` seeds it.
 */
class CarverRandoms {
    /** What the seeding draws before it reads the chunk, which is the same for every chunk. */
    private readonly scales: { readonly seed: bigint; readonly x: bigint; readonly z: bigint }[] = [];

    public constructor(private readonly worldSeed: bigint) {}

    /**
     * The random of one carver in one source chunk, before its start draw.
     *
     * @param index - The carver's place in its biome's list.
     */
    public at(index: number, chunkX: number, chunkZ: number): RandomSource {
        const { seed, x, z } = (this.scales[index] ??= this.scalesOf(index));
        // The random keeps 48 bits of this, so nothing above a `long` has to be cut off first.
        return new LegacyRandomSource((BigInt(chunkX) * x) ^ (BigInt(chunkZ) * z) ^ seed);
    }

    private scalesOf(index: number): { readonly seed: bigint; readonly x: bigint; readonly z: bigint } {
        const seed = asLong(this.worldSeed + BigInt(index));
        const random = new LegacyRandomSource(seed);
        return { seed, x: random.nextLong(), z: random.nextLong() };
    }
}

/**
 * Seeds the random of one carver in one source chunk, which is Java's
 * `WorldgenRandom.setLargeFeatureSeed`.
 *
 * @param seed - The world seed plus the carver's index in the biome's carver list.
 */
export const largeFeatureRandom = (seed: bigint, chunkX: number, chunkZ: number): RandomSource =>
    new CarverRandoms(seed).at(0, chunkX, chunkZ);

/** What {@link carveChunk} needs to sweep the chunks around one target chunk. */
export interface CarveChunkOptions {
    /** The world seed. */
    readonly seed: bigint;
    /** The chunk x being carved, in chunks. */
    readonly chunkX: number;
    /** The chunk z being carved, in chunks. */
    readonly chunkZ: number;
    /** The carvers a source chunk's biome lists, in the order the biome lists them. */
    readonly carversAt: (sourceChunkX: number, sourceChunkZ: number) => readonly CarverConfig[];
    /** The dimension extent, which the height providers resolve against. */
    readonly context: WorldGenerationContext;
    /** Where the openings are recorded. */
    readonly output: CarverOutput;
    /**
     * Which carvers start in each source chunk and the plans of their walks, kept across calls for
     * the same seed and `carversAt`. Without it the sweep decides and walks all 289 source chunks
     * afresh.
     */
    readonly starts?: CarverStarts;
}

/** The carvers one source chunk lists, and which of them start there. */
export interface SourceChunkCarvers {
    readonly carvers: readonly CarverConfig[];
    /** Indices into {@link carvers} of the ones whose start draw succeeds, in list order. */
    readonly started: readonly number[];
}

/** Remembers {@link SourceChunkCarvers} per source chunk. */
export interface CarverStarts {
    at(sourceChunkX: number, sourceChunkZ: number): SourceChunkCarvers;
    /**
     * The plans of a source chunk's started carvers, in {@link SourceChunkCarvers.started}'s
     * order, recorded on first use and kept for the chunks around it. Optional: without it,
     * {@link carveChunk} records them from {@link at} on each call.
     */
    plansAt?(sourceChunkX: number, sourceChunkZ: number, context: WorldGenerationContext): readonly CarvePlan[];
}

/** A {@link CarverStarts} that keeps the plans too, as {@link createCarverStarts} makes it. */
export interface CarverPlanStarts extends CarverStarts {
    plansAt(sourceChunkX: number, sourceChunkZ: number, context: WorldGenerationContext): readonly CarvePlan[];
}

/** Source chunks a {@link CarverStarts} holds, direct-mapped on the low six bits of x and z. */
const CARVER_START_SLOTS = 64 * 64;

/**
 * The most plan bytes one {@link CarverStarts} keeps. A vanilla plan holds about 13 KB, and a
 * quarter of source chunks start a carver, so a full table stays near 13 MB; a data pack's carver
 * with a large count or probability records bigger plans, which replay as usual but are not kept
 * once the budget is spent.
 */
const CARVE_PLAN_BUDGET_BYTES = 16 * 1024 * 1024;

/** One source chunk of a {@link CarverMemory}. */
class RememberedSourceChunk implements SourceChunkCarvers {
    /** Recorded on first use, for the extent the two fields below name. */
    public plans: readonly CarvePlan[] | undefined;
    public planMinY = 0;
    public planDepth = 0;
    public planBytes = 0;

    public constructor(
        public readonly chunkX: number,
        public readonly chunkZ: number,
        public readonly carvers: readonly CarverConfig[],
        public readonly started: readonly number[]
    ) {}
}

/** The memory {@link createCarverStarts} makes. */
class CarverMemory implements CarverPlanStarts {
    private readonly chunks = new Array<RememberedSourceChunk | undefined>(CARVER_START_SLOTS);
    private readonly randoms: CarverRandoms;
    private retainedBytes = 0;

    public constructor(
        seed: bigint,
        private readonly carversAt: CarveChunkOptions['carversAt']
    ) {
        this.randoms = new CarverRandoms(seed);
    }

    public at(sourceChunkX: number, sourceChunkZ: number): RememberedSourceChunk {
        const slot = (sourceChunkX & 63) | ((sourceChunkZ & 63) << 6);
        const held = this.chunks[slot];
        if (held !== undefined && held.chunkX === sourceChunkX && held.chunkZ === sourceChunkZ) return held;

        const carvers = this.carversAt(sourceChunkX, sourceChunkZ);
        const started: number[] = [];
        for (let index = 0; index < carvers.length; index++) {
            const random = this.randoms.at(index, sourceChunkX, sourceChunkZ);
            if (isStartChunk(carvers[index] as CarverConfig, random)) started.push(index);
        }
        // The chunk that held the slot leaves with its plans.
        if (held !== undefined) this.retainedBytes -= held.planBytes;
        const chunk = new RememberedSourceChunk(sourceChunkX, sourceChunkZ, carvers, started);
        this.chunks[slot] = chunk;
        return chunk;
    }

    public plansAt(sourceChunkX: number, sourceChunkZ: number, context: WorldGenerationContext): readonly CarvePlan[] {
        const chunk = this.at(sourceChunkX, sourceChunkZ);
        // A plan's geometry depends on the extent its height providers resolved against.
        if (chunk.plans !== undefined && chunk.planMinY === context.minGenY && chunk.planDepth === context.genDepth) {
            return chunk.plans;
        }

        const recorded = recordPlans(this.randoms, chunk, context, sourceChunkX, sourceChunkZ);
        const bytes = recorded.reduce((sum, plan) => sum + plan.byteLength, 0);
        // The chunk's old plans leave either way; the new ones stay only within the budget.
        this.retainedBytes -= chunk.planBytes;
        chunk.plans = undefined;
        chunk.planBytes = 0;
        if (this.retainedBytes + bytes <= CARVE_PLAN_BUDGET_BYTES) {
            chunk.plans = recorded;
            chunk.planMinY = context.minGenY;
            chunk.planDepth = context.genDepth;
            chunk.planBytes = bytes;
            this.retainedBytes += bytes;
        }
        return recorded;
    }
}

/**
 * Creates the memory {@link carveChunk} reads which carvers start where, and their plans, from.
 *
 * Both are a function of the seed, the carver's index and the source chunk alone, and every chunk
 * within eight of it sweeps it again, up to 289 times. A colliding chunk evicts the slot, and the
 * stored coordinates are compared before an answer is reused, so an eviction costs a recomputation
 * and never an answer.
 */
export const createCarverStarts = (seed: bigint, carversAt: CarveChunkOptions['carversAt']): CarverPlanStarts =>
    new CarverMemory(seed, carversAt);

/**
 * Picks a source chunk's carvers from its noise biome, the way Java's
 * `NoiseBasedChunkGenerator.getBiomeGenerationSettingsForCarver` does.
 *
 * Java asks the biome source for the cell at `(minBlockX >> 2, 0, minBlockZ >> 2)`, which is
 * the cell that holds the chunk's own corner. It does not go through `BiomeManager`, so the
 * seeded jitter that moves a block's biome near an edge plays no part. Reading the jittered
 * biome at `(minBlockX, 0, minBlockZ)` instead picks a different cell for some chunks, and a
 * data pack whose neighboring biomes list different carvers then digs the wrong caves. It also
 * costs a fuzzy lookup for each of the 289 source chunks around every carved chunk.
 *
 * @param noiseBiome - The biome source's cells, before any jitter.
 * @param carversOf - The carvers one biome lists.
 */
export const carversFromNoiseBiome =
    (
        noiseBiome: BiomeResolver,
        carversOf: (biome: string) => readonly CarverConfig[]
    ): CarveChunkOptions['carversAt'] =>
    (sourceChunkX, sourceChunkZ) =>
        // A chunk is four cells wide, so its corner cell is `chunk * 16 >> 2`.
        carversOf(noiseBiome(sourceChunkX * 4, 0, sourceChunkZ * 4));

/**
 * Runs every carver of every chunk within eight chunks of the target chunk and records the
 * blocks they open inside it.
 *
 * A carver can start up to eight chunks away and still reach this one, so a chunk's caves are
 * decided by 289 independent draws rather than by its own. Each draw is seeded from the world
 * seed and the source chunk position, so the result does not depend on generation order.
 *
 * Carver paths cannot match Bedrock Edition for the same seed, because Bedrock's generator is
 * undocumented. They do match Java Edition exactly, and that is what the tests assert.
 */
export const carveChunk = (options: CarveChunkOptions): void => {
    const starts = options.starts ?? createCarverStarts(options.seed, options.carversAt);
    const randoms = new CarverRandoms(options.seed);
    for (let dx = -8; dx <= 8; dx++) {
        for (let dz = -8; dz <= 8; dz++) {
            const sourceChunkX = options.chunkX + dx;
            const sourceChunkZ = options.chunkZ + dz;
            const plans =
                starts.plansAt?.(sourceChunkX, sourceChunkZ, options.context) ??
                recordPlans(
                    randoms,
                    starts.at(sourceChunkX, sourceChunkZ),
                    options.context,
                    sourceChunkX,
                    sourceChunkZ
                );
            for (const plan of plans) plan.replay(options.chunkX, options.chunkZ, options.output);
        }
    }
};
