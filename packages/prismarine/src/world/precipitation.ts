/**
 * What the weather does to the world under it: still water a cold biome allows freezes, snow
 * piles up while it snows, and a cauldron out in the rain or snow fills. Java runs it from each
 * ticking chunk's tick, a few rolls a chunk, each at a column drawn from the random tick counter.
 *
 * Freezing does not wait for weather: a cold biome's still water freezes under a clear sky too.
 */
import type { Precipitation } from '@jsprismarine/block-behaviors/rules/precipitation';
import { cauldronUnderPrecipitation } from '@jsprismarine/block-behaviors/rules/precipitation';
import {
    bedrockBiomeToJava,
    bedrockBlockStateToJava,
    javaBlockFluidKindOf,
    javaBlockStateToBedrock
} from '@jsprismarine/mapping';
import type { RandomSource } from '@jsprismarine/predicates';
import type { BiomeClimate } from '@jsprismarine/worldgen';
import { canBeColdEnoughToSnow, coldEnoughToSnow, parseBiomeClimate } from '@jsprismarine/worldgen';

import type { ContentBlock, ContentPosition } from '../content/world/adapter';
import type { ReadonlyChunkBiomes } from './chunk/ChunkBiomes';

/** One roll in this many lets a chunk's precipitation act at a column. */
export const PRECIPITATION_ODDS = 48;

/** The block light at or above which neither ice nor snow forms. */
const FORMS_BELOW_BLOCK_LIGHT = 10;

/**
 * The `max_snow_accumulation_height` a world gets when it carries no value of its own.
 * @javaSee GameRules.MAX_SNOW_ACCUMULATION_HEIGHT
 */
export const DEFAULT_SNOW_ACCUMULATION_HEIGHT = 1;

/** The most layers one snow block holds. */
const MAX_SNOW_LAYERS = 8;

/** The weather a biome has: its climate, and whether anything falls there at all. */
export interface BiomeWeather {
    readonly climate: BiomeClimate;
    /** The biome's `has_precipitation`: false for a desert, where neither rain nor snow falls. */
    readonly hasPrecipitation: boolean;
}

/** Each worldgen registry's biome weathers, by Bedrock biome, read once each. */
const weathers = new WeakMap<object, Map<string | number, BiomeWeather | undefined>>();

/**
 * The weather of a Bedrock biome, read from the `worldgen/biome` document of the Java biome it
 * stands for: its `temperature`, `temperature_modifier` and `has_precipitation`.
 * @param worldgen - The pack stack's `worldgen` registry, keyed `biome/<id>` for a biome.
 * @param bedrockBiome - The Bedrock biome, by its identifier or by the number a chunk stores.
 * @returns Undefined for a biome Java has no name for, or no document.
 */
export const biomeWeatherOf = (
    worldgen: ReadonlyMap<string, { readonly data: unknown }>,
    bedrockBiome: string | number
): BiomeWeather | undefined => {
    let known = weathers.get(worldgen);
    if (known === undefined) weathers.set(worldgen, (known = new Map()));
    if (known.has(bedrockBiome)) return known.get(bedrockBiome);

    const biome = bedrockBiomeToJava(bedrockBiome);
    const document = biome.kind === 'mapped' ? worldgen.get(`biome/${biome.java}`)?.data : undefined;
    const weather =
        typeof document === 'object' && document !== null
            ? {
                  climate: parseBiomeClimate(document, biome.kind === 'mapped' ? biome.java : String(bedrockBiome)),
                  hasPrecipitation: Reflect.get(document, 'has_precipitation') !== false
              }
            : undefined;
    known.set(bedrockBiome, weather);
    return weather;
};

/**
 * Whether still water could freeze in some column of a chunk, at whatever height its top is: one
 * of the chunk's biomes could be cold enough for snow below the ceiling of the dimension.
 * @param worldgen - The pack stack's `worldgen` registry, as {@link biomeWeatherOf} takes it.
 * @param biomes - The chunk's biomes.
 * @param maxY - One past the highest block y of the dimension.
 * @param seaLevel - The dimension's sea level.
 */
export const canFreeze = (
    worldgen: Parameters<typeof biomeWeatherOf>[0],
    biomes: Pick<ReadonlyChunkBiomes, 'distinctIds'>,
    maxY: number,
    seaLevel: number
): boolean =>
    biomes.distinctIds().some((biome) => {
        const weather = biomeWeatherOf(worldgen, biome);
        return weather !== undefined && canBeColdEnoughToSnow(weather.climate, maxY, seaLevel);
    });

/** The reads and writes the weather needs of one dimension. */
export interface PrecipitationWorld {
    /** The level's random, which a cauldron's fill and each chunk's rolls draw from. */
    readonly random: RandomSource;
    /** Whether it rains, or snows where it is cold, `Level.isRaining`. */
    raining(): boolean;
    readonly seaLevel: number;
    /** The lowest block y of the dimension. */
    readonly minY: number;
    /** One past the highest block y of the dimension. */
    readonly maxY: number;
    /**
     * The `MOTION_BLOCKING` heightmap: one above the highest block in a column that blocks motion
     * or holds a fluid. A snow layer blocks no motion, so the height is the ground it lies on.
     */
    motionBlockingY(x: number, z: number): number;
    /** The weather of the biome at a block, or undefined where the biome is not known. */
    weatherAt(at: ContentPosition): BiomeWeather | undefined;
    /** The block at a position, or undefined when its chunk is not loaded. */
    blockAt(at: ContentPosition): ContentBlock | undefined;
    /** The liquid a waterlogged block holds, or undefined for none. */
    liquidAt(at: ContentPosition): ContentBlock | undefined;
    blockLight(at: ContentPosition): number;
    /** Whether a snow layer could stand at a position, `SnowLayerBlock.canSurvive`. */
    snowSurvives(at: ContentPosition): boolean;
    /** The `max_snow_accumulation_height` game rule. */
    maxSnowAccumulation(): number;
    /** Replaces a block and tells its neighbors, `Level.setBlockAndUpdate`. */
    setBlock(at: ContentPosition, block: ContentBlock): void;
}

/** A Bedrock block as the Java state it stands for, or undefined for a block Java has none of. */
const javaOf = (block: ContentBlock | undefined) => {
    if (block === undefined) return undefined;
    const java = bedrockBlockStateToJava(block.identifier, block.states);
    return java.kind === 'mapped' ? java.java : undefined;
};

/** The Bedrock block a Java state stands for. */
const bedrockOf = (name: string, properties?: Readonly<Record<string, string>>): ContentBlock | undefined => {
    const mapped = javaBlockStateToBedrock(name, properties);
    return mapped.kind === 'mapped' ? { identifier: mapped.bedrock.name, states: mapped.bedrock.states } : undefined;
};

/**
 * What falls at a block: nothing in a dry biome, snow where it is cold enough, and rain elsewhere.
 * @javaSource Biome.getPrecipitationAt
 */
export const precipitationAt = (
    weather: BiomeWeather,
    at: ContentPosition,
    seaLevel: number
): Precipitation | undefined => {
    if (!weather.hasPrecipitation) return undefined;
    return coldEnoughToSnow(weather.climate, at.x, at.y, at.z, seaLevel) ? 'snow' : 'rain';
};

/** Whether a position holds water, the block's own or the water it is logged with, `LevelReader.isWaterAt`. */
const isWaterAt = (world: PrecipitationWorld, at: ContentPosition): boolean => {
    const java = javaOf(world.blockAt(at));
    if (java !== undefined && javaBlockFluidKindOf(java) === 'water') return true;
    const liquid = javaOf(world.liquidAt(at));
    return liquid !== undefined && javaBlockFluidKindOf(liquid) === 'water';
};

/** Whether a position is inside the dimension and dark enough for ice and snow to form. */
const darkInside = (world: PrecipitationWorld, at: ContentPosition): boolean =>
    at.y >= world.minY && at.y < world.maxY && world.blockLight(at) < FORMS_BELOW_BLOCK_LIGHT;

/**
 * Whether still water freezes at a position: the biome is cold enough to snow there, the block
 * light is under 10, the block is a water source, and water does not stand on all four sides of
 * it, so a lake freezes from its shore inwards.
 * @javaSource Biome.shouldFreeze(Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;Z)Z
 */
export const shouldFreeze = (world: PrecipitationWorld, weather: BiomeWeather, at: ContentPosition): boolean => {
    if (!coldEnoughToSnow(weather.climate, at.x, at.y, at.z, world.seaLevel)) return false;
    if (!darkInside(world, at)) return false;
    const java = javaOf(world.blockAt(at));
    if (java?.name !== 'minecraft:water' || java.properties['level'] !== '0') return false;
    const sides = [
        { ...at, x: at.x - 1 },
        { ...at, x: at.x + 1 },
        { ...at, z: at.z - 1 },
        { ...at, z: at.z + 1 }
    ];
    return !sides.every((side) => isWaterAt(world, side));
};

/**
 * Whether snow settles at a position: it snows there, the block light is under 10, the position is
 * air or snow already, and a snow layer could stand there.
 * @javaSource Biome.shouldSnow
 */
export const shouldSnow = (world: PrecipitationWorld, weather: BiomeWeather, at: ContentPosition): boolean => {
    if (precipitationAt(weather, at, world.seaLevel) !== 'snow') return false;
    if (!darkInside(world, at)) return false;
    const name = javaOf(world.blockAt(at))?.name;
    return (name === 'minecraft:air' || name === 'minecraft:snow') && world.snowSurvives(at);
};

/**
 * The weather's work at one column: the top of the column freezes if it is still water that may
 * freeze, and while it rains, snow settles on the column or grows a layer up to the game rule's
 * height, and the block at the top takes the rain or snow, which fills a cauldron.
 *
 * Known gap: a snow layer that grows does not lift the entities standing in it, as Java's
 * `Block.pushEntitiesUp` does.
 * @param world - The dimension.
 * @param x - The column's x.
 * @param z - The column's z.
 * @javaSource ServerLevel.tickPrecipitation
 */
export const tickPrecipitation = (world: PrecipitationWorld, x: number, z: number): void => {
    const top = { x, y: world.motionBlockingY(x, z), z };
    const below = { x, y: top.y - 1, z };
    const weather = world.weatherAt(top);
    if (weather === undefined) return;

    if (shouldFreeze(world, weather, below)) {
        const ice = bedrockOf('minecraft:ice');
        if (ice !== undefined) world.setBlock(below, ice);
    }
    if (!world.raining()) return;

    const maxLayers = world.maxSnowAccumulation();
    if (maxLayers > 0 && shouldSnow(world, weather, top)) {
        const java = javaOf(world.blockAt(top));
        if (java?.name === 'minecraft:snow') {
            const layers = Number(java.properties['layers'] ?? 1);
            const grown = bedrockOf('minecraft:snow', { layers: String(layers + 1) });
            if (layers < Math.min(maxLayers, MAX_SNOW_LAYERS) && grown !== undefined) world.setBlock(top, grown);
        } else {
            const snow = bedrockOf('minecraft:snow');
            if (snow !== undefined) world.setBlock(top, snow);
        }
    }

    const precipitation = precipitationAt(weather, below, world.seaLevel);
    const block = world.blockAt(below);
    if (precipitation === undefined || block === undefined) return;
    const states = cauldronUnderPrecipitation(block, precipitation, () => world.random.nextFloat());
    if (states !== undefined) world.setBlock(below, { identifier: block.identifier, states });
};

/**
 * One chunk's precipitation for one tick: `speed` rolls, each one in {@link PRECIPITATION_ODDS}
 * acting at a column drawn from the random tick counter, which a roll that misses leaves alone.
 * Under a clear sky the weather only freezes water, so a chunk too warm for ice draws the column
 * and does not look at it.
 * @param world - The dimension.
 * @param chunkX - The chunk's x.
 * @param chunkZ - The chunk's z.
 * @param speed - The `random_tick_speed` game rule.
 * @param nextPosition - Draws the next position in a section from the random tick counter.
 * @param freezes - Whether still water could freeze in the chunk; see {@link canFreeze}.
 * @javaSee ServerLevel.tickChunk
 */
export const tickChunkPrecipitation = (
    world: PrecipitationWorld,
    chunkX: number,
    chunkZ: number,
    speed: number,
    nextPosition: (originX: number, originY: number, originZ: number) => ContentPosition,
    freezes: boolean
): void => {
    for (let roll = 0; roll < speed; roll++) {
        if (world.random.nextInt(PRECIPITATION_ODDS) !== 0) continue;
        const at = nextPosition(chunkX * 16, 0, chunkZ * 16);
        if (freezes || world.raining()) tickPrecipitation(world, at.x, at.z);
    }
};
