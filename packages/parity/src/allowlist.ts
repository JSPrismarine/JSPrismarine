// Both decision modules are imported through their own leaf module rather than the package
// index, which keeps the graph to the two decisions this file derives its rows from. The
// `scripts/dashboard.ts` runner loads this file under plain node, which resolves a bare
// sibling import only through the hook that script registers.
import { existsSync, readFileSync } from 'node:fs';

import { JAVA_PREVIEW_KEY_SUFFIX, javaServerCacheFolder } from '@jsprismarine/bedrock-data/sources';
import type { SharedStat } from '@jsprismarine/entities/javaStats';
import { JAVA_STAT_EXCEPTIONS, statRuling } from '@jsprismarine/entities/javaStats';
import {
    BLOCK_ENTITY_CONTENT_LOSSES,
    BLOCK_LOSSES,
    BLOCK_MERGES,
    ENTITY_LOSSES,
    ENTITY_MERGES,
    ITEM_LOSSES,
    ITEM_MERGES,
    REGISTRY_LOSSES,
    UNTRANSLATED_REGISTRIES
} from '@jsprismarine/mapping/lossList';

import type { Family } from './families.ts';
import { PLAYS_DEFAULT_RELEASE } from './javaRelease.ts';

/** Why a comparison is allowed to report a gap. */
export type GapKind =
    /**
     * The gap reflects an edition or product constraint: Bedrock has no concept for the Java
     * value, or the project deliberately chose different behavior.
     */
    | 'intentional'
    /** The gap is understood and has a path to implementation, but that work is postponed. */
    | 'deferred'
    /**
     * The gap is a defect this suite found and nobody has fixed. The row is not green; the
     * dashboard counts these separately so a defect cannot pass for an intentional difference.
     */
    | 'defect';

/**
 * One expected gap: a comparison the suite knows fails today, with the reason it is allowed
 * to and where that reason is written down.
 */
export interface AllowListEntry {
    /** The family whose comparison produces the gap. */
    family: Family;
    /** The gap id the comparison reports, for example `minecraft:zombie` or `item:minecraft:spear`. */
    id: string;
    /** Whether the gap is intentional, deferred work, or an unfixed defect. */
    kind: GapKind;
    /** Why the gap is expected rather than a defect, or what the defect is. */
    reason: string;
    /** A research note section or issue that records the gap, for example `docs/research/edition-behavior-differences.md section 2`. */
    reference: string;
    /**
     * Whether a check row of the same comparison already carries this gap's kind, so the
     * tracker lists the check and leaves the gap out of the counts instead of counting it twice.
     */
    trackedByCheck?: boolean;
    /**
     * Set on a row recorded for the Java preview alone: a difference the preview shows and the
     * default release does not. Only a run on the preview checks it, and a default run, the
     * dashboard's default columns and the tracker leave it out.
     */
    release?: 'preview';
}

/**
 * The reviewed losses of `@jsprismarine/mapping`, as allow-list rows.
 *
 * Plan section 5 requires every mapping loss to be an allow-list row with a reason, counted on
 * the dashboard. The rows come from the loss list itself rather than a second copy here, so a
 * loss that lands in `@jsprismarine/mapping` lands on the dashboard in the same change.
 */
const mappingLossEntries = (): readonly AllowListEntry[] => [
    ...BLOCK_LOSSES.map((loss) => ({
        family: 'mapping.blocks' as const,
        id: `loss:${loss.javaId}`,
        kind: 'intentional' as const,
        reason: loss.reason,
        reference: loss.reference
    })),
    ...BLOCK_MERGES.map((merge) => ({
        family: 'mapping.blocks' as const,
        id: `merge:${merge.bedrockId}`,
        kind: 'intentional' as const,
        reason: merge.reason,
        reference: merge.reference
    })),
    ...ITEM_LOSSES.map((loss) => ({
        family: 'mapping.items' as const,
        id: `loss:${loss.javaId}`,
        kind: 'intentional' as const,
        reason: loss.reason,
        reference: loss.reference
    })),
    ...ITEM_LOSSES.map((loss) => ({
        family: 'items.components' as const,
        id: `loss:${loss.javaId}`,
        kind: 'intentional' as const,
        reason: `${loss.reason} The item type table carries no row for it, so it has no Java components.`,
        reference: loss.reference
    })),
    ...ITEM_MERGES.map((merge) => ({
        family: 'mapping.items' as const,
        id: `merge:${merge.bedrockId}`,
        kind: 'intentional' as const,
        reason: merge.recovery,
        reference: merge.reference
    })),
    ...ENTITY_LOSSES.map((loss) => ({
        family: 'mapping.entities' as const,
        id: `loss:${loss.javaId}`,
        kind: 'intentional' as const,
        reason: loss.reason,
        reference: loss.reference
    })),
    ...ENTITY_MERGES.map((merge) => ({
        family: 'mapping.entities' as const,
        id: `merge:${merge.bedrockId}`,
        kind: 'intentional' as const,
        reason: merge.recovery,
        reference: merge.reference
    })),
    ...REGISTRY_LOSSES.map((loss) => ({
        family: 'mapping.registries' as const,
        id: `loss:${loss.registry}/${loss.javaId}`,
        kind: 'intentional' as const,
        reason: loss.reason,
        reference: loss.reference
    })),
    ...BLOCK_ENTITY_CONTENT_LOSSES.map((loss) => ({
        family: 'mapping.blockentities' as const,
        id: `loss:${loss.javaType}/${loss.field}`,
        kind: 'intentional' as const,
        reason: loss.reason,
        reference: loss.reference
    }))
];

/**
 * The registries whose entries reach a Bedrock client under something other than an
 * identifier, as allow-list rows.
 *
 * Nothing in the repository publishes the pairing for these three, so the mapping names no
 * entry of them yet. The dashboard marks them as deferred because a Phase 2 or Phase 3 capture
 * can provide the missing Bedrock side. The reason and reference come from
 * `UNTRANSLATED_REGISTRIES` itself, and the carrier says what the capture would have to produce.
 */
const untranslatedRegistryEntries = (): readonly AllowListEntry[] =>
    UNTRANSLATED_REGISTRIES.map((registry) => ({
        family: 'mapping.untranslated' as const,
        id: `untranslated:${registry.registry}`,
        kind: 'deferred' as const,
        reason: `${registry.reason} It travels in ${registry.carrier}.`,
        reference: registry.reference
    }));

/** Where the entity stat decision is written down, cited by every row derived from it. */
const STAT_DECISION = 'docs/adr/0001-entity-stat-authority.md, and decision 11 of docs/plans/data-driven-vanilla.md';

/**
 * The entity and stat pairs the two editions still disagree on after the server has applied
 * the stat decision: one stat, then the `minecraft:` names it differs on, separated by spaces.
 *
 * This is measured output, not a ruling. Which mobs differ is what the comparison found;
 * `statRuling` supplies the verdict and the reason for each one. Every pair here falls under a
 * stat the decision gives to Bedrock, so the whole group is an intentional difference - the client
 * predicts the movement speeds and draws the hitbox, so Bedrock's number is the one that cannot
 * desync. `jump_strength` is the one Bedrock-decided stat with no row, because the two editions
 * already agree on every mount.
 *
 * The list is exact in both directions: `checkAllowList` fails on a pair that is not here and
 * on one here that has stopped differing, so a Mojang retune lands as a reviewed edit rather
 * than being absorbed.
 */
const BEDROCK_DECIDED_DISAGREEMENTS = [
    [
        'movement_speed',
        'axolotl bat breeze cod cow creeper dolphin ender_dragon frog ghast glow_squid goat guardian ' +
            'happy_ghast horse llama magma_cube mooshroom nautilus parrot phantom piglin pufferfish ravager ' +
            'salmon sheep shulker slime sniffer squid strider sulfur_cube tadpole trader_llama tropicalfish ' +
            'turtle vex wandering_trader wither zoglin zombie_horse zombie_nautilus'
    ],
    ['flying_speed', 'bee happy_ghast'],
    [
        'width',
        'blaze chicken cod copper_golem donkey elder_guardian ender_dragon ghast hoglin horse mule piglin ' +
            'pufferfish rabbit salmon skeleton_horse snow_golem tadpole tropicalfish villager_v2 wither ' +
            'wither_skeleton zoglin zombie_horse'
    ],
    [
        'height',
        'bogged chicken cow creeper donkey drowned elder_guardian ender_dragon evocation_illager frog ' +
            'husk iron_golem mooshroom parched parrot piglin piglin_brute pillager pufferfish rabbit salmon ' +
            'skeleton snow_golem stray tadpole villager_v2 vindicator wandering_trader witch wither ' +
            'wither_skeleton wolf zombie zombie_pigman zombie_villager_v2'
    ]
] as const satisfies readonly (readonly [SharedStat, string])[];

/**
 * One entity stat gap, with the kind and the reason taken from the decision rather than
 * restated here.
 *
 * A `bedrock` or `exception` ruling is an intentional divergence and carries the decision's own
 * reason. A `java` ruling means the server should be running Java's number and is not, so the
 * row would be a defect; no row here rules that way today, and one that started to would turn
 * its own entry red without this file changing.
 */
const statEntry = (identifier: string, stat: SharedStat): AllowListEntry => {
    const ruling = statRuling(identifier, stat);
    return {
        family: 'entities.stats',
        id: `${stat}:${identifier}`,
        kind: ruling.kind === 'java' ? 'defect' : 'intentional',
        reason: ruling.reason,
        reference: STAT_DECISION
    };
};

/**
 * Every entity stat row on the dashboard: the stats Bedrock decides, and the reviewed
 * exceptions that keep Bedrock's value inside a Java-decided stat.
 *
 * The exceptions come straight from `JAVA_STAT_EXCEPTIONS`, so a row added to the decision
 * appears on the dashboard in the same change.
 */
const entityStatEntries = (): readonly AllowListEntry[] => [
    ...BEDROCK_DECIDED_DISAGREEMENTS.flatMap(([stat, names]) =>
        names.split(' ').map((name) => statEntry(`minecraft:${name}`, stat))
    ),
    ...JAVA_STAT_EXCEPTIONS.map((row) => statEntry(row.identifier, row.stat))
];

/**
 * The Java entity types the stat comparison visits: the ones the attribute supplier dump has a row for.
 *
 * Read straight from the dump rather than through `goldens.ts`, whose imports this file keeps out
 * of the graph so `scripts/dashboard.ts` can load it under plain node.
 */
const javaStatTypes = (): ReadonlySet<string> => {
    const dump: Record<string, unknown> = JSON.parse(
        readFileSync(
            new URL(`../../bedrock-data/src/jsp/java/${javaServerCacheFolder}/entity_attributes.json`, import.meta.url),
            'utf8'
        )
    );
    return new Set(Object.keys(dump));
};

/**
 * Java mobs the stat comparison cannot reach because Bedrock has no entity of their own.
 *
 * Their stats have no Bedrock side to compare with, so the comparison reports the reviewed loss
 * instead of a number it never measured. The reason and reference come from the loss itself.
 */
const entityStatLossEntries = (): readonly AllowListEntry[] =>
    ENTITY_LOSSES.filter(({ javaId }) => javaStatTypes().has(javaId)).map((loss) => ({
        family: 'entities.stats' as const,
        id: `loss:${loss.javaId}`,
        kind: 'intentional' as const,
        reason: `${loss.reason} Its Java stats have no Bedrock entity to be compared with.`,
        reference: loss.reference
    }));

/**
 * Advertised actor types Mojang's behavior pack defines no entity file for.
 *
 * Five are engine entities whose behavior is code in both editions, and three are Education
 * Edition content that plan section 12 puts out of scope. The elder guardian ghost is the
 * curse effect the client draws, with no server-side body at all.
 */
const engineActorEntries = (): readonly AllowListEntry[] =>
    (
        [
            ['minecraft:item', 'A dropped item stack is an engine entity in both editions.'],
            ['minecraft:falling_block', 'A falling block is an engine entity in both editions.'],
            ['minecraft:painting', 'A painting is an engine entity in both editions.'],
            ['minecraft:leash_knot', 'A leash knot is an engine entity in both editions.'],
            ['minecraft:evocation_fang', "The evoker's fang is an engine entity with no definition."],
            ['minecraft:balloon', 'Education Edition content, which plan section 12 puts out of scope.'],
            ['minecraft:agent', 'Education Edition content, which plan section 12 puts out of scope.'],
            ['minecraft:ice_bomb', 'Education Edition content, which plan section 12 puts out of scope.'],
            ['minecraft:elder_guardian_ghost', 'The curse effect the client draws, with no server-side body.']
        ] as const
    ).map(([id, reason]) => ({
        family: 'entities.addactor' as const,
        id: `no-definition:${id}`,
        kind: 'intentional' as const,
        reason,
        reference: 'the pinned bedrock-samples behavior_pack/entities, which has no file for it'
    }));

/**
 * Advertised actor types whose only definition is in an experimental pack of the pinned server,
 * which a world without that experiment does not load.
 */
const experimentalActorEntries = (): readonly AllowListEntry[] =>
    (
        [
            [
                'minecraft:ice_ball',
                "The frostbite's projectile, defined only in the experimental_y_2026_drop_4 pack of the pinned BDS of protocol 2225."
            ]
        ] as const
    ).map(([id, reason]) => ({
        family: 'entities.addactor' as const,
        id: `no-definition:${id}`,
        kind: 'intentional' as const,
        reason,
        reference:
            'behavior_packs of the pinned BDS of protocol 2225; the advertised list names it whether or not the experiment is on'
    }));

/**
 * Items whose number in bedrock-samples' `mojang-items.json` differs from the number the pinned
 * server sends, and the one item only that file lists.
 *
 * The samples file at v1.26.60.5 numbers the items of the 1.26.60 experimental drop among the
 * others - `minecraft:ice_ball` 853, `minecraft:ice_crystal` 854, `minecraft:icicle` 855 - so
 * every item numbered after them sits one to three higher than in the server's registry, which
 * leaves the experiment's items to negative block-item ids. The server's capture is what a
 * client is sent, so the table follows it.
 */
const experimentalItemNumberingEntries = (): readonly AllowListEntry[] => [
    {
        family: 'registry.items',
        id: 'samples-only:minecraft:ice_ball',
        kind: 'intentional',
        reason: 'An experimental-drop item the pinned server does not register without the experiment.',
        reference: 'bedrock-samples v1.26.60.5 metadata/vanilladata_modules/mojang-items.json'
    },
    ...[
        'apple',
        'black_bundle',
        'blue_bundle',
        'breeze_rod',
        'brown_bundle',
        'bundle',
        'copper_spear',
        'cyan_bundle',
        'diamond_spear',
        'glow_berries',
        'golden_spear',
        'gray_bundle',
        'green_bundle',
        'ice_crystal',
        'icicle',
        'iron_spear',
        'light_blue_bundle',
        'light_gray_bundle',
        'lime_bundle',
        'magenta_bundle',
        'netherite_spear',
        'ominous_trial_key',
        'orange_bundle',
        'pink_bundle',
        'purple_bundle',
        'red_bundle',
        'red_shrub',
        'shelf_mushroom',
        'stone_spear',
        'trial_key',
        'white_bundle',
        'wind_charge',
        'wooden_spear',
        'yellow_bundle'
    ].map((name) => ({
        family: 'registry.items' as const,
        id: `sources-disagree:minecraft:${name}`,
        kind: 'intentional' as const,
        reason: "bedrock-samples numbers the experimental drop's items among the others; the server's own registry does not.",
        reference:
            'bedrock-samples v1.26.60.5 mojang-items.json against packages/bedrock-data/src/jsp/v2225/required_item_list.json'
    }))
];

/** Advertised actor types whose definition declares no collision box at the top level. */
const bodilessActorEntries = (): readonly AllowListEntry[] =>
    (
        [
            ['minecraft:lightning_bolt', 'A lightning bolt has no body; the client draws the bolt.'],
            ['minecraft:area_effect_cloud', 'A lingering potion cloud has no body an entity collides with.'],
            ['minecraft:ominous_item_spawner', 'The trial spawner projectile has no body.'],
            ['minecraft:shulker', "The shulker's box grows and shrinks, so its collision box is in a component group."]
        ] as const
    ).map(([id, reason]) => ({
        family: 'entities.addactor' as const,
        id: `no-collision-box:${id}`,
        kind: 'intentional' as const,
        reason,
        reference: 'the pinned bedrock-samples behavior_pack/entities'
    }));

/**
 * The behavior scenario rows known to differ from Java, read from the committed baseline.
 *
 * `goldens/behavior-gaps.json` is written by running the scenario suites with
 * `PARITY_UPDATE_BEHAVIOR_GAPS=1`, so a row is added by a scenario observing it and removed
 * when the server is fixed. `checkAllowList` fails both ways, so the file cannot go stale.
 */
const behaviorGapEntries = (): readonly AllowListEntry[] => {
    const path = new URL('../goldens/behavior-gaps.json', import.meta.url);
    if (!existsSync(path)) return [];
    // Parsed JSON boundary; the file is only written by the scenario suites.
    const baseline: Record<string, Record<string, { kind: GapKind; reason: string; reference: string }>> = JSON.parse(
        readFileSync(path, 'utf8')
    );
    return Object.entries(baseline).flatMap(([key, rows]) => {
        // A preview run writes its own rows under `<family>@preview`, beside the default's.
        const preview = key.endsWith(JAVA_PREVIEW_KEY_SUFFIX);
        const family = preview ? key.slice(0, -JAVA_PREVIEW_KEY_SUFFIX.length) : key;
        return Object.entries(rows).map(([id, row]) => ({
            // The baseline is keyed by the family ids declared in families.ts, which the suites write.
            family: family as Family,
            id,
            kind: row.kind,
            reason: row.reason,
            reference: row.reference,
            // An intentional difference is not a failing row, so its gap stays the only record of it.
            trackedByCheck: row.kind !== 'intentional',
            ...(preview ? { release: 'preview' as const } : {})
        }));
    });
};

/**
 * Every expected gap the suite carries. Entries land here when a comparison starts failing for
 * a reason the project records, and leave when the gap closes - `checkAllowList` fails the
 * suite in both directions, so this list can neither hide a new gap nor go stale.
 */
export const allowList: readonly AllowListEntry[] = [
    // Four actor types keep a legacy id in `entity_identifiers` while their spawn egg item uses
    // the modern name, so `<actor id>_spawn_egg` finds no item. Vanilla behaves the same way;
    // the egg exists under the renamed id.
    {
        family: 'registry.entities',
        id: 'spawn-egg:minecraft:evocation_illager',
        kind: 'intentional',
        reason: 'The actor keeps the legacy id; the egg item is minecraft:evoker_spawn_egg.',
        reference: 'docs/research/java-to-bedrock-translation.md section 4'
    },
    {
        family: 'registry.entities',
        id: 'spawn-egg:minecraft:tropicalfish',
        kind: 'intentional',
        reason: 'The actor keeps the legacy id; the egg item is minecraft:tropical_fish_spawn_egg.',
        reference: 'docs/research/java-to-bedrock-translation.md section 4'
    },
    {
        family: 'registry.entities',
        id: 'spawn-egg:minecraft:villager_v2',
        kind: 'intentional',
        reason: 'The actor keeps the legacy _v2 id; the egg item is minecraft:villager_spawn_egg.',
        reference: 'docs/research/java-to-bedrock-translation.md section 4'
    },
    {
        family: 'registry.entities',
        id: 'spawn-egg:minecraft:zombie_villager_v2',
        kind: 'intentional',
        reason: 'The actor keeps the legacy _v2 id; the egg item is minecraft:zombie_villager_spawn_egg.',
        reference: 'docs/research/java-to-bedrock-translation.md section 4'
    },

    // Bedrock's own item tag and required item capture contain these entries, but the runtime
    // item registry does not expose a type that can carry their Bedrock tag yet.
    ...['minecraft:agent_spawn_egg', 'minecraft:npc_spawn_egg', 'minecraft:spawn_egg'].map((identifier) => ({
        family: 'integration.tags' as const,
        id: `bedrock-item-tag:minecraft:spawn_egg:missing:${identifier}`,
        kind: 'defect' as const,
        reason: `The Bedrock item tag and required item capture include ${identifier}, but the runtime item registry has no type for it.`,
        reference:
            'packages/bedrock-data/src/vendor/item_tags.json and packages/bedrock-data/src/jsp/v<protocol>/required_item_list.json'
    })),

    // Two vanilla recipes make an item Bedrock has no identifier for, so the recipe compiles
    // onto the fallback item the reviewed item loss names. The loss is in `ITEM_LOSSES`; these
    // rows record that a recipe carries it, which is what a player would see in the book.
    {
        family: 'recipes.registry',
        id: 'loss:minecraft:furnace_minecart',
        kind: 'intentional',
        reason: 'Bedrock has no furnace minecart item, so the recipe makes the listed fallback.',
        reference: 'docs/research/java-to-bedrock-translation.md section 3'
    },
    {
        family: 'recipes.registry',
        id: 'loss:minecraft:spectral_arrow',
        kind: 'intentional',
        reason: 'Bedrock has no spectral arrow, so the recipe makes a plain arrow.',
        reference: 'docs/research/java-to-bedrock-translation.md section 3'
    },

    // `worldgen.determinism` carried two defect rows here until the chunk status ladder landed:
    // the generator replayed cross-border feature output into terrain it built later and into
    // chunks it had already returned, so a chunk was a function of the seed, its coordinates and
    // whatever else the generator had produced. The rows are gone because the gaps are. A
    // feature's writes across a border are merged in a fixed positional order now, and nothing
    // is replayed into a chunk already handed out.

    // A nether portal block a command writes with an axis other than its frame's: the Bedrock
    // Dedicated Server clears it within a second, Java keeps it, and this server follows Java.
    ...(['frame-x:axis-z', 'frame-x:axis-unknown', 'frame-z:axis-x', 'frame-z:axis-unknown'] as const).map((id) => ({
        family: 'blocks.portals' as const,
        id: `bedrock-clears-command-portal:${id}`,
        kind: 'intentional' as const,
        reason: 'The portal stands, as Java keeps a command-written block whose shape update would remove it. The Bedrock Dedicated Server clears it.',
        reference: 'docs/research/portals-and-dimension-travel.md section 1, "Command-written portal blocks"'
    })),
    // Bedrock writes four netherrack on each side of a forced portal's obsidian platform; Java
    // writes only the obsidian and the air above it.
    {
        family: 'blocks.portals',
        id: 'bedrock-forced-portal-netherrack',
        kind: 'intentional',
        reason: 'A forced portal gets netherrack flanking its platform, as Bedrock builds it. Java writes none.',
        reference: 'docs/research/portals-and-dimension-travel.md section 1, "Bedrock differs in two places"'
    },
    ...engineActorEntries(),
    ...experimentalActorEntries(),
    ...experimentalItemNumberingEntries(),
    ...bodilessActorEntries(),
    ...entityStatEntries(),
    ...entityStatLossEntries(),
    ...mappingLossEntries(),
    ...untranslatedRegistryEntries(),
    ...behaviorGapEntries()
];

/**
 * The entries a run checks for one family: every default row, and on a run on the preview the
 * preview's own rows beside them.
 */
const checkedEntries = (
    family: Family,
    entries: readonly AllowListEntry[],
    playsDefault: boolean
): readonly AllowListEntry[] =>
    entries.filter((entry) => entry.family === family && (entry.release === undefined || !playsDefault));

/** The entries the default release's dashboard columns and the tracker count. */
export const defaultReleaseEntries = (entries: readonly AllowListEntry[]): readonly AllowListEntry[] =>
    entries.filter((entry) => entry.release === undefined);

/** The allow-listed gap ids for one family. */
export const allowedIds = (
    family: Family,
    entries: readonly AllowListEntry[] = allowList,
    playsDefault: boolean = PLAYS_DEFAULT_RELEASE
): Set<string> => new Set(checkedEntries(family, entries, playsDefault).map((entry) => entry.id));

/** What `checkAllowList` found: gaps the list does not cover, and entries that no longer gap. */
export interface AllowListVerdict {
    /** Gap ids the comparison reported that have no allow-list entry. These fail the family's test. */
    unexpected: string[];
    /** Allow-listed ids the comparison no longer reports. A stale entry fails the family's test too. */
    stale: string[];
}

/**
 * Splits a comparison's gaps against the allow list. A family's test asserts both halves are
 * empty: `unexpected` catches a new gap, `stale` catches an entry that started passing.
 */
export const checkAllowList = (
    family: Family,
    gaps: readonly string[],
    entries: readonly AllowListEntry[] = allowList,
    playsDefault: boolean = PLAYS_DEFAULT_RELEASE
): AllowListVerdict => {
    const checked = checkedEntries(family, entries, playsDefault);
    const allowed = new Set(checked.map((entry) => entry.id));
    const reported = new Set(gaps);
    // A run on the preview holds only the preview's own rows to closing. A default row the
    // preview no longer shows is the default's to close, on a run that plays it.
    const closable = new Set(
        checked.filter((entry) => playsDefault || entry.release === 'preview').map((entry) => entry.id)
    );

    return {
        unexpected: gaps.filter((id) => !allowed.has(id)),
        stale: [...closable].filter((id) => !reported.has(id))
    };
};

/** A gap whose observed kind differs from the kind its allow-list entry records. */
export interface GapKindMismatch {
    /** The gap id. */
    id: string;
    /** The kind the allow-list entry records. */
    recorded: GapKind;
    /** The kind the comparison classified the gap as. */
    observed: GapKind;
}

/**
 * Compares the kind of each gap a comparison reported with the kind its allow-list entry
 * records. `checkAllowList` matches gaps by id only, so an `intentional` row that starts
 * failing for another reason, which the comparison classifies as a `defect`, would still pass
 * it. A family that classifies its own gaps asserts this list is empty as well.
 *
 * A gap with no entry is not listed here; `checkAllowList` reports it as unexpected.
 * @param family - The family whose entries the gaps are checked against.
 * @param gaps - Each reported gap with the kind the comparison gave it.
 * @param entries - The allow list, for a test that supplies its own.
 * @param playsDefault - Whether the run plays the default release; a preview run reads its own
 *   rows in place of the default's.
 * @returns The gaps whose kind differs from their entry's, in the order given.
 */
export const checkGapKinds = (
    family: Family,
    gaps: readonly { readonly id: string; readonly kind: GapKind }[],
    entries: readonly AllowListEntry[] = allowList,
    playsDefault: boolean = PLAYS_DEFAULT_RELEASE
): GapKindMismatch[] => {
    const checked = checkedEntries(family, entries, playsDefault);
    const recorded = new Map(
        checked.filter((entry) => entry.release === undefined).map((entry) => [entry.id, entry.kind])
    );
    // A preview row is deferred whatever its scenario calls the difference: the server has not
    // caught up with the preview yet. It stands in for the default's row of the same id.
    for (const entry of checked) if (entry.release === 'preview') recorded.delete(entry.id);
    return gaps.flatMap(({ id, kind }) => {
        const entry = recorded.get(id);
        return entry === undefined || entry === kind ? [] : [{ id, recorded: entry, observed: kind }];
    });
};
