/**
 * The Java-sourced per-state block property tables, keyed by Bedrock block state - the server's
 * identity. `utils/generate/generate-block-properties.ts` generates one per pinned Java release
 * from that release's jar dump golden, flattened through the block mapping: for each Bedrock state
 * the table holds the property row of the Java states that map onto it. Bedrock-only blocks with
 * no Java source are listed in {@link BEDROCK_ONLY_BLOCKS} and have no row; the engine keeps its
 * own values for them. The reviewed collapse disagreements are listed in
 * {@link BLOCK_PROPERTY_CONFLICTS}.
 *
 * The unqualified exports read the table of the release paired with the Bedrock default.
 * {@link blockPropertiesOfRelease} reads another release's, for a world that runs it.
 */
import { MappingErrors } from '@jsprismarine/errors/mapping';

import { BLOCK_PROPERTY_TABLES, DEFAULT_BLOCK_PROPERTY_RELEASE } from './tables/blockPropertyTables';

/** The Java-sourced properties of one Bedrock block state. */
export interface BedrockBlockProperties {
    /** Java destroy time; `-1` marks the unbreakable blocks (bedrock, barriers, portals). */
    readonly hardness: number;
    /** Java explosion resistance; bedrock is 3600000, obsidian 1200, stone 6. */
    readonly blastResistance: number;
    /** Ground friction: 0.6 for almost everything, 0.98 for ice, 0.989 for blue ice. */
    readonly friction: number;
    /**
     * How much of its velocity an entity keeps across the block each tick, Java's
     * `Block.getSpeedFactor`: 0.4 for soul sand and honey, 1 for almost everything else.
     */
    readonly speedFactor: number;
    /**
     * How much of its jump an entity on the block keeps, Java's `Block.getJumpFactor`: 0.5 for honey.
     *
     * @javaSee Block.getJumpFactor
     */
    readonly jumpFactor: number;
    /**
     * The share of its fall a body landing on the block bounces back up with, Java's
     * `Block.getBounceRestitution`: 1 for slime, 0.75 for a bed, 0 for almost everything else.
     */
    readonly bounceRestitution: number;
    /**
     * The share of a fall the block takes off before the fall's damage, Java's `Block.getFallDistanceReduction`: 0.5 for a bed.
     *
     * @javaSee Block.getFallDistanceReduction
     */
    readonly fallDistanceReduction: number;
    /** Emitted light, 0 to 15. */
    readonly lightEmission: number;
    /** How much light the block swallows, 0 to 15. */
    readonly lightDampening: number;
    /** Whether breaking without the right tool yields nothing. */
    readonly requiresCorrectTool: boolean;
    /** Whether the block receives random ticks (crops grow, ice melts, fire spreads). */
    readonly randomTick: boolean;
    /** How a piston treats the block: `push_pull`, `immoveable`, `popped`, `block` or `ignore`. */
    readonly pushReaction: string;
    /** Fire's odds of igniting the block, 0 for the fireproof. */
    readonly igniteOdds: number;
    /** Fire's odds of consuming the block once lit. */
    readonly burnOdds: number;
    /**
     * The Java `MapColor` of the block state, by its constant's name in lower case: `grass`,
     * `water`, `color_red`, or `none` for a block a map looks through. This is the block's own
     * color, before a map applies its fluid rule: a waterlogged state whose top face is not sturdy,
     * such as a lower slab, is drawn as the water it holds.
     */
    readonly mapColor: string;
    /**
     * The `MapColor` of the block's waterlogged states where Java gives them another than the dry
     * ones: the barrier and the light block take `water`. Bedrock keeps the water in the second
     * storage layer, so the state itself cannot say. Like `mapColor` it is the block's color, which
     * a map's fluid rule then applies to.
     */
    readonly waterloggedMapColor?: string;
}

interface BlockRow {
    base: BedrockBlockProperties;
    stateOverrides?: Record<string, Partial<BedrockBlockProperties>>;
}

/** One Bedrock block property its Java sources disagreed on, with the value kept and the one dropped. */
export interface Conflict {
    bedrock: string;
    field: string;
    kept: number | string | boolean;
    keptSource: string;
    other: number | string | boolean;
    otherSource: string;
}

interface BlockPropertiesTable {
    javaVersion: string;
    bedrockVersion: string;
    blocks: Record<string, BlockRow>;
    bedrockOnly: string[];
    conflicts: Conflict[];
}

/** A Bedrock state value as the engine holds it; booleans travel as 0 and 1 in the palette. */
export type StateValue = string | number | boolean;

/** One Java release's block property table and its lookups. */
export interface ReleaseBlockProperties {
    /** The Java release the table was dumped from. */
    readonly javaVersion: string;
    /** The Bedrock version whose block states the table is keyed by. */
    readonly bedrockVersion: string;
    /** The Bedrock palette blocks no Java block state of the release maps onto. */
    readonly bedrockOnly: ReadonlySet<string>;
    /** The reviewed flattening disagreements of the release's table. */
    readonly conflicts: readonly Readonly<Conflict>[];
    /** {@link bedrockBlockPropertiesOf} over the release's table. */
    propertiesOf(name: string, states?: Readonly<Record<string, StateValue>>): BedrockBlockProperties | undefined;
    /** {@link bedrockBlockStateOverridesOf} over the release's table. */
    stateOverridesOf(name: string): Readonly<Record<string, Partial<BedrockBlockProperties>>> | undefined;
}

const matches = (stateKey: string, states: Readonly<Record<string, StateValue>>): boolean =>
    stateKey.split(',').every((pair) => {
        const separator = pair.indexOf('=');
        const property = pair.slice(0, separator);
        const value = pair.slice(separator + 1);
        const held = states[property];
        if (held === undefined) return false;
        return String(typeof held === 'boolean' ? Number(held) : held) === value;
    });

const releaseTable = (table: BlockPropertiesTable): ReleaseBlockProperties => ({
    javaVersion: table.javaVersion,
    bedrockVersion: table.bedrockVersion,
    bedrockOnly: new Set(table.bedrockOnly),
    conflicts: table.conflicts,
    propertiesOf: (name, states) => {
        const row = table.blocks[name];
        if (row === undefined) return undefined;
        if (states === undefined || row.stateOverrides === undefined) return row.base;

        let merged = row.base;
        for (const [stateKey, override] of Object.entries(row.stateOverrides)) {
            if (matches(stateKey, states)) merged = { ...merged, ...override };
        }
        return merged;
    },
    stateOverridesOf: (name) => table.blocks[name]?.stateOverrides
});

// The generated tables are parsed JSON; the generator guarantees this shape.
/** The table of the release paired with the Bedrock default, which the unqualified exports read. */
const defaultTable = releaseTable(
    BLOCK_PROPERTY_TABLES[DEFAULT_BLOCK_PROPERTY_RELEASE] as unknown as BlockPropertiesTable
);

const releases: ReadonlyMap<string, ReleaseBlockProperties> = new Map(
    Object.entries(BLOCK_PROPERTY_TABLES).map(([release, json]) => [
        release,
        release === DEFAULT_BLOCK_PROPERTY_RELEASE
            ? defaultTable
            : releaseTable(json as unknown as BlockPropertiesTable)
    ])
);

/**
 * The block property table of a pinned Java release, which a world running that release reads:
 * a release can give a block state another value, as 26.4 gives a spruce wall hanging sign the
 * `podzol` map color where 26.3 gives it `wood`.
 *
 * Every pinned release has a table, which the package's tests check, and the server runs only a
 * pinned release, so a release without one is a mistake to report rather than a reason to read
 * another release's values.
 *
 * @param release - The Java release id, such as `26.3`.
 * @returns The release's table.
 * @throws {MappingErrors.NoBlockPropertyTable} When no table was generated for the release.
 */
export const blockPropertiesOfRelease = (release: string): ReleaseBlockProperties => {
    const table = releases.get(release);
    if (table === undefined) {
        throw new MappingErrors.NoBlockPropertyTable({ release, releases: [...releases.keys()].join(', ') });
    }
    return table;
};

/**
 * Bedrock palette blocks no Java block state maps onto: the Education Edition chemistry set, the
 * world-editing blocks (`allow`, `deny`, `border_block`), the deprecated palette entries and the
 * other Bedrock-only identifiers. The table has no row for them, so a lookup returns `undefined`
 * and the caller keeps its own values rather than receiving a silent default.
 */
export const BEDROCK_ONLY_BLOCKS: ReadonlySet<string> = defaultTable.bedrockOnly;

/**
 * The reviewed flattening disagreements: Bedrock states whose Java sources did not agree on a
 * property, each kept value chosen by the rule the generator documents. All of them come from
 * Java properties Bedrock does not represent - piston extension, leaf distance, bamboo stage.
 */
export const BLOCK_PROPERTY_CONFLICTS: readonly Readonly<Conflict>[] = defaultTable.conflicts;

/** The version pair the property table was flattened from. */
export const BLOCK_PROPERTY_VERSIONS = {
    javaVersion: defaultTable.javaVersion,
    bedrockVersion: defaultTable.bedrockVersion
} as const;

/**
 * The Java-sourced properties of a Bedrock block state, or `undefined` for a block with no Java
 * source (see {@link BEDROCK_ONLY_BLOCKS}).
 *
 * Without `states`, the answer is the block's base row: the value the majority of its states
 * share, which for every property but the handful of per-state overrides is the value of all of
 * them. With `states`, any override matching the given values is folded in - a lit candle's light,
 * an extended piston's missing base.
 * @param {string} name - The namespaced Bedrock block identifier, such as `minecraft:stone`.
 * @param {Readonly<Record<string, StateValue>>} [states] - The state's values, when the caller has them.
 * @returns {BedrockBlockProperties | undefined} The property row, or `undefined` with no Java source.
 * @example
 * ```typescript
 * bedrockBlockPropertiesOf('minecraft:blue_ice')?.friction; // 0.989
 * bedrockBlockPropertiesOf('minecraft:element_1'); // undefined
 * ```
 */
export const bedrockBlockPropertiesOf = (
    name: string,
    states?: Readonly<Record<string, StateValue>>
): BedrockBlockProperties | undefined => defaultTable.propertiesOf(name, states);

/**
 * The per-state overrides of a Bedrock block's Java-sourced properties, keyed by the Bedrock state
 * values each applies to (`candles=1,lit=1`), or `undefined` when every state takes the base row.
 * A later key folds over an earlier one where both match, as {@link bedrockBlockPropertiesOf} folds
 * them.
 * @param {string} name - The namespaced Bedrock block identifier.
 * @returns {Readonly<Record<string, Partial<BedrockBlockProperties>>> | undefined} The overrides.
 */
export const bedrockBlockStateOverridesOf = (
    name: string
): Readonly<Record<string, Partial<BedrockBlockProperties>>> | undefined => defaultTable.stateOverridesOf(name);
