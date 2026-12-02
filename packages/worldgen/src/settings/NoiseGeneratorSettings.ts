import { normalizeIdentifier } from '../identifier';
import type { ClimateParameter } from '../biome/Climate';
import { climateSpan } from '../biome/Climate';
import type { DensityFunctionNode } from '../density/DensityFunction';
import type { DensityFunctionResolver } from '../density/parse';
import { parseDensityFunction } from '../density/parse';
import { asObject, boolean, integer } from '../json';
import { readsSince } from '@jsprismarine/packs/javaDataTarget';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/**
 * The eight named slots of a 26.3 noise router.
 *
 * 1.21 had fifteen. The aquifer entries (`barrier`, `fluid_level_floodedness`,
 * `fluid_level_spread`, `lava`) moved into {@link AquiferConfig}, the ore vein entries
 * (`vein_toggle`, `vein_ridged`, `vein_gap`) moved into the `minecraft:ore_vein` material
 * rule, `initial_density_without_jaggedness` became `chunk_surface_level`, and the climate
 * slots stayed where they were.
 */
export interface NoiseRouter {
    /** Climate temperature, sampled per biome cell. */
    readonly temperature: DensityFunctionNode;
    /** Climate humidity, which Java still names vegetation. */
    readonly vegetation: DensityFunctionNode;
    /** Continentalness, the land-versus-ocean axis. */
    readonly continents: DensityFunctionNode;
    /** Erosion, the flatness axis. */
    readonly erosion: DensityFunctionNode;
    /** Depth, how far below the surface a position is. */
    readonly depth: DensityFunctionNode;
    /** Weirdness folded into ridges, the peaks-and-valleys axis. */
    readonly ridges: DensityFunctionNode;
    /** The preliminary surface height used before the surface pass runs. */
    readonly chunkSurfaceLevel: DensityFunctionNode;
    /** The density that decides whether a block is solid. */
    readonly finalDensity: DensityFunctionNode;
}

/** The six density functions that drive aquifer placement. */
export interface AquiferConfig {
    /** Noise that thickens the stone barrier between two aquifers. */
    readonly barrierNoise: DensityFunctionNode;
    /** Noise that decides how full an aquifer cell is. */
    readonly fluidLevelFloodednessNoise: DensityFunctionNode;
    /** Noise that offsets a partially flooded aquifer's surface. */
    readonly fluidLevelSpreadNoise: DensityFunctionNode;
    /** Noise that turns an aquifer into lava. */
    readonly lavaNoise: DensityFunctionNode;
    /** Positive values switch aquifers off, which keeps them out of the deep dark. */
    readonly exclusion: DensityFunctionNode;
    /** The preliminary surface height aquifer cells measure their depth against. */
    readonly surfaceLevel: DensityFunctionNode;
}

/** The vertical extent a dimension generates over. */
export interface NoiseSettings {
    /** The lowest block y, a multiple of 16. */
    readonly minY: number;
    /** The number of blocks above `minY`, a multiple of 16. */
    readonly height: number;
}

/** One `worldgen/noise_settings` document. */
export interface NoiseGeneratorSettings {
    /** The vertical extent. */
    readonly noiseSettings: NoiseSettings;
    /** The Java block state identifier used where the density is solid. */
    readonly defaultBlock: string;
    /**
     * Set from {@link SINCE_MATERIAL_RULE_PLACES_SOLID} on, where the settings name no
     * `default_block`: {@link defaultBlock} is then a placeholder the surface pass replaces, with
     * air where the material rule places nothing. Left out before that, so older settings hash
     * as they did.
     */
    readonly materialRulePlacesSolid?: true;
    /** The Java block state identifier used for the dimension's sea. */
    readonly defaultFluid: string;
    /** The eight router slots. */
    readonly noiseRouter: NoiseRouter;
    /** Climate targets Java uses to choose a noise world's origin chunk. */
    readonly spawnTargets: readonly SpawnTargetPoint[];
    /** The `material_rule` reference the surface pass resolves. */
    readonly materialRule: string;
    /** The y level the global fluid picker fills to. */
    readonly seaLevel: number;
    /** Whether the generator suppresses the first mob spawn pass. */
    readonly disableMobGeneration: boolean;
    /**
     * The aquifer functions, absent in dimensions that generate no aquifers. The key is left out
     * rather than set to `undefined`, so the settings stay a JSON value a cache key can hash.
     */
    readonly aquifers?: AquiferConfig;
    /** Whether the world seeds its randoms with the 48-bit legacy generator. */
    readonly useLegacyRandomSource: boolean;
}

/** One density function's climate interval within a Java spawn target. */
export interface SpawnTargetFunction {
    readonly density: DensityFunctionNode;
    readonly parameter: ClimateParameter;
}

/** The target point with the lowest climate fitness wins at each spawn candidate. */
export type SpawnTargetPoint = readonly SpawnTargetFunction[];

/**
 * 26.4 (format 128) dropped `default_block`: the noise pass fills solid density with no block of
 * its own, and the dimension's material rule places every solid block, ending in an
 * unconditional `block` rule (`minecraft:stone` in the overworld).
 */
export const SINCE_MATERIAL_RULE_PLACES_SOLID = 128;

/**
 * The block the noise pass fills solid density with when the settings name none. The surface
 * pass asks the material rule for every solid block and replaces this placeholder with what the
 * rule places, or with air where it places nothing, as 26.4's `ChunkTerrainBuilder` leaves an
 * unplaced solid block empty.
 */
const SOLID_PLACEHOLDER = 'minecraft:stone';

const blockState = (value: unknown, path: string): string => {
    if (typeof value === 'string') return normalizeIdentifier(value);
    const raw = asObject(value, path);
    return normalizeIdentifier(raw['Name'] ?? raw['name']);
};

const parseSpawnTargets = (
    value: unknown,
    resolve: DensityFunctionResolver,
    path: string,
    format: number | undefined
): readonly SpawnTargetPoint[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) throw new WorldgenErrors.ExpectedList({ path });

    return value.map((entry, targetIndex) => {
        const target = asObject(entry, `${path}[${targetIndex}]`);
        return Object.entries(target).map(([id, rawParameter]) => {
            const parameter = Array.isArray(rawParameter) ? rawParameter : undefined;
            if (parameter === undefined || parameter.length !== 2) {
                throw new WorldgenErrors.ExpectedInterval({ path, targetIndex, id });
            }
            const [min, max] = parameter;
            if (typeof min !== 'number' || !Number.isFinite(min) || typeof max !== 'number' || !Number.isFinite(max)) {
                throw new WorldgenErrors.InvalidIntervalBounds({ path, targetIndex, id });
            }
            const reference = normalizeIdentifier(id);
            return {
                density: parseDensityFunction(reference, resolve, `${path}[${targetIndex}].${id}`, format),
                parameter: climateSpan(min, max)
            } satisfies SpawnTargetFunction;
        });
    });
};

/**
 * Reads one `worldgen/noise_settings` JSON document.
 *
 * @param resolve - Looks up a referenced density function by identifier.
 * @param format - The target's data pack format major, which picks between grammars that
 *   changed; undefined reads the default release's grammar.
 * @throws When a required field is missing or has the wrong shape. The router's eight slots,
 *   `noise`, `sea_level`, `default_fluid`, `material_rule`, `disable_mob_generation` and
 *   `legacy_random_source` are all required, as in Java, and so is `default_block` before
 *   {@link SINCE_MATERIAL_RULE_PLACES_SOLID}.
 */
export const parseNoiseGeneratorSettings = (
    source: unknown,
    resolve: DensityFunctionResolver,
    path = '<noise_settings>',
    format?: number
): NoiseGeneratorSettings => {
    const raw = asObject(source, path);
    const noise = asObject(raw['noise'], `${path}.noise`);
    const minY = integer(noise['min_y'], `${path}.noise.min_y`);
    const height = integer(noise['height'], `${path}.noise.height`);
    if (minY % 16 !== 0) throw new WorldgenErrors.NoiseMinYNotMultipleOf16({ path });
    if (height % 16 !== 0) throw new WorldgenErrors.NoiseHeightNotMultipleOf16({ path });

    const routerSource = asObject(raw['noise_router'], `${path}.noise_router`);
    const parseSlot = (name: string): DensityFunctionNode =>
        parseDensityFunction(routerSource[name], resolve, `${path}.noise_router.${name}`, format);

    const aquiferSource = raw['aquifers'];
    const aquifers =
        aquiferSource === undefined
            ? undefined
            : (() => {
                  const fields = asObject(aquiferSource, `${path}.aquifers`);
                  const parseAquifer = (name: string): DensityFunctionNode =>
                      parseDensityFunction(fields[name], resolve, `${path}.aquifers.${name}`, format);
                  return {
                      barrierNoise: parseAquifer('barrier'),
                      fluidLevelFloodednessNoise: parseAquifer('fluid_level_floodedness'),
                      fluidLevelSpreadNoise: parseAquifer('fluid_level_spread'),
                      lavaNoise: parseAquifer('lava'),
                      exclusion: parseAquifer('exclusion'),
                      surfaceLevel: parseAquifer('surface_level')
                  } satisfies AquiferConfig;
              })();

    const placesSolid = readsSince(format, SINCE_MATERIAL_RULE_PLACES_SOLID);
    return {
        noiseSettings: { minY, height },
        defaultBlock: placesSolid ? SOLID_PLACEHOLDER : blockState(raw['default_block'], `${path}.default_block`),
        ...(placesSolid ? { materialRulePlacesSolid: true } : {}),
        defaultFluid: blockState(raw['default_fluid'], `${path}.default_fluid`),
        noiseRouter: {
            temperature: parseSlot('temperature'),
            vegetation: parseSlot('vegetation'),
            continents: parseSlot('continents'),
            erosion: parseSlot('erosion'),
            depth: parseSlot('depth'),
            ridges: parseSlot('ridges'),
            chunkSurfaceLevel: parseSlot('chunk_surface_level'),
            finalDensity: parseSlot('final_density')
        },
        spawnTargets: parseSpawnTargets(raw['spawn_target'], resolve, `${path}.spawn_target`, format),
        materialRule: normalizeIdentifier(raw['material_rule']),
        seaLevel: integer(raw['sea_level'], `${path}.sea_level`),
        disableMobGeneration: boolean(raw['disable_mob_generation'], `${path}.disable_mob_generation`),
        ...(aquifers === undefined ? {} : { aquifers }),
        useLegacyRandomSource: boolean(raw['legacy_random_source'], `${path}.legacy_random_source`)
    };
};
