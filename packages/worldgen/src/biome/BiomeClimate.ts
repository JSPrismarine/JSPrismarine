import { f32 } from '../math';
import { NoiseStackBuilder } from '../noise/NoiseStack';
import { SimplexNoise } from '../noise/SimplexNoise';
import { LegacyRandomSource } from '../random/LegacyRandomSource';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/** How a biome bends its base temperature with position. */
export type TemperatureModifier = 'none' | 'frozen';

/** The two climate fields of a `worldgen/biome` document that the surface pass reads. */
export interface BiomeClimate {
    /** The biome's `temperature` field. */
    readonly baseTemperature: number;
    /** The biome's `temperature_modifier` field. */
    readonly temperatureModifier: TemperatureModifier;
}

/** Returns the climate of a biome identifier. */
export type BiomeClimateLookup = (biome: string) => BiomeClimate;

/**
 * Reads the climate fields out of a `worldgen/biome` document.
 *
 * @throws When `temperature` is missing or `temperature_modifier` names something other than
 *   `none` or `frozen`.
 */
export const parseBiomeClimate = (source: unknown, path = '<biome>'): BiomeClimate => {
    if (typeof source !== 'object' || source === null || Array.isArray(source)) {
        throw new WorldgenErrors.ExpectedObject({ path, source: JSON.stringify(source) });
    }
    // A parsed JSON document is `unknown`; both fields are checked here.
    const raw = source as Record<string, unknown>;
    const temperature = raw['temperature'];
    if (typeof temperature !== 'number' || !Number.isFinite(temperature)) {
        throw new WorldgenErrors.InvalidTemperature({ path, temperature: JSON.stringify(temperature) });
    }
    const modifier = raw['temperature_modifier'] ?? 'none';
    if (modifier !== 'none' && modifier !== 'frozen') {
        throw new WorldgenErrors.InvalidTemperatureModifier({ path, modifier: JSON.stringify(modifier) });
    }
    return { baseTemperature: f32(temperature), temperatureModifier: modifier };
};

// The three noises below are seeded from fixed numbers rather than from the world seed, so
// every world shares them. Java builds them as static fields of `Biome`.
const temperatureNoise = new SimplexNoise(new LegacyRandomSource(1234n), true);
const biomeInfoNoise = new SimplexNoise(new LegacyRandomSource(2345n), true);
const frozenTemperatureNoise = (() => {
    const random = new LegacyRandomSource(3456n);
    return new NoiseStackBuilder()
        .add(new SimplexNoise(random, true), 1, f32(0.14285715))
        .add(new SimplexNoise(random, true), 0.5, f32(0.2857143))
        .add(new SimplexNoise(random, true), 0.25, f32(0.5714286))
        .build();
})();

/** Applies a biome's temperature modifier at one position. */
const modifyTemperature = (climate: BiomeClimate, x: number, z: number): number => {
    if (climate.temperatureModifier === 'none') return climate.baseTemperature;
    const largeVariation = f32(frozenTemperatureNoise.get2(x * 0.05, z * 0.05) * 7);
    const edgeVariation = biomeInfoNoise.get2(x * 0.2, z * 0.2);
    if (largeVariation + edgeVariation < 0.3) {
        if (biomeInfoNoise.get2(x * 0.09, z * 0.09) < 0.8) return f32(0.2);
    }
    return climate.baseTemperature;
};

/** The highest y where a biome does not get colder with height. */
const snowLevelOf = (seaLevel: number): number => seaLevel + 17;

/** How much colder a biome is some blocks above {@link snowLevelOf}. */
const coolingAt = (height: number): number => f32(f32(height * f32(0.05)) / 40);

/**
 * The temperature of a biome at one block position.
 *
 * Above sea level plus 17 the value falls with height and with a fixed noise field, which is
 * what puts a snow line partway up a mountain inside one biome.
 */
export const biomeTemperature = (climate: BiomeClimate, x: number, y: number, z: number, seaLevel: number): number => {
    const adjusted = modifyTemperature(climate, x, z);
    const snowLevel = snowLevelOf(seaLevel);
    if (y <= snowLevel) return adjusted;
    const variation = f32(temperatureNoise.get2(f32(x / 8), f32(z / 8)) * 8);
    return f32(adjusted - coolingAt(f32(f32(variation + y) - snowLevel)));
};

/** The temperature under which precipitation falls as snow. */
const SNOW_BELOW = f32(0.15);

/** Whether precipitation at a position falls as snow, which is Java's `coldEnoughToSnow`. */
export const coldEnoughToSnow = (climate: BiomeClimate, x: number, y: number, z: number, seaLevel: number): boolean =>
    biomeTemperature(climate, x, y, z, seaLevel) < SNOW_BELOW;

/**
 * More blocks than the noise in {@link biomeTemperature} adds to a height. A simplex sample is the
 * sum of three corners, each under 0.911, and the noise is eight times that.
 */
const HEIGHT_NOISE_BOUND = 22;

/**
 * Whether {@link coldEnoughToSnow} could be true anywhere in a biome. It samples no noise, so a
 * caller that knows the biomes of an area can ask it before it looks at the blocks there.
 *
 * @param climate - The biome.
 * @param maxY - One past the highest block y of the dimension.
 * @param seaLevel - The dimension's sea level.
 * @returns False only when the biome is too warm at every block below `maxY`. A biome the
 *   `frozen` modifier bends always gets true.
 */
export const canBeColdEnoughToSnow = (
    { baseTemperature, temperatureModifier }: BiomeClimate,
    maxY: number,
    seaLevel: number
): boolean =>
    temperatureModifier === 'frozen' ||
    baseTemperature - coolingAt(Math.max(0, maxY + HEIGHT_NOISE_BOUND - snowLevelOf(seaLevel))) < SNOW_BELOW;

/** Whether a frozen ocean's icebergs sit two blocks lower here than their noise asks for. */
export const shouldMeltFrozenOceanIcebergSlightly = (
    climate: BiomeClimate,
    x: number,
    y: number,
    z: number,
    seaLevel: number
): boolean => biomeTemperature(climate, x, y, z, seaLevel) > f32(0.1);
