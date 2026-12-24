import { normalizeIdentifier } from '../identifier';
import { floorMod, quartToBlock } from '../math';
import type { ClimateEntry, ClimateIndexOptions } from './Climate';
import { ClimateParameterList, parseClimateParameterPoint } from './Climate';
import type { ClimateParameterIndex } from './Climate';
import type { ClimateSampler } from './ClimateSampler';
import { WorldgenErrors } from '@jsprismarine/errors/worldgen';

/** Returns the biome identifier of one biome cell. */
export type BiomeResolver = (quartX: number, quartY: number, quartZ: number) => string;

/**
 * Writes the biomes of one column of cells into `out` from `at` on, the lowest cell first, each as
 * an index into its source's {@link BiomeSource.possibleBiomes}.
 */
export type BiomeColumnResolver = (quartX: number, quartZ: number, out: Uint16Array, at: number) => void;

/**
 * A dimension's biome layout.
 *
 * A source is immutable and seed-independent; binding it to a {@link ClimateSampler} through
 * {@link BiomeSource.resolver} is what ties it to a world.
 */
export interface BiomeSource {
    /** Every biome this source can produce, which the surface pass uses to prune rules. */
    possibleBiomes(): readonly string[];
    /** Binds the source to one world's climate functions. */
    resolver(sampler: ClimateSampler): BiomeResolver;
    /**
     * Binds the source to one world's climate functions and to columns of `cells` cells from
     * `minQuartY` up, with the answers {@link BiomeSource.resolver} gives cell by cell. A source
     * that resolves a column no faster than its cells leaves it out or answers undefined.
     */
    columnResolver?(sampler: ClimateSampler, minQuartY: number, cells: number): BiomeColumnResolver | undefined;
}

/** A biome source that answers with the same biome everywhere. */
export class FixedBiomeSource implements BiomeSource {
    public constructor(
        /** The biome identifier every cell resolves to. */
        public readonly biome: string
    ) {}

    /** @inheritDoc */
    public possibleBiomes(): readonly string[] {
        return [this.biome];
    }

    /** @inheritDoc */
    public resolver(): BiomeResolver {
        return () => this.biome;
    }
}

/**
 * A biome source that tiles its biomes into square columns, which is what the `checkerboard`
 * world preset uses for debugging.
 */
export class CheckerboardBiomeSource implements BiomeSource {
    private readonly bitShift: number;

    public constructor(
        /** The biomes, cycled in order. */
        public readonly biomes: readonly string[],
        /** The square size, as a power of two in biome cells; Java's default is 2. */
        public readonly scale = 2
    ) {
        if (biomes.length === 0) throw new WorldgenErrors.EmptyCheckerboardBiomeSource();
        this.bitShift = scale + 2;
    }

    /** @inheritDoc */
    public possibleBiomes(): readonly string[] {
        return this.biomes;
    }

    /** @inheritDoc */
    public resolver(): BiomeResolver {
        return (quartX, _quartY, quartZ) =>
            this.biomes[floorMod((quartX >> this.bitShift) + (quartZ >> this.bitShift), this.biomes.length)] as string;
    }
}

/**
 * The climate-driven biome source every vanilla overworld and nether uses.
 *
 * Each biome owns one or more boxes in seven-dimensional climate space, and a cell takes the
 * biome of the nearest box. The vanilla overworld list holds 7594 boxes over 56 biomes, which
 * is why the lookup goes through {@link ClimateParameterList}'s search tree.
 */
export class MultiNoiseBiomeSource implements BiomeSource {
    public constructor(
        /** The boxes and the biome each claims. */
        public readonly parameters: ClimateParameterIndex<string>
    ) {}

    /**
     * Reads a `worldgen/multi_noise_biome_source_parameter_list` document, or the `biomes` list
     * a `multi_noise` biome source carries inline.
     *
     * @param options - How the index searches, including the target release's data version.
     * @throws When an entry is missing its `biome` or `parameters` field.
     */
    public static fromJson(
        source: unknown,
        path = '<multi_noise>',
        options: ClimateIndexOptions = {}
    ): MultiNoiseBiomeSource {
        const list = Array.isArray(source)
            ? source
            : (() => {
                  if (typeof source !== 'object' || source === null) {
                      throw new WorldgenErrors.ExpectedBiomeSource({ path });
                  }
                  // A parsed JSON document is `unknown`; the field is checked right after.
                  const biomes = (source as Record<string, unknown>)['biomes'];
                  if (!Array.isArray(biomes)) throw new WorldgenErrors.BiomesNotList({ path });
                  return biomes;
              })();

        const entries: ClimateEntry<string>[] = list.map((raw, index) => {
            const entryPath = `${path}[${index}]`;
            if (typeof raw !== 'object' || raw === null) throw new WorldgenErrors.ExpectedEntryObject({ entryPath });
            // A parsed JSON document is `unknown`; both fields are checked by their parsers.
            const entry = raw as Record<string, unknown>;
            return {
                point: parseClimateParameterPoint(entry['parameters'], `${entryPath}.parameters`),
                value: normalizeIdentifier(entry['biome'])
            };
        });
        return new MultiNoiseBiomeSource(new ClimateParameterList(entries, undefined, options));
    }

    /** @inheritDoc */
    public possibleBiomes(): readonly string[] {
        return this.parameters.distinctValues();
    }

    /** @inheritDoc */
    public resolver(sampler: ClimateSampler): BiomeResolver {
        return (quartX, quartY, quartZ) => this.parameters.find(sampler.sample(quartX, quartY, quartZ));
    }

    /** @inheritDoc */
    public columnResolver(sampler: ClimateSampler, minQuartY: number, cells: number): BiomeColumnResolver | undefined {
        const climate = sampler.columns?.(minQuartY, cells);
        if (climate === undefined) return undefined;
        const parameters = this.parameters;
        return (quartX, quartZ, out, at) => parameters.findColumn(climate(quartX, quartZ), out, at);
    }
}

/** The five biomes the end places, in the order {@link TheEndBiomeSource} reports them. */
export const END_BIOMES = [
    'minecraft:the_end',
    'minecraft:end_highlands',
    'minecraft:end_midlands',
    'minecraft:small_end_islands',
    'minecraft:end_barrens'
] as const;

/**
 * The end's biome layout, which is four erosion thresholds around a central island rather than
 * a climate lookup.
 *
 * Everything within 64 chunks of the origin is the central island. Outside it the erosion
 * function, sampled at the middle of the containing chunk, picks between the four outer
 * biomes.
 */
export class TheEndBiomeSource implements BiomeSource {
    /** @inheritDoc */
    public possibleBiomes(): readonly string[] {
        return END_BIOMES;
    }

    /** @inheritDoc */
    public resolver(sampler: ClimateSampler): BiomeResolver {
        return (quartX, quartY, quartZ) => {
            const blockX = quartToBlock(quartX);
            const blockY = quartToBlock(quartY);
            const blockZ = quartToBlock(quartZ);
            const chunkX = blockX >> 4;
            const chunkZ = blockZ >> 4;
            if (chunkX * chunkX + chunkZ * chunkZ <= 4096) return 'minecraft:the_end';

            const sampleX = (chunkX * 2 + 1) * 8;
            const sampleZ = (chunkZ * 2 + 1) * 8;
            const height = sampler.erosion(sampleX, blockY, sampleZ);
            if (height > 0.25) return 'minecraft:end_highlands';
            if (height >= -0.0625) return 'minecraft:end_midlands';
            return height < -0.21875 ? 'minecraft:small_end_islands' : 'minecraft:end_barrens';
        };
    }
}
