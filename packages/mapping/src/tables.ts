/**
 * The vendored tables, loaded once and given the shapes the generator
 * guarantees. The generated ones live under `src/tables/<release>/`, one
 * directory per paired Java release; this module reads, by name, the directory of
 * the release paired with the Bedrock default, whose palette the tables map onto,
 * so moving that pair edits these imports. Everything else in the package reads the tables
 * through this module, so the parsed-JSON boundary is cast exactly once per
 * table. `dimensions.json` is the one hand-maintained table; its test checks
 * the shape the cast asserts.
 */
import type { Generator } from '@jsprismarine/minecraft';

import blockStatesTableJson from './tables/26.3/blockStates.json';
import blocksTableJson from './tables/26.3/blocks.json';
import dimensionsTableJson from './tables/dimensions.json';
import entitiesTableJson from './tables/26.3/entities.json';
import itemsTableJson from './tables/26.3/items.json';
import javaIdentifiersTableJson from './tables/26.3/javaIdentifiers.json';
import registriesTableJson from './tables/26.3/registries.json';
import soundsTableJson from './tables/26.3/sounds.json';

/** The generated block table: the target palette and one entry per Java block. */
export interface BlocksTable {
    javaVersion: string;
    bedrockVersion: string;
    geyserMappingsCommit: string;
    /** Bedrock targets grouped per identifier: the short name, the state keys, one value tuple per state. */
    statePalette: [name: string, keys: string[], values: (string | number)[][]][];
    blocks: Record<string, BlockTableEntry>;
}

/** One Java block's slice of the block table. */
export interface BlockTableEntry {
    /** Java property values in alphabetical property order, the state cross product's axis order. */
    properties?: Record<string, string[]>;
    /** In-block index of the block's default state. */
    default: number;
    /** Palette indices in state order, run-length encoded; a bare index is a run of one. */
    targets: (number | [number, number])[];
}

/**
 * The generated state vocabularies: how each Bedrock block spells the state values Java
 * spells as words. `blocks` indexes into `vocabularies`, which the 309 listed blocks share
 * thirty of between them; a block that spells every value Java's way is not listed.
 */
export interface BlockStatesTable {
    javaVersion: string;
    bedrockVersion: string;
    /** Per Bedrock state name, the Bedrock value each Java word spells. */
    vocabularies: Record<string, Record<string, string | number>>[];
    blocks: Record<string, number>;
}

/** The generated item table. */
export interface ItemsTable {
    items: Record<string, { bedrockIdentifier: string; bedrockData?: number }>;
}

/** The generated sound table: each Java sound event Bedrock defines a sound for, by its Bedrock name. */
export interface SoundsTable {
    sounds: Record<string, string>;
}

/** The generated entity table, with the pinned Bedrock identifier list beside it. */
export interface EntitiesTable {
    entities: Record<string, string>;
    bedrockIdentifiers: string[];
}

/**
 * The generated name-to-name registry tables, with the pinned Bedrock name
 * sets beside them. The keys are the registry names a datapack reference
 * uses, so {@link import('./registryMapping').MappedRegistry} indexes this
 * directly.
 */
export interface RegistriesTable {
    biome: Record<string, string>;
    enchantment: Record<string, string>;
    mob_effect: Record<string, string>;
    potion: Record<string, string>;
    /**
     * The biome inverse: every Bedrock biome by identifier, carrying the numeric id a chunk
     * stores and the Java biome that maps onto it. `java` is absent for the Bedrock biomes no
     * Java biome reaches, which are the reviewed
     * {@link import('./lossList').BEDROCK_BIOME_LOSSES}.
     */
    bedrockBiomes: Record<string, { id: number; java?: string }>;
    bedrock: { enchantment: string[]; mob_effect: string[]; potion: string[] };
}

/**
 * The generated Java identifier census: every entry of the registries no
 * Bedrock table answers, keyed by the registry name a datapack reference
 * uses. {@link import('./packRegistries').SERVER_SIDE_REGISTRIES} and the
 * untranslated rows of {@link import('./lossList').UNTRANSLATED_REGISTRIES}
 * decide which registries appear.
 */
export interface JavaIdentifiersTable {
    javaVersion: string;
    registries: Record<string, string[]>;
}

/**
 * The Bedrock overlay over Java's vanilla dimension types, keyed by Java
 * `dimension_type` id. Three rows, hand-maintained from the dimension research
 * note rather than generated, because no pinned source publishes the pairing.
 */
export interface DimensionsTable {
    dimensions: Record<string, DimensionsTableRow>;
}

/** One Java dimension type's Bedrock side. */
export interface DimensionsTableRow {
    /** The integer the client, the LevelDB chunk key and `ChangeDimension` use: 0, 1 or 2. */
    dimensionId: number;
    /** The client's spelling of the dimension, `minecraft:nether` for Java's `minecraft:the_nether`. */
    bedrockName: string;
    /** The client's floor, present only where it differs from the Java type. */
    minY?: number;
    /** The client's height, present only where it differs from the Java type. */
    height?: number;
    /** The `Generator` value `StartGame` carries for a world of this dimension. */
    generatorType: Generator;
}

// The generated tables are data the compiler cannot type beyond the JSON
// imports' unhelpful literals; the generator guarantees these shapes.
/** The block table instance. */
export const blocksTable = blocksTableJson as unknown as BlocksTable;
/** The state vocabulary table instance. */
export const blockStatesTable = blockStatesTableJson as unknown as BlockStatesTable;
/** The item table instance. */
export const itemsTable = itemsTableJson as unknown as ItemsTable;
/** The entity table instance. */
export const entitiesTable = entitiesTableJson as unknown as EntitiesTable;
/** The biome, enchantment, mob effect and potion table instance. */
export const registriesTable = registriesTableJson as unknown as RegistriesTable;

/** The generated sound table, read once. */
export const soundsTable = soundsTableJson as unknown as SoundsTable;
/** The Java identifier census instance. */
export const javaIdentifiersTable = javaIdentifiersTableJson as unknown as JavaIdentifiersTable;
/** The Bedrock dimension overlay instance. */
export const dimensionsTable = dimensionsTableJson as unknown as DimensionsTable;
